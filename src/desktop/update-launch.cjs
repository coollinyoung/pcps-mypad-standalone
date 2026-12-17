/** 確認自有更新程序已啟動後才關閉授課服務；無回應時保留原程式。 */
const fs = require('node:fs');
function parseInstallScope(value) {
  const scope = String(value).trim().toLowerCase();
  if (['current', 'currentuser'].includes(scope)) return 'currentuser';
  if (['all', 'allusers'].includes(scope)) return 'allusers';
  throw Error('無法確認安裝範圍，請改用新版安裝程式更新。');
}
async function waitForUpdateRunner(file, child, timeoutMs = 10000) {
  // 讀到 ready 檔時要核對程序編號，避免誤用前次留下的信號。檔案剛寫到一半也可能暫時無法解析，允許在期限內重讀。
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

/** Windows Node 子程序會隨父程序結束；由 Start-Process 啟動獨立 worker。 */
async function launchUpdateRunner({ powershell, command, readyFile, timeoutMs = 15000 }) {
  const { execFile } = require('node:child_process');
  const { promisify } = require('node:util');
  const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
  const encoded = Buffer.from(command, 'utf16le').toString('base64');
  const broker = "$ErrorActionPreference='Stop'; $worker=Start-Process -FilePath " + quote(powershell) +
    " -ArgumentList '-NoLogo -NoProfile -NonInteractive -EncodedCommand " + encoded +
    "' -WindowStyle Hidden -PassThru; [Console]::WriteLine($worker.Id)";
  const { stdout } = await promisify(execFile)(powershell,
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(broker, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: timeoutMs, maxBuffer: 8192 });
  const value = stdout.trim();
  if (!/^\d+$/.test(value) || Number(value) < 1) throw Error('Windows 未回報更新程序，原課程仍可使用。');
  const pid = Number(value);
  try { await waitForUpdateRunner(readyFile, { pid, exitCode: null }, timeoutMs); }
  catch (error) { try { process.kill(pid); } catch {} throw error; }
  return { pid };
}
module.exports = { waitForUpdateRunner, parseInstallScope, launchUpdateRunner };
