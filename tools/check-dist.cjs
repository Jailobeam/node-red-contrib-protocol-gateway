'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict'),
  { execFileSync } = require('node:child_process'),
  { unzipSync } = require('fflate');
async function check() {
  const root = path.resolve(__dirname, '..');
  const { name, version } = require('../package.json');
  const title = process.arch === 'arm64' ? 'RaspberryPi-ARM64' : 'Linux-x86_64';
  const folder = `Protokoll-Gateway-${version}-${title}`;
  const files = unzipSync(fs.readFileSync(path.join(root, 'release', folder + '.zip')));
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-install-check-'));
  try {
    for (const [file, bytes] of Object.entries(files)) {
      const target = path.resolve(temporary, file);
      if (!target.startsWith(temporary + path.sep)) throw Error('Ungültiger ZIP-Pfad');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    const userDir = path.join(temporary, 'userDir');
    fs.mkdirSync(userDir);
    execFileSync('sh', [path.join(temporary, folder, 'install.sh'), userDir], { stdio: 'inherit' });
    const installed = path.join(userDir, 'node_modules', name);
    const metadata = require(path.join(installed, 'package.json'));
    assert.equal(metadata.version, version);
    assert.equal(
      Buffer.from(files[folder + '/IEC60870-GPL-3.0.txt']).toString(),
      fs.readFileSync(path.join(root, 'vendor/iec60870/GPL-3.0.txt'), 'utf8'),
    );
    assert(
      Buffer.from(files[folder + '/IEC60870-NOTICE.md'])
        .toString()
        .includes('ih-lib60870-node'),
    );
    const licenseFiles = require(path.join(installed, 'src/license-files'));
    for (const name of licenseFiles.names) assert(fs.existsSync(licenseFiles.resolve(name)));
    assert.deepEqual(metadata.cpu, [process.arch]);
    assert.deepEqual(metadata.os, ['linux']);
    assert(require(path.join(installed, 'vendor/iec60870')).gatewayLocalAddressSupport);
    assert.equal(require(path.join(installed, 'src/changelog')).releases[0].version, version);
    const tgz = Object.keys(files).find((file) => file.endsWith('.tgz'));
    assert.equal(
      (
        await require(path.join(installed, 'src/updates')).inspect(
          Buffer.from(files[tgz]),
          process.arch,
        )
      ).version,
      version,
    );
    assert(fs.readdirSync(path.join(userDir, 'protocol-gateway-install-backups')).length > 0);
    console.log(
      `ZIP, Prüfsummen, Offline-Installer und native IEC-Bibliothek unter ${process.arch} geprüft.`,
    );
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
