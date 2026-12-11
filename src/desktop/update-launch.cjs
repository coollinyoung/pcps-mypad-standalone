/** 確認自有更新程序已啟動後才關閉授課服務；無回應時保留原程式。 */
const fs = require('node:fs');
function parseInstallScope(value) {
  const scope = String(value).trim().toLowerCase();
  if (['current', 'currentuser'].includes(scope)) return 'currentuser';
  if (['all', 'allusers'].includes(scope)) return 'allusers';
  throw Error('無法確認安裝範圍，請改用新版安裝程式更新。');
}
async function waitForUpdateRunner(file, child, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode) throw Error('Windows 更新程序未能啟動；原課程仍可使用，請重試或下載安裝程式覆蓋更新。');
    try {
      const value = JSON.parse(await fs.promises.readFile(file, 'utf8').then(s => s.replace(/^\uFEFF/, '')));
      if (value.ready === true && value.pid === child.pid) return;
    } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw Error('Windows 更新程序沒有回應；已保留原課程，請重試或下載安裝程式覆蓋更新。');
}
module.exports = { waitForUpdateRunner, parseInstallScope };
