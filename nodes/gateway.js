'use strict';
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs'),
  os = require('node:os');
const Engine = require('../engine'),
  gatewayAuth = require('../gateway-auth');
const version = require('../package.json').version;
const changelog = require('../src/changelog').releases;
const { Updates } = require('../src/updates');
module.exports = function (RED) {
  let engine = null,
    owner = null;
  const router = express.Router();
  const systemMetrics = new (require('../src/system-metrics'))();
  const adminPath =
    RED.settings.httpAdminRoot === false
      ? null
      : String(RED.settings.httpAdminRoot || '/').replace(/\/$/, '') + '/';
  const uiPath = String(RED.settings.httpNodeRoot || '').replace(/\/$/, '') + '/gateway/';
  router.use(gatewayAuth(() => owner));
  const updateMode = process.env.PROTOCOL_GATEWAY_WEB_UPDATES;
  const updates = new Updates({
    userDir: RED.settings.userDir,
    moduleDir: path.resolve(__dirname, '..'),
    version,
    enabled:
      process.platform === 'linux' &&
      ['x64', 'arm64'].includes(process.arch) &&
      ['systemd', 'manual'].includes(updateMode),
    canRestart: updateMode === 'systemd' && !!process.env.INVOCATION_ID,
    stop: () => engine.stop(),
    start: () => engine.restart(),
    restart: () => process.exit(75),
  });
  let updateInit;
  const updateRoute = (fn) => async (req, res) => {
    try {
      await (updateInit ||= updates.init());
      res.json(await fn(req));
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  };
  router.get(
    '/api/updates',
    updateRoute(() => updates.status()),
  );
  router.post(
    '/api/updates/check',
    updateRoute(() => updates.check()),
  );
  router.post(
    '/api/updates/online',
    updateRoute(() => updates.online()),
  );
  router.put(
    '/api/updates/upload',
    express.raw({ type: 'application/octet-stream', limit: '32mb' }),
    updateRoute((req) => updates.prepare(req.body)),
  );
  router.post(
    '/api/updates/install',
    express.json({ limit: '4kb' }),
    updateRoute((req) => updates.install(req.body?.token)),
  );
  router.post(
    '/api/updates/restart',
    updateRoute(() => updates.restart()),
  );
  router.get('/api/meta', (_req, res) =>
    res.json({
      version,
      unreleased: fs.existsSync(path.join(__dirname, '../docs/UNVEROEFFENTLICHT.md')),
      changelog,
      editorPath: adminPath,
      uiPath,
      interfaces: Object.entries(os.networkInterfaces()).flatMap(([name, addresses]) =>
        addresses
          .filter((a) => a.family === 'IPv4')
          .map((a) => ({ name, address: a.address, netmask: a.netmask, internal: a.internal })),
      ),
    }),
  );
  router.get('/api/config', (_req, res) => res.json(engine.publicConfig()));
  router.get('/api/licenses/:name', (req, res) => {
    const file = require('../src/license-files').resolve(req.params.name);
    if (!file) return res.status(404).json({ error: 'Lizenzdatei nicht gefunden' });
    res.type('text/plain').sendFile(file);
  });
  router.get('/api/profiles/example.csv', (_req, res) =>
    res.download(
      path.join(__dirname, '../examples/Modbus-Profil.csv'),
      'Modbus-Profil-Beispiel.csv',
    ),
  );
  router.get('/api/profiles/example', (_req, res) =>
    res.download(
      path.join(__dirname, '../examples/Modbus-Profil.json'),
      'Modbus-Profil-Beispiel.json',
    ),
  );
  router.post('/api/profiles/import', express.json({ limit: '128mb' }), (req, res) => {
    try {
      res.json(require('../src/profile-import').prepare(req.body?.document, req.body?.fileType));
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  router.put('/api/config', express.json({ limit: '64mb' }), async (req, res) => {
    try {
      if (['installing', 'restart-ready', 'restarting'].includes(updates.state.phase))
        return res
          .status(409)
          .json({ error: 'Während des Updates können keine Einstellungen aktiviert werden.' });
      res.json(await engine.save(req.body));
    } catch (e) {
      engine.log('Konfiguration nicht übernommen: ' + e.message, 'warn', 'Konfiguration');
      res.status(400).json({ error: e.message });
    }
  });
  router.get('/api/state', (req, res) =>
    res.json({
      ...require('../src/state-view')(engine, req.query),
      system: systemMetrics.sample(),
      traffic: engine.traffic.snapshot(),
      connections: {
        modbus: (engine.modbus || []).filter((c) => c.isOpen).length,
        mqtt: [...engine.clients.values()].filter((c) => c.connected).length,
        iec: Object.values(engine.state.iec).reduce((n, s) => n + (s.clients || 0), 0),
      },
      scheduler: engine.scheduler?.snapshot(),
      active: !!owner,
      iecReady: engine.bridgeReady || false,
      uptime: Math.floor(process.uptime()),
    }),
  );
  router.get('/api/logs', (req, res) =>
    res.json(
      engine.journal.query({
        search: req.query.search,
        level: ['error', 'warn', 'info'].includes(req.query.level) ? req.query.level : 'all',
        active: req.query.active === '1',
        offset: req.query.offset,
        limit: req.query.limit,
      }),
    ),
  );
  router.get('/api/export', (_req, res) => {
    res.attachment('gateway-config.json');
    res.json(engine.publicConfig());
  });
  router.use(express.static(path.join(__dirname, '../public')));
  router.use((err, _req, res, _next) => res.status(400).json({ error: err.message }));
  // Mount only our own path. Other HTTP nodes and the editor keep their own auth.
  RED.httpNode.use('/gateway', router);
  if (RED.httpAdmin && RED.auth)
    RED.httpAdmin.get(
      '/protocol-gateway/info',
      RED.auth.needsPermission('flows.read'),
      (_req, res) => res.json({ version, uiPath, active: !!owner }),
    );
  function Gateway(config) {
    RED.nodes.createNode(this, config);
    const node = this;
    if (owner) {
      node.error('Nur ein aktiver Gateway-Node pro Node-RED-Instanz erlaubt');
      node.status({ fill: 'red', shape: 'ring', text: 'Gateway bereits aktiv' });
      return;
    }
    if (
      !node.credentials?.username?.trim() ||
      !node.credentials?.password ||
      node.credentials.password.length < 5
    ) {
      node.status({ fill: 'red', shape: 'ring', text: 'UI-Zugangsdaten im Node konfigurieren' });
      return;
    }
    if (RED.settings.httpNodeRoot === false) {
      node.error('Node-RED HTTP-Nodes sind deaktiviert (httpNodeRoot=false)');
      return;
    }
    try {
      if (!engine) {
        const dir = path.join(RED.settings.userDir, 'protocol-gateway');
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        const legacy = path.join(RED.settings.userDir, 'gateway.json'),
          file = path.join(dir, 'gateway.json');
        if (!fs.existsSync(file) && fs.existsSync(legacy))
          fs.copyFileSync(legacy, file, fs.constants.COPYFILE_EXCL);
        engine = new Engine(dir);
      }
    } catch (e) {
      node.error('Gateway-Konfiguration konnte nicht geladen werden: ' + e.message);
      node.status({ fill: 'red', shape: 'ring', text: 'Konfiguration prüfen' });
      return;
    }
    owner = node;
    let statusAt = 0;
    const listener = (msg) => {
      node.send(msg);
      if (Date.now() - statusAt >= 1000) {
        statusAt = Date.now();
        node.status({
          fill: msg.gateway.quality === 'good' ? 'green' : 'red',
          shape: 'dot',
          text: msg.topic + ': ' + msg.payload,
        });
      }
    };
    engine.on('value', listener);
    node.status({ fill: 'green', shape: 'ring', text: 'Weboberfläche: ' + uiPath });
    engine.restart().catch((e) => {
      node.error(e);
      node.status({ fill: 'red', shape: 'ring', text: e.message });
    });
    node.on('close', async (_removed, done) => {
      if (owner === node) owner = null;
      engine.off('value', listener);
      try {
        await engine.stop();
        done();
      } catch (e) {
        done(e);
      }
    });
  }
  RED.nodes.registerType('protocol-gateway', Gateway, {
    credentials: { username: { type: 'text' }, password: { type: 'password' } },
  });
};
