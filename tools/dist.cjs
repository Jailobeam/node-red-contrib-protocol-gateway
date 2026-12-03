'use strict';
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { execFileSync } = require('node:child_process'),
  { zipSync } = require('fflate');

const root = path.resolve(__dirname, '..');
const arch = process.argv[2] || process.arch;
if (process.platform !== 'linux' || !['x64', 'arm64'].includes(arch))
  throw Error('Distributionspakete unter Linux für x64 oder arm64 bauen.');
const npmCli = process.env.npm_execpath;
if (!npmCli) throw Error('Bitte mit npm run dist aufrufen.');
const pkg = require('../package.json');
const target = 'linux-' + arch;
const title = arch === 'arm64' ? 'RaspberryPi-ARM64' : 'Linux-x86_64';
const output = path.join(root, 'release');
fs.mkdirSync(output, { recursive: true });
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-dist-'));
function pack(cwd) {
  const result = execFileSync(
    process.execPath,
    [npmCli, 'pack', '--json', '--pack-destination', temporary],
    { cwd, encoding: 'utf8' },
  );
  return path.join(temporary, JSON.parse(result)[0].filename);
}
try {
  const original = pack(root);
  const stage = path.join(temporary, 'stage');
  fs.mkdirSync(stage);
  execFileSync('tar', ['-xzf', original, '-C', stage]);
  const packageRoot = path.join(stage, 'package');
  const packageFile = path.join(packageRoot, 'package.json');
  const metadata = JSON.parse(fs.readFileSync(packageFile));
  metadata.os = ['linux'];
  metadata.cpu = [arch];
  fs.writeFileSync(packageFile, JSON.stringify(metadata, null, 2) + '\n');
  const builds = path.join(packageRoot, 'vendor/iec60870/builds');
  for (const entry of fs.readdirSync(builds)) {
    if (entry !== 'linux_' + arch)
      fs.rmSync(path.join(builds, entry), { recursive: true, force: true });
  }
  if (arch === process.arch) {
    const binding = require(path.join(builds, 'linux_' + arch, 'addon_iec60870.node'));
    if (!binding.gatewayLocalAddressSupport) throw Error('Native Bind-IP-Erweiterung fehlt.');
  }
  const tgzName = `${pkg.name}-${pkg.version}-${target}.tgz`;
  fs.copyFileSync(pack(packageRoot), path.join(output, tgzName));
  const content = {};
  content[tgzName] = fs.readFileSync(path.join(output, tgzName));
  for (const file of [
    'README.md',
    'INSTALLATION.md',
    'CHANGELOG.md',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
  ])
    content[file] = fs.readFileSync(path.join(root, file));
  content['Gateway-Flow.json'] = fs.readFileSync(path.join(root, 'examples/Gateway.json'));
  content['IEC60870-GPL-3.0.txt'] = fs.readFileSync(path.join(root, 'vendor/iec60870/GPL-3.0.txt'));
  content['IEC60870-NOTICE.md'] = fs.readFileSync(path.join(root, 'vendor/iec60870/NOTICE.md'));
  content['web-updates-aktivieren.sh'] = fs.readFileSync(
    path.join(root, 'tools/enable-web-updates.sh'),
  );
  content['install.sh'] = Buffer.from(
    fs
      .readFileSync(path.join(root, 'tools/install.sh'), 'utf8')
      .replaceAll('@PACKAGE@', tgzName)
      .replaceAll('@ARCH@', arch),
  );
  content['BITTE-ZUERST-LESEN.txt'] = Buffer.from(
    `Protokoll-Gateway ${pkg.version} – ${title}\n\nFür Node-RED 5 und Node.js ab 22.9.\n${arch === 'arm64' ? 'Raspberry Pi OS Bookworm 64 Bit oder neuer; aarch64, glibc ab 2.36.' : 'Linux x86-64 (uname -m: x86_64), zum Beispiel Debian oder Ubuntu mit glibc.'}\n\n1. ZIP entpacken.\n2. In Node-RED: Palette verwalten → Installieren → Upload.\n3. Die Datei ${tgzName} auswählen.\n4. Node-RED neu starten und Gateway mit Strg+F5 neu laden.\n\nVor einem Update das vollständige Node-RED-userDir sichern.\nDer bestehende Gateway-Node und die Konfiguration werden beibehalten.\nDen Beispielflow nur bei einer Erstinstallation importieren.\n\nAlternativ: Node-RED stoppen und als Besitzer des userDir\nsh install.sh /absoluter/pfad/zum/userDir\nausführen, danach den vorhandenen Dienst wieder starten.\n\nDas ZIP enthält keine zweite Node-RED-Installation.\nDie gebündelten Laufzeitabhängigkeiten erlauben eine Offline-Installation.\n\nQuellcode und Releases:\nhttps://github.com/Jailobeam/node-red-contrib-protocol-gateway\n\nLizenz: GPL-3.0-only. Zugehörige native Quellen liegen auch in der TGZ\nunter vendor/iec60870/source/.\n`,
  );
  content['SHA256SUMS.txt'] = Buffer.from(
    Object.entries(content)
      .map(([name, data]) => crypto.createHash('sha256').update(data).digest('hex') + '  ' + name)
      .join('\n') + '\n',
  );
  const folder = `Protokoll-Gateway-${pkg.version}-${title}`;
  const files = Object.fromEntries(
    Object.entries(content).map(([name, data]) => [folder + '/' + name, data]),
  );
  fs.writeFileSync(path.join(output, folder + '.zip'), zipSync(files, { level: 1 }));
  console.log(JSON.stringify({ version: pkg.version, target, tgz: tgzName, zip: folder + '.zip' }));
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
