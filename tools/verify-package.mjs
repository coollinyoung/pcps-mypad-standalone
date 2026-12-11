/** 核對封裝來源與敏感檔案排除；公鑰可公開，簽章私鑰不可進包。 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { extractFile, listPackage } from '@electron/asar';
import { loadDriveClient } from '../src/server/drive-client.mjs';
const version = JSON.parse(fs.readFileSync('package.json')).version;
const resources = path.resolve(process.argv[2] || 'release/win-unpacked', 'resources');
const archive = path.join(resources, 'app.asar');
assert.equal(JSON.parse(extractFile(archive, 'package.json')).version, version);
assert.deepEqual(extractFile(archive, 'COPYRIGHT.md'), fs.readFileSync('COPYRIGHT.md'));
const files = listPackage(archive).map(p => p.split(path.sep).join('/')).filter(p => !p.startsWith('/node_modules/'));
assert.ok(!files.some(p => /\.(sqlite|db)(-|$)|^\/(artifacts|data|release|test)\/|\/(authority|server)\.json$|\.cer$|private\.pem$/.test(p)));
assert.deepEqual(extractFile(archive, path.normalize('src/desktop/update-public.pem')), fs.readFileSync('src/desktop/update-public.pem'));
assert.deepEqual(fs.readFileSync(path.join(resources, 'drive-desktop.json')), fs.readFileSync('resources/drive-desktop.json'));
assert.deepEqual(fs.readFileSync(path.join(resources, 'school-google-project.json')), fs.readFileSync('resources/school-google-project.json'));
// 驗證包內實際用戶端與公開學校專案識別一致，輸出只記錄非機密 projectId。
const schoolPolicy = JSON.parse(fs.readFileSync('resources/school-google-project.json'));
assert.equal(schoolPolicy.projectId, 'pcps-mypad');
assert.equal(loadDriveClient(resources).clientId, schoolPolicy.clientId);
let checked = 0;
for (const file of files.filter(p => /^\/(src|dist)\//.test(p))) {
  const local = file.slice(1);
  if (!fs.existsSync(local) || !fs.statSync(local).isFile()) continue;
  assert.deepEqual(extractFile(archive, path.normalize(local)), fs.readFileSync(local), local); checked++;
}
const name = `MyPad-PCPS-Setup-${version}-x64.exe`, bytes = fs.readFileSync('release/' + name);
const result = { version, packedSourcesMatch: checked, noCourseDataOrTlsPrivateKeys: true, noUpdateSigningPrivateKey: true, schoolDriveConfigurationMatched: true, schoolProjectId: schoolPolicy.projectId,
  installer: { name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } };
fs.writeFileSync(`artifacts/v${version}-package-validation.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
