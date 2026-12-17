/** Windows 信任變更只能由原生管理視窗在本人確認後呼叫。安裝程式不預先信任 CA。 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { rootInfo, atomicJson } = require('./tls-manager.cjs');
const options = { encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 256 * 1024, stdio: ['ignore', 'pipe', 'pipe'] };
const system = file => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', file);
function thumbprint(pem) { return rootInfo(pem).fingerprint.replaceAll(':', ''); }
function trusted(pem, run = execFileSync) {
  // 僅插入由 X509Certificate 產生的十六進位指紋；不拼接路徑、使用者文字或命令。
  const thumb = thumbprint(pem);
  const script = `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; if (Test-Path -LiteralPath 'Cert:\\CurrentUser\\Root\\${thumb}') { 'yes' } else { 'no' }`;
  try {
    const result = run(system('WindowsPowerShell/v1.0/powershell.exe'), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], options).replace(/^\uFEFF/, '').trim();
    if (!['yes', 'no'].includes(result)) throw Error('invalid-result');
    return result === 'yes';
  } catch { throw Error('無法讀取目前 Windows 使用者的 HTTPS 信任清單，請洽資訊組。'); }
}
function installTrust(manager, consent, run = execFileSync) {
  if (consent !== true) throw Error('尚未確認 HTTPS 憑證信任。');
  const der = manager.publicCertificate();
  const cert = rootInfo(der);
  const file = path.join(manager.folder, 'MyPad-HTTPS.cer');
  fs.writeFileSync(file, der);
  // 先記錄撤銷所需的公開身分；即使程序中斷，移除工具仍能清除精確的同一張憑證。
  atomicJson(path.join(manager.folder, 'trusted.json'), { schema: 1, fingerprint: cert.fingerprint256 });
  try {
    run(system('certutil.exe'), ['-user', '-addstore', 'Root', file], options);
    if (!trusted(der, run)) throw Error('not-trusted');
  } catch { throw Error('Windows 尚未信任 MyPad 憑證。請確認 Windows 對話框，或請資訊組協助安裝公開憑證。'); }
}
function removeOwnedTrust(directory, run = execFileSync) {
  // 同一台電腦可能裝有多套 MyPad。先比對這個資料目錄的信任紀錄與憑證指紋，切勿用顯示名稱批次移除。
  const folder = path.join(directory, 'tls'), marker = path.join(folder, 'trusted.json');
  if (!fs.existsSync(marker)) return false;
  const saved = JSON.parse(fs.readFileSync(marker, 'utf8'));
  const authority = JSON.parse(fs.readFileSync(path.join(folder, 'authority.json'), 'utf8'));
  const cert = rootInfo(authority.cert);
  if (saved.schema !== 1 || saved.fingerprint !== cert.fingerprint256) throw Error('HTTPS 信任紀錄不一致，已停止移除。');
  if (trusted(authority.cert, run)) {
    run(system('certutil.exe'), ['-user', '-delstore', 'Root', thumbprint(authority.cert)], options);
    if (trusted(authority.cert, run)) throw Error('無法移除本使用者的 MyPad HTTPS 憑證。');
  }
  return true;
}
module.exports = { trusted, installTrust, removeOwnedTrust };
