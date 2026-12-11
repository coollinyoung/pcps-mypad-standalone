/** 歷史分段驗收建置工具，不證明桌面退出後的自動交接。
 * 完整接續驗收請使用 verify-update-handoff.mjs；只建置獨立產品，不執行正式安裝器。 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { build, Platform } from 'electron-builder';
import { createHash } from 'node:crypto';
const root = process.cwd(), kind = process.argv[2];
if (!['old', 'new', 'probe'].includes(kind)) throw Error('old/new/probe required');
const stage = path.resolve('artifacts/update-lab-' + kind);
fs.mkdirSync(stage, { recursive: true });
if (kind === 'old') {
  const zip = execFileSync('git', ['archive', '--format=zip', 'v1.0.17'], { maxBuffer: 50 * 1024 * 1024 });
  for (const [name, bytes] of Object.entries(unzipSync(zip))) {
    if (!name || name.endsWith('/')) continue;
    const target = path.resolve(stage, name); if (!target.startsWith(stage + path.sep)) throw Error('archive path');
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, bytes);
  }
} else {
  for (const name of ['src', 'tools', 'resources', 'licenses']) fs.cpSync(path.join(root, name), path.join(stage, name), { recursive: true, filter: p => !p.endsWith('update-signing-private.pem') });
  fs.copyFileSync('package.json', path.join(stage, 'package.json'));
}
const metadata = JSON.parse(fs.readFileSync(path.join(stage, 'package.json')));
if (kind === 'probe') metadata.version = '1.0.19';
metadata.name = 'mypad-update-lab-1210'; metadata.productName = 'MyPad Update Lab 1210';
metadata.build.appId = 'tw.mypad.updatelab.1210'; metadata.build.productName = metadata.productName;
metadata.build.directories.output = path.join(stage, 'output');
metadata.build.win.artifactName = 'MyPad-Update-Lab-${version}.exe';
metadata.build.nsis.shortcutName = 'MyPad Update Lab 1210';
metadata.build.nsis.createDesktopShortcut = false; metadata.build.nsis.createStartMenuShortcut = false;
metadata.build.extraResources = [];
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(metadata, null, 2));
if (!fs.existsSync(path.join(stage, 'node_modules'))) fs.symlinkSync(path.join(root, 'node_modules'), path.join(stage, 'node_modules'), 'junction');
execFileSync(process.execPath, ['tools/build.mjs'], { cwd: stage, stdio: 'inherit' });
const files = await build({ projectDir: stage, targets: Platform.WINDOWS.createTarget('nsis'), publish: 'never' });
const installer = files.find(p => p.endsWith('.exe'));
fs.writeFileSync(path.join(stage, 'receipt.json'), JSON.stringify({ version: metadata.version, appId: metadata.build.appId, productName: metadata.productName, installer, sha256: createHash('sha256').update(fs.readFileSync(installer)).digest('hex') }, null, 2));
console.log('Isolated build complete: ' + metadata.version);
