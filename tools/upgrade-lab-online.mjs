/** 用獨立簽章與串流傳輸替身驗證下載器，再執行真正的 PowerShell/NSIS 更新。
 * 不覆寫正式更新來源、不發布 probe 版本、不使用正式產品資料。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), { OnlineUpdate } = require('../src/desktop/online-update.cjs');
const phase = process.argv[2], name = 'MyPad Update Lab 1210', data = path.join(process.env.APPDATA, name), install = path.resolve('artifacts/update-lab-installed');
const targetVersion = JSON.parse(fs.readFileSync('package.json')).version;
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if (phase === 'failure') {
  const receipt = JSON.parse(fs.readFileSync('artifacts/update-lab-new/receipt.json')); assert.equal(receipt.appId, 'tw.mypad.updatelab.1210'); assert.equal(hash(receipt.installer), receipt.sha256);
  const outside = path.resolve('artifacts/update-lab-external-marker'), link = path.join(data, 'data', 'blocked-link');
  fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(path.join(outside, 'keep'), 'outside'); fs.symlinkSync(outside, link, 'junction');
  const before = hash(path.join(install, 'resources/app.asar')), db = hash(path.join(data, 'data/mypad.sqlite'));
  try { await assert.rejects(promisify(execFile)(receipt.installer, ['/S', '/currentuser', '/D=' + install], { windowsHide: true, timeout: 120000 }), e => e.code === 44); }
  finally { assert.equal(path.dirname(link), path.join(data, 'data')); assert.ok(fs.lstatSync(link).isSymbolicLink()); fs.unlinkSync(link); }
  assert.equal(hash(path.join(install, 'resources/app.asar')), before); assert.equal(hash(path.join(data, 'data/mypad.sqlite')), db);
  assert.equal(fs.readFileSync(path.join(outside, 'keep'), 'utf8'), 'outside');
  const report = JSON.parse(fs.readFileSync('artifacts/update-lab-acceptance.json')); report.backupFailure44PreservedProgramAndData = true;
  fs.writeFileSync('artifacts/update-lab-acceptance.json', JSON.stringify(report, null, 2)); console.log('Backup failure protection passed');
} else if (phase === 'launch') {
  const receipt = JSON.parse(fs.readFileSync('artifacts/update-lab-new/receipt.json'));
  assert.equal(receipt.appId, 'tw.mypad.updatelab.1210'); assert.equal(receipt.version, targetVersion); assert.equal(hash(receipt.installer), receipt.sha256);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const info = { schema: 1, product: 'pcps-mypad-standalone', arch: 'x64', version: receipt.version, url: `https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v${receipt.version}/MyPad-PCPS-Setup-${receipt.version}-x64.exe`, bytes: fs.statSync(receipt.installer).size, sha256: receipt.sha256 };
  const payload = JSON.stringify(info), envelope = { payload, signature: crypto.sign(null, Buffer.from(payload), privateKey).toString('base64') };
  const updater = new OnlineUpdate({ directory: path.join(data, 'updates'), current: '1.0.17', key: publicKey,
    fetcher: async url => url.endsWith('.json') ? new Response(JSON.stringify(envelope)) : new Response(Readable.toWeb(fs.createReadStream(receipt.installer))) });
  assert.equal((await updater.check()).phase, 'available'); assert.equal((await updater.download()).phase, 'ready');
  const file = updater.installer(), result = path.resolve('artifacts/update-lab-runner-result.json');
  // 工具工作程序結束會清理其子程序；另外建立短生命週期父程序，驗證 runner 等待正常退出。
  const parent = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 1500)'], { windowsHide: true, stdio: 'ignore' });
  const args = ['-ParentId', parent.pid, '-Installer', file, '-ExpectedHash', info.sha256, '-ExpectedSize', info.bytes, '-Executable', path.join(install, name + '.exe'), '-Scope', 'currentuser', '-Version', info.version, '-ResultFile', result, '-LaunchArguments', '--manage --test-random-port'];
  const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
  const command = '& ([scriptblock]::Create([IO.File]::ReadAllText(' + quote(path.resolve('src/desktop/update-runner.ps1')) + '))) ' + args.map((v, i) => i % 2 === 0 ? v : quote(v)).join(' ');
  fs.writeFileSync('artifacts/update-lab-command.ps1', '\uFEFF' + command);
  const log = fs.openSync(path.resolve('artifacts/update-lab-runner.log'), 'w');
  const child = spawn(path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { detached: false, stdio: ['ignore', log, log], windowsHide: true });
  await new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', code => code === 0 ? resolve() : reject(Error('Runner exit ' + code))); });
  fs.closeSync(log);
  const outcome = JSON.parse(fs.readFileSync(result, 'utf8').replace(/^\uFEFF/, '')); assert.equal(outcome.ok, true);
  const report = JSON.parse(fs.readFileSync('artifacts/update-lab-acceptance.json')); report.signedDownloadAndActualRunnerInstalledVersion = receipt.version;
  fs.writeFileSync('artifacts/update-lab-acceptance.json', JSON.stringify(report, null, 2));
  console.log('Verified test download and actual runner installation passed');
  // 留住測試宿主供 CUA 查看重新開啟的桌面視窗；這不是產品的等待行為。
  await new Promise(resolve => setTimeout(resolve, 300000));
} else throw Error('failure/launch required');
