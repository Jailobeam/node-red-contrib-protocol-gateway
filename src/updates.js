'use strict';
const fs = require('node:fs/promises'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { promisify } = require('node:util'),
  { gunzip } = require('node:zlib'),
  { execFile } = require('node:child_process');
const execute = promisify(execFile);
const NAME = 'node-red-contrib-protocol-gateway';
const REPO = 'Jailobeam/' + NAME;
const LIMIT = 32 * 1024 * 1024;
const unpack = promisify(gunzip);
function version(value) {
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw Error('Nur reguläre Release-Versionen sind erlaubt.');
  return value.split('.').map(Number);
}
function compare(a, b) {
  const x = version(a),
    y = version(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]);
  return 0;
}
async function inspect(bytes, arch) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > LIMIT)
    throw Error('TGZ-Datei fehlt oder ist größer als 32 MiB.');
  const tar = await import('tar');
  const raw = await unpack(bytes, { maxOutputLength: 256 * 1024 * 1024 });
  let metadata,
    count = 0;
  const names = new Set();
  await tar.t({
    input: raw,
    strict: true,
    onEntry: async (entry) => {
      const name = entry.path;
      if (
        ++count > 30000 ||
        !name.startsWith('package/') ||
        name.includes('\\') ||
        name.split('/').some((p) => p === '..') ||
        !['File', 'Directory'].includes(entry.type)
      )
        throw Error('Das TGZ enthält unzulässige Pfade oder Verknüpfungen.');
      if (names.has(name)) throw Error('Doppelte Dateipfade im TGZ.');
      names.add(name);
      if (name === 'package/package.json') {
        if (entry.size > 128 * 1024) throw Error('Ungültige Paketbeschreibung.');
        metadata = JSON.parse(await entry.text());
      }
    },
  });
  if (metadata?.name !== NAME) throw Error('Das ist kein Protokoll-Gateway-Paket.');
  version(metadata.version);
  if (
    (metadata.cpu && !metadata.cpu.includes(arch)) ||
    (metadata.os && !metadata.os.includes('linux'))
  )
    throw Error('Das Paket passt nicht zu Linux ' + arch + '.');
  for (const file of [
    'nodes/gateway.js',
    'engine.js',
    'public/index.html',
    'vendor/iec60870/builds/linux_' + arch + '/addon_iec60870.node',
  ])
    if (!names.has('package/' + file)) throw Error('Im Paket fehlt: ' + file);
  return {
    version: metadata.version,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
    arch,
  };
}
class Updates {
  constructor(options) {
    this.options = options;
    this.dir = path.join(options.userDir, 'protocol-gateway-updates');
    this.arch = options.arch || process.arch;
    this.fetch = options.fetch || globalThis.fetch;
    this.execute = options.execute || execute;
    this.current = options.version;
    this.busy = false;
    this.state = { phase: 'idle', message: 'Noch kein Update geprüft.' };
  }
  async init() {
    if (!this.options.enabled) return;
    await fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
    try {
      const old = JSON.parse(await fs.readFile(path.join(this.dir, 'state.json'), 'utf8'));
      if (['restarting', 'restart-ready'].includes(old.phase) && old.target === this.current)
        this.state = {
          phase: 'complete',
          message: 'Update auf ' + this.current + ' erfolgreich abgeschlossen.',
          backup: old.backup,
        };
      else if (old.phase === 'prepared' && compare(old.target, this.current) < 0)
        this.state = { phase: 'idle', message: 'Ein älteres vorbereitetes Paket wurde verworfen.' };
      else if (['prepared', 'restart-ready', 'failed'].includes(old.phase)) this.state = old;
      else if (!['idle', 'complete'].includes(old.phase))
        this.state = {
          phase: 'failed',
          message: 'Der letzte Update-Vorgang wurde unterbrochen. Sicherung auf dem Host prüfen.',
          backup: old.backup,
        };
    } catch (e) {
      if (e.code !== 'ENOENT')
        this.state = {
          phase: 'failed',
          message: 'Gespeicherter Update-Status konnte nicht gelesen werden.',
        };
    }
  }
  async save(values) {
    this.state = { ...this.state, ...values };
    const file = path.join(this.dir, 'state.json');
    await fs.writeFile(file + '.tmp', JSON.stringify(this.state), { mode: 0o600 });
    await fs.rename(file + '.tmp', file);
  }
  status() {
    return {
      ...this.state,
      installed: this.current,
      arch: this.arch,
      enabled: !!this.options.enabled,
      canRestart: !!this.options.canRestart,
      reason: this.options.enabled
        ? ''
        : 'Web-Updates müssen einmalig auf dem Host aktiviert werden. Siehe Installationsanleitung.',
    };
  }
  async exclusive(fn) {
    if (this.busy || ['installing', 'restart-ready', 'restarting'].includes(this.state.phase))
      throw Error('Ein Update läuft bereits oder wartet auf den Neustart.');
    this.busy = true;
    try {
      return await fn();
    } finally {
      this.busy = false;
    }
  }
  async check() {
    const r = await this.fetch('https://api.github.com/repos/' + REPO + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': NAME },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok)
      throw Error(
        'GitHub ist nicht erreichbar (HTTP ' +
          r.status +
          '). Ein manueller TGZ-Upload funktioniert ohne Internet.',
      );
    const release = await r.json();
    const v = String(release.tag_name || '').replace(/^v/, '');
    version(v);
    const asset = release.assets?.find(
      (a) => a.name === NAME + '-' + v + '-linux-' + this.arch + '.tgz',
    );
    if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest || ''))
      throw Error('Kein passendes Release-Paket mit SHA-256-Prüfsumme gefunden.');
    const expected = 'https://github.com/' + REPO + '/releases/download/v' + v + '/' + asset.name;
    if (asset.browser_download_url !== expected || release.draft || release.prerelease)
      throw Error('Ungültige Release-Quelle.');
    this.latest = { version: v, url: expected, sha256: asset.digest.slice(7), size: asset.size };
    return { ...this.latest, available: compare(v, this.current) > 0 };
  }
  async prepare(bytes, source = 'Manueller Upload') {
    if (!this.options.enabled) throw Error(this.status().reason);
    return this.exclusive(async () => {
      const meta = await inspect(bytes, this.arch);
      if (compare(meta.version, this.current) < 0)
        throw Error('Ein Downgrade auf eine ältere Version ist nicht erlaubt.');
      const token = crypto.randomUUID();
      await fs.writeFile(path.join(this.dir, 'candidate.tgz'), bytes, { mode: 0o600 });
      await this.save({
        phase: 'prepared',
        message: 'Paket geprüft. Installation noch nicht gestartet.',
        candidate: { ...meta, source, token },
        target: meta.version,
        backup: null,
      });
      return this.status();
    });
  }
  async online() {
    const release = await this.check();
    if (!release.available) throw Error('Es ist keine neuere Version verfügbar.');
    const r = await this.fetch(release.url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok || Number(r.headers.get('content-length')) > LIMIT)
      throw Error('Release-Paket konnte nicht geladen werden.');
    const parts = [];
    let size = 0;
    for await (const part of r.body) {
      size += part.length;
      if (size > LIMIT) throw Error('Release-Paket ist zu groß.');
      parts.push(part);
    }
    const bytes = Buffer.concat(parts);
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== release.sha256)
      throw Error('SHA-256-Prüfsumme stimmt nicht mit GitHub überein.');
    return this.prepare(bytes, 'GitHub Release v' + release.version);
  }
  async install(token) {
    if (
      !this.options.enabled ||
      this.busy ||
      this.state.phase !== 'prepared' ||
      token !== this.state.candidate?.token
    )
      throw Error('Bitte das geprüfte Paket erneut auswählen.');
    this.busy = true;
    await this.save({
      phase: 'installing',
      message: 'Sicherung und Installation laufen. Bitte Node-RED nicht beenden.',
    });
    this.task = this.run()
      .catch(() => {
        this.state = {
          ...this.state,
          phase: 'failed',
          message: 'Update abgebrochen. Sicherung und freien Speicher auf dem Host prüfen.',
        };
      })
      .finally(() => {
        this.busy = false;
      });
    return this.status();
  }
  async run() {
    let stopped = false,
      backedUp = false;
    const userDir = this.options.userDir;
    const moduleDir = path.join(userDir, 'node_modules', NAME);
    const backup = path.join(
      this.dir,
      'backups',
      new Date().toISOString().replace(/[:.]/g, '-') + '-' + crypto.randomUUID(),
    );
    const packageFiles = ['package.json', 'package-lock.json'];
    try {
      if ((await fs.realpath(this.options.moduleDir)) !== (await fs.realpath(moduleDir)))
        throw Error('Das Gateway muss im Node-RED-userDir installiert sein.');
      if ((await fs.lstat(moduleDir)).isSymbolicLink())
        throw Error(
          'Verlinkte Entwicklungsinstallationen können nicht per Web aktualisiert werden.',
        );
      await fs.access(moduleDir, require('node:fs').constants.W_OK);
      const bytes = await fs.readFile(path.join(this.dir, 'candidate.tgz'));
      if (crypto.createHash('sha256').update(bytes).digest('hex') !== this.state.candidate.sha256)
        throw Error('Die vorbereitete Datei wurde verändert.');
      const disk = await fs.statfs(userDir);
      if (disk.bavail * disk.bsize < 512 * 1024 * 1024 + bytes.length * 5)
        throw Error(
          'Für Sicherung und Installation werden mindestens 512 MiB freier Speicher benötigt.',
        );
      await this.execute('npm', ['--version'], { timeout: 15000 });
      await this.options.stop();
      stopped = true;
      await fs.mkdir(backup, { recursive: true, mode: 0o700 });
      await fs.cp(moduleDir, path.join(backup, 'previous-module'), {
        recursive: true,
        dereference: false,
      });
      for (const file of packageFiles) {
        try {
          await fs.copyFile(path.join(userDir, file), path.join(backup, file));
        } catch (e) {
          if (e.code !== 'ENOENT') throw e;
        }
      }
      const tar = await import('tar');
      await tar.c(
        {
          file: path.join(backup, 'configuration.tgz'),
          cwd: userDir,
          gzip: true,
          filter: (p) =>
            ![
              'node_modules',
              '.npm',
              '.cache',
              'protocol-gateway-updates',
              'protocol-gateway-install-backups',
            ].some(
              (n) => p.replace(/^\.\//, '') === n || p.replace(/^\.\//, '').startsWith(n + '/'),
            ),
        },
        ['.'],
      );
      await fs.chmod(path.join(backup, 'configuration.tgz'), 0o600);
      backedUp = true;
      await fs.copyFile(path.join(this.dir, 'candidate.tgz'), path.join(backup, 'incoming.tgz'));
      await this.save({ backup });
      await this.execute(
        'npm',
        [
          'install',
          '--offline',
          '--ignore-scripts',
          '--engine-strict',
          '--no-audit',
          '--no-fund',
          '--save-exact',
          path.join(backup, 'incoming.tgz'),
        ],
        {
          cwd: userDir,
          timeout: 180000,
          maxBuffer: 1024 * 1024,
          env: { ...process.env, npm_config_update_notifier: 'false' },
        },
      );
      const metadata = JSON.parse(await fs.readFile(path.join(moduleDir, 'package.json'), 'utf8'));
      if (metadata.version !== this.state.target)
        throw Error('Die installierte Version stimmt nicht mit dem Paket überein.');
      await this.execute(
        process.execPath,
        [
          '-e',
          'const p=process.argv[1];if(typeof require(p+"/nodes/gateway.js")!=="function"||!require(p+"/vendor/iec60870").gatewayLocalAddressSupport)process.exit(1)',
          moduleDir,
        ],
        { timeout: 15000 },
      );
      await this.save({
        phase: 'restart-ready',
        message:
          'Installation abgeschlossen. Jetzt Node-RED neu starten. Die Geräteabfrage ist bis dahin angehalten.',
      });
    } catch (e) {
      let restored = !backedUp;
      if (!backedUp) await fs.rm(backup, { recursive: true, force: true }).catch(() => {});
      if (backedUp) {
        try {
          await fs.rm(moduleDir, { recursive: true, force: true });
          await fs.cp(path.join(backup, 'previous-module'), moduleDir, { recursive: true });
          for (const file of packageFiles) {
            try {
              await fs.copyFile(path.join(backup, file), path.join(userDir, file));
            } catch (err) {
              if (err.code === 'ENOENT') await fs.rm(path.join(userDir, file), { force: true });
              else throw err;
            }
          }
          restored = true;
        } catch {
          restored = false;
        }
      }
      if (stopped && restored) await this.options.start().catch(() => {});
      await this.save({
        phase: 'failed',
        message:
          (backedUp
            ? restored
              ? 'Installation fehlgeschlagen; bisheriger Modulstand wiederhergestellt. '
              : 'Wiederherstellung fehlgeschlagen; Sicherung auf dem Host prüfen. '
            : 'Installation nicht gestartet. ') + (e.code ? 'Fehlercode: ' + e.code : e.message),
        backup: backedUp ? backup : null,
      });
    }
  }
  async restart() {
    if (this.state.phase !== 'restart-ready' || !this.options.canRestart)
      throw Error('Ein automatischer Neustart ist hier nicht eingerichtet.');
    await this.save({
      phase: 'restarting',
      message: 'Node-RED startet neu. Die Seite verbindet sich anschließend wieder.',
    });
    setTimeout(() => this.options.restart(), 1200).unref();
    return this.status();
  }
}
module.exports = { Updates, inspect, compare, LIMIT };
