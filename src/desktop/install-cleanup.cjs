/**
 * 安裝／移除專用的資料清理器，以 Electron 的 Node 模式執行，不啟動視窗或伺服器。
 * 僅處理 Windows 已知 AppData 下的本產品目錄，不接受任意刪除路徑。
 * 先驗證全部目標與目錄樹，再刪除；遇到鎖定、權限或連結異常即回報失敗。
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function productNames(metadata) {
  const names = [metadata.productName, metadata.name, metadata.name + '-updater'];
  for (const name of names) {
    if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,90}$/.test(name || ''))
      throw Error('無效的產品資料目錄名稱。');
  }
  return [...new Set(names)];
}

function checkAncestors(target) {
  // 由磁碟根一路檢查，避免中途的 junction / symbolic link 將刪除導向別處。
  let cursor = path.parse(target).root;
  for (const part of target.slice(cursor.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    try {
      if (fs.lstatSync(cursor).isSymbolicLink()) throw Error('資料路徑含連結，已停止清理：' + cursor);
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
  }
}

function inspectTree(target) {
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) throw Error('資料目錄內含連結，已停止清理：' + target);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(target)) inspectTree(path.join(target, name));
  }
}

function planCleanup(roots, names) {
  // 先列出所有候選目錄並預檢父目錄和子樹，避免清到連結指向的其他資料。更新前建立備份也共用這份清單，切勿在這裡執行刪除。
  if (!Array.isArray(roots) || roots.length === 0) throw Error('找不到 Windows 使用者資料位置。');
  const planned = new Map();
  for (const root of roots) {
    if (typeof root !== 'string' || !path.isAbsolute(root) || root.includes('\0'))
      throw Error('資料位置必須是絕對路徑。');
    const base = path.resolve(root);
    if (base === path.parse(base).root) throw Error('不能以磁碟根目錄作為資料位置。');
    checkAncestors(base);
    for (const name of names) {
      if (!/^[A-Za-z0-9][A-Za-z0-9 -]{2,90}$/.test(name)) throw Error('無效的資料目錄名稱。');
      const target = path.resolve(base, name);
      if (path.dirname(target) !== base || target === base) throw Error('清理路徑越界。');
      checkAncestors(target);
      try {
        inspectTree(target);
        planned.set(process.platform === 'win32' ? target.toLowerCase() : target, target);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  return [...planned.values()];
}

function cleanData(roots, names, beforeRemove = () => {}) {
  const targets = planCleanup(roots, names);
  // 全部路徑已完成預檢後，才清除本產品曾加入目前使用者的精確憑證。
  for (const target of targets) beforeRemove(target);
  for (const target of targets) {
    // 刪除前再次檢查實際絕對路徑；不使用 shell 字串、萬用字元或延後重開機刪除。
    checkAncestors(target);
    inspectTree(target);
    fs.rmSync(target, { recursive: true, force: false, maxRetries: 2, retryDelay: 150 });
    if (fs.existsSync(target)) throw Error('仍有資料未刪除：' + target);
  }
  return targets.length;
}

const windowsFailures = {
  MYPAD_APP_RUNNING: 'MyPad 仍在執行，請先結束所有使用者的 MyPad，再按重試。',
  MYPAD_ADMIN_REQUIRED: '全機清理需要系統管理員權限。',
  MYPAD_PROFILE_INVALID: 'Windows 使用者設定檔位置異常，已停止清理。',
  MYPAD_PROFILE_REDIRECTED: 'AppData 重新導向至設定檔以外，請由資訊組核對後再安裝或移除。',
  MYPAD_WINDOWS_CHECK_FAILED: '無法完成 Windows 資料位置與程序檢查，已停止清理。',
};
function windowsFailure(code) {
  const safeCode = Object.hasOwn(windowsFailures, code) ? code : 'MYPAD_WINDOWS_CHECK_FAILED';
  return Object.assign(new Error(windowsFailures[safeCode]), { cleanupCode: safeCode });
}
function windowsRoots(scope, metadata, run = execFileSync) {
  if (process.platform !== 'win32' || !['current', 'all'].includes(scope))
    throw Error('只支援 Windows 的 current／all 安裝範圍。');
  productNames(metadata);
  // 下列 PowerShell 只讀取系統目錄、權限及程序，不執行刪除，也不變更執行原則。
  // 以 Unicode EncodedCommand 傳入、UTF-8 JSON 回傳；錯誤只用固定 ASCII 代碼。
  // 避免 Windows PowerShell 5.1 的主控台編碼讓中文變亂碼，也不把整段命令當訊息顯示。
  const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ('${scope}' -eq 'all' -and -not $admin) { throw 'MYPAD_ADMIN_REQUIRED' }
$running = @(Get-Process -Name '${metadata.productName}' -ErrorAction SilentlyContinue | Where-Object Id -ne ${process.pid})
if ($running.Count -gt 0) { throw 'MYPAD_APP_RUNNING' }
$roots = @([Environment]::GetFolderPath('ApplicationData'), [Environment]::GetFolderPath('LocalApplicationData'))
if ('${scope}' -eq 'all') {
  foreach ($key in Get-ChildItem -LiteralPath 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\ProfileList') {
    if ($key.PSChildName -notmatch '^S-1-(5-21|12-1)-') { continue }
    $profile = [Environment]::ExpandEnvironmentVariables((Get-ItemProperty -LiteralPath $key.PSPath).ProfileImagePath)
    if (-not [IO.Path]::IsPathRooted($profile) -or $profile -eq [IO.Path]::GetPathRoot($profile)) { throw 'MYPAD_PROFILE_INVALID' }
    $roaming = Join-Path $profile 'AppData\\Roaming'
    $local = Join-Path $profile 'AppData\\Local'
    $shellKey = 'Registry::HKEY_USERS\\' + $key.PSChildName + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders'
    if (Test-Path -LiteralPath $shellKey) {
      $known = Get-ItemProperty -LiteralPath $shellKey
      foreach ($candidate in @($known.AppData, $known.'Local AppData')) {
        if ($candidate -and -not ([IO.Path]::GetFullPath($candidate).StartsWith([IO.Path]::GetFullPath($profile).TrimEnd('\\') + '\\', [StringComparison]::OrdinalIgnoreCase))) {
          throw 'MYPAD_PROFILE_REDIRECTED'
        }
      }
      if ($known.AppData) { $roaming = $known.AppData }
      if ($known.'Local AppData') { $local = $known.'Local AppData' }
    }
    $roots += @($roaming, $local)
  }
}
ConvertTo-Json -Compress -InputObject @{ok=$true; roots=@($roots | Where-Object { $_ } | Select-Object -Unique)}
} catch {
  $code = [string]$_.Exception.Message
  if ($code -notin @('MYPAD_APP_RUNNING','MYPAD_ADMIN_REQUIRED','MYPAD_PROFILE_INVALID','MYPAD_PROFILE_REDIRECTED')) { $code = 'MYPAD_WINDOWS_CHECK_FAILED' }
  ConvertTo-Json -Compress -InputObject @{ok=$false; code=$code}
}
`;
  const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  let result;
  try {
    const output = run(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024,
    });
    result = JSON.parse(output.replace(/^\uFEFF/, '').trim());
  } catch { throw windowsFailure('MYPAD_WINDOWS_CHECK_FAILED'); }
  if (result?.ok !== true) throw windowsFailure(result?.code);
  if (!Array.isArray(result.roots) || !result.roots.length || result.roots.some(root => typeof root !== 'string'))
    throw windowsFailure('MYPAD_WINDOWS_CHECK_FAILED');
  return result.roots;
}

module.exports = { productNames, planCleanup, cleanData, windowsRoots };
if (require.main === module) {
  try {
    const scope = process.argv[2];
    const metadata = require('../../package.json');
    const count = cleanData(windowsRoots(scope, metadata), productNames(metadata), require('./tls-trust.cjs').removeOwnedTrust);
    // nsExec 依 Windows 字碼頁解讀主控台輸出；只輸出 ASCII，中文由 Unicode 安裝器顯示。
    console.log('MYPAD_CLEANUP_OK ' + count);
  } catch (error) {
    console.error(Object.hasOwn(windowsFailures, error.cleanupCode) ? error.cleanupCode : 'MYPAD_CLEANUP_FAILED');
    process.exitCode = error.cleanupCode === 'MYPAD_APP_RUNNING' ? 43 : 42;
  }
}
