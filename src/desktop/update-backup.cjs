/** 更新專用的原機復原點。服務必須先停止；完整保留 SQLite、授權及 TLS。
 * 不用可攜式 ZIP 的去識別規則，不上傳網路；不跟隨 junction，不覆寫舊備份。
 * 本檔也由安裝器抽出，以舊版 Electron 的 Node 模式執行，支援 v1.0.17 升級。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { planCleanup, windowsRoots, productNames } = require('./install-cleanup.cjs');
const entries = ['data', 'tls', 'lan-https', 'Local State', 'tls-cert.pem', 'tls-key.pem'];
function digest(file) {
  const fd = fs.openSync(file, 'r'), block = Buffer.alloc(1024 * 1024), hash = crypto.createHash('sha256');
  try { let n; while ((n = fs.readSync(fd, block, 0, block.length, null))) hash.update(block.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return hash.digest('hex');
}
function snapshot(directory, version) {
  // 更新前的復原點逐檔比對來源與副本。若新增需要保留的資料目錄，記得一起檢查 entries 及還原流程。
  directory = path.resolve(directory);
  // 沿用清理器的嚴格路徑預檢，包含祖先與所有子目錄，不因備份而讀取連結外的資料。
  planCleanup([path.dirname(directory)], [path.basename(directory)]);
  if (!entries.some(name => fs.existsSync(path.join(directory, name)))) return null;
  const base = path.join(directory, 'update-backups');
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const target = fs.mkdtempSync(path.join(base, new Date().toISOString().replace(/[:.]/g, '-') + '-'));
  const manifest = { schema: 1, purpose: 'mypad-local-update-recovery', beforeVersion: version, created: new Date().toISOString(), files: [] };
  function copy(relative) {
    const from = path.join(directory, relative), to = path.join(target, relative), stat = fs.lstatSync(from);
    if (stat.isSymbolicLink()) throw Error('備份來源包含連結，更新已停止。');
    if (stat.isDirectory()) {
      fs.mkdirSync(to, { recursive: true, mode: 0o700 });
      for (const name of fs.readdirSync(from)) copy(path.join(relative, name));
    } else if (stat.isFile()) {
      fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      const sha256 = digest(from);
      if (digest(to) !== sha256 || fs.statSync(to).size !== stat.size) throw Error('備份校驗未通過，更新已停止。');
      manifest.files.push({ path: relative.split(path.sep).join('/'), bytes: stat.size, sha256 });
    } else throw Error('備份來源不是一般檔案。');
  }
  // 失敗時保留未完成副本供檢查；沒有 COMPLETE.json 就不算成功復原點。
  for (const name of entries) if (fs.existsSync(path.join(directory, name))) copy(name);
  fs.writeFileSync(path.join(target, 'COMPLETE.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });
  return { directory: target, files: manifest.files.length };
}
module.exports = { snapshot, digest };
if (require.main === module) {
  try {
    const metadata = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
    const roots = windowsRoots(process.argv[2], metadata);
    const targets = planCleanup(roots, productNames(metadata).slice(0, 2));
    for (const target of targets) snapshot(target, metadata.version);
    console.log('MYPAD_UPDATE_BACKUP_OK');
  } catch (error) {
    console.error(error.cleanupCode === 'MYPAD_APP_RUNNING' ? 'MYPAD_APP_RUNNING' : 'MYPAD_UPDATE_BACKUP_FAILED');
    process.exitCode = error.cleanupCode === 'MYPAD_APP_RUNNING' ? 43 : 44;
  }
}
