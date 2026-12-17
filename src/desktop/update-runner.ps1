# 與 update-launch.cjs 配對使用。通知主程式已接手後，才能等它釋放安裝目錄。失敗時請先看更新紀錄中的最後階段。
# 等待教師確認後的正常結束，不終止任何 MyPad 程序。
# 簽章已由主程序核對；真正啟動前再次核對完整檔案雜湊與大小。
param([int]$ParentId,[string]$Installer,[string]$ExpectedHash,[long]$ExpectedSize,[string]$Executable,[ValidateSet('currentuser','allusers')][string]$Scope,[string]$Version,[string]$ResultFile,[string]$ReadyFile,[ValidateSet('--manage','--manage --test-random-port')][string]$LaunchArguments='--manage')
$ErrorActionPreference = 'Stop'
$result = @{ok=$false;code='UPDATE_START_FAILED';version=$Version;at=[DateTime]::UtcNow.ToString('o');stage='starting'}
$logFile = Join-Path ([IO.Path]::GetDirectoryName($Installer)) 'update-install-log.json'
$events = [Collections.Generic.List[object]]::new()
function Write-UpdateStage([string]$stage) {
  $result.stage = $stage
  $events.Add(@{stage=$stage;at=[DateTime]::UtcNow.ToString('o')})
  [IO.File]::WriteAllText($logFile, (ConvertTo-Json -InputObject @($events.ToArray()) -Compress), [Text.UTF8Encoding]::new($false))
}
try {
  if ($ReadyFile) { @{ready=$true;pid=$PID} | ConvertTo-Json -Compress | Set-Content -LiteralPath $ReadyFile -Encoding UTF8 }
  Write-UpdateStage 'waiting-for-app-exit'
  for ($attempt=0; Get-Process -Id $ParentId -ErrorAction SilentlyContinue; $attempt++) {
    if ($attempt -ge 120) { throw 'MYPAD_STILL_RUNNING' }
    Start-Sleep -Milliseconds 500
  }
  Write-UpdateStage 'verifying-installer'
  # 不依賴父程序帶來的 PSModulePath；Windows PowerShell 與 PowerShell 7 的模組不能混用。
  $inputFile = [IO.File]::OpenRead($Installer)
  $hasher = [Security.Cryptography.SHA256]::Create()
  try { $actualHash = [BitConverter]::ToString($hasher.ComputeHash($inputFile)).Replace('-','').ToLowerInvariant() }
  finally { $inputFile.Dispose(); $hasher.Dispose() }
  if (([IO.FileInfo]$Installer).Length -ne $ExpectedSize -or $actualHash -ne $ExpectedHash) { throw 'UPDATE_HASH_MISMATCH' }
  $installDirectory = [IO.Path]::GetDirectoryName($Executable)
  # NSIS 的 /D 必須放最後，目錄不另加引號；Start-Process 直接啟動 EXE，不經 cmd。
  Write-UpdateStage 'installing'
  $installerProcess = Start-Process -FilePath $Installer -ArgumentList ('/S /'+$Scope+' /D='+$installDirectory) -WindowStyle Hidden -Wait -PassThru
  $result.code=$installerProcess.ExitCode
  $result.ok=($installerProcess.ExitCode -eq 0)
  Write-UpdateStage 'installer-exited'
} catch {
  $result.code='UPDATE_START_FAILED'
  if ($_.Exception.Message -in @('MYPAD_STILL_RUNNING','UPDATE_HASH_MISMATCH')) { $result.code=$_.Exception.Message }
  if ($_.Exception -is [ComponentModel.Win32Exception]) { $result.nativeError=$_.Exception.NativeErrorCode }
}
$result | ConvertTo-Json -Compress | Set-Content -LiteralPath $ResultFile -Encoding UTF8
Write-UpdateStage 'relaunching'
Start-Process -FilePath $Executable -ArgumentList $LaunchArguments -WindowStyle Hidden
