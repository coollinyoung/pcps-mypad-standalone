/** 真實 NSIS 個人安裝升級／重設／移除，必須核對獨立產品及建置雜湊。 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extractFile } from '@electron/asar';
const run = promisify(execFile), root = process.cwd(), phase = process.argv[2];
const targetVersion = JSON.parse(fs.readFileSync('package.json')).version;
const name = 'MyPad Update Lab 1210', directory = path.join(process.env.APPDATA, name), install = path.resolve('artifacts/update-lab-installed');
const production = path.join(process.env.APPDATA, 'PCPS MyPad/data/mypad.sqlite');
const digest = p => fs.existsSync(p) ? crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') : null;
const reportFile = path.resolve('artifacts/update-lab-acceptance.json');
const report = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile)) : { productionBefore: digest(production) };
function receipt(kind) {
  const build = path.resolve('artifacts/update-lab-' + kind), r = JSON.parse(fs.readFileSync(path.join(build, 'receipt.json')));
  assert.equal(r.appId, 'tw.mypad.updatelab.1210'); assert.equal(r.productName, name); assert.equal(digest(r.installer), r.sha256);
  const metadata = JSON.parse(extractFile(path.join(build, 'output/win-unpacked/resources/app.asar'), 'package.json'));
  assert.equal(metadata.productName, name); assert.equal(metadata.name, 'mypad-update-lab-1210'); assert.equal(metadata.version, r.version);
  return r;
}
const execute = (file, args) => run(file, args, { windowsHide: true, timeout: 180000, maxBuffer: 2 * 1024 * 1024 });
const fixture = action => execute(path.resolve('node_modules/electron/dist/electron.exe'), [path.resolve('tools/upgrade-lab-fixture.cjs'), action, root]);
if (phase === 'reseed') {
  assert.equal(report.seededVersion, '1.0.17');
  await execute(receipt('new').installer, ['/S', '/currentuser', '/MYPADRESET', '/D=' + install]);
  assert.equal(fs.existsSync(directory), false);
  await execute(receipt('old').installer, ['/S', '/currentuser', '/D=' + install]);
  await fixture('seed'); report.dbBefore = digest(path.join(directory, 'data/mypad.sqlite'));
} else if (phase === 'seed') {
  assert.equal(fs.existsSync(install), false); assert.equal(fs.existsSync(directory), false);
  await execute(receipt('old').installer, ['/S', '/currentuser', '/D=' + install]);
  assert.equal(JSON.parse(extractFile(path.join(install, 'resources/app.asar'), 'package.json')).version, '1.0.17');
  await fixture('seed'); report.seededVersion = '1.0.17'; report.dbBefore = digest(path.join(directory, 'data/mypad.sqlite'));
} else if (phase === 'upgrade') {
  assert.equal(report.seededVersion, '1.0.17');
  await execute(receipt('new').installer, ['/S', '/currentuser', '/D=' + install]);
  assert.equal(JSON.parse(extractFile(path.join(install, 'resources/app.asar'), 'package.json')).version, targetVersion);
  assert.equal(digest(path.join(directory, 'data/mypad.sqlite')), report.dbBefore);
  const backups = fs.readdirSync(path.join(directory, 'update-backups')).filter(n => fs.existsSync(path.join(directory, 'update-backups', n, 'COMPLETE.json')));
  assert.ok(backups.length);
  for (const b of backups) {
    const base = path.join(directory, 'update-backups', b), manifest = JSON.parse(fs.readFileSync(path.join(base, 'COMPLETE.json')));
    assert.equal(manifest.beforeVersion, '1.0.17');
    for (const f of manifest.files) assert.equal(digest(path.join(base, f.path)), f.sha256);
  }
  await fixture('verify'); await fixture('verify');
  report.upgradePreserved = true; report.verifiedBackups = backups.length; report.restartVerified = true;
  report.runtime = JSON.parse(fs.readFileSync('artifacts/update-lab-runtime-result.json'));
} else if (phase === 'online-verify') {
  assert.equal(report.signedDownloadAndActualRunnerInstalledVersion, targetVersion);
  assert.equal(JSON.parse(extractFile(path.join(install, 'resources/app.asar'), 'package.json')).version, targetVersion);
  const base = path.join(directory, 'update-backups');
  const complete = fs.readdirSync(base).filter(n => fs.existsSync(path.join(base, n, 'COMPLETE.json')));
  assert.ok(complete.length);
  for (const name of complete) {
    const folder = path.join(base, name), manifest = JSON.parse(fs.readFileSync(path.join(folder, 'COMPLETE.json')));
    assert.equal(manifest.beforeVersion, '1.0.17');
    assert.equal(digest(path.join(folder, 'data/mypad.sqlite')), report.dbBefore);
    for (const file of manifest.files) assert.equal(digest(path.join(folder, file.path)), file.sha256);
  }
  await fixture('verify'); await fixture('verify'); report.onlineUpgradePreserved = true; report.upgradePreserved = true; report.restartVerified = true;
  report.runtime = JSON.parse(fs.readFileSync('artifacts/update-lab-runtime-result.json'));
} else if (phase === 'reset-remove') {
  assert.equal(report.upgradePreserved, true);
  await execute(receipt('new').installer, ['/S', '/currentuser', '/MYPADRESET', '/D=' + install]);
  assert.equal(fs.existsSync(directory), false); report.explicitResetCleared = true;
  await fixture('seed');
  await execute(path.join(install, 'Uninstall ' + name + '.exe'), ['/S', '/currentuser']);
  // NSIS 會由暫存副本完成自我移除，等待產品資料與程式確實消失。
  const deadline = Date.now() + 30000;
  while ((fs.existsSync(directory) || fs.existsSync(path.join(install, name + '.exe'))) && Date.now() < deadline) await new Promise(r => setTimeout(r, 200));
  assert.equal(fs.existsSync(directory), false); report.uninstallCleared = true;
  assert.equal(fs.existsSync(path.join(install, name + '.exe')), false);
} else throw Error('seed/upgrade/reset-remove required');
assert.equal(digest(production), report.productionBefore); report.productionUnchanged = true;
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2)); console.log(JSON.stringify({ phase, ...report }));
