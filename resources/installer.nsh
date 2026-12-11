; v1.0.18 起更新保留資料；只有明確重設與解除安裝才清除。
!include nsDialogs.nsh
!ifndef BUILD_UNINSTALLER
  Var MyPadReset
  Var MyPadResetCheckbox
!endif

!macro customInit
  StrCpy $MyPadReset 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/MYPADRESET" $1
  ${IfNot} ${Errors}
    StrCpy $MyPadReset 1
  ${EndIf}
!macroend

; 不沿用上游強制結束程序的預設；其他使用者仍上課時也必須停止安裝。
!macro customCheckAppRunning
  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $0
  ${If} $0 != 603
    ${IfNot} ${Silent}
      MessageBox MB_ICONEXCLAMATION|MB_OK "MyPad 仍在執行，或無法確認程序狀態。請結束授課並關閉桌面管理視窗後再更新。安裝器不會強制中斷課程。"
    ${EndIf}
    SetErrorLevel 43
    Abort
  ${EndIf}
  !ifndef BUILD_UNINSTALLER
    ; 在舊移除器與程式替換之前建立復原點；備份失敗則整次更新停止。
    IfFileExists "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 mypad_backup_done
    InitPluginsDir
    SetOutPath "$PLUGINSDIR\mypad-backup"
    File /oname=update-backup.cjs "${PROJECT_DIR}\src\desktop\update-backup.cjs"
    File /oname=install-cleanup.cjs "${PROJECT_DIR}\src\desktop\install-cleanup.cjs"
    System::Call 'Kernel32::SetEnvironmentVariableW(w "ELECTRON_RUN_AS_NODE", w "1")'
    StrCpy $0 "current"
    ${If} $installMode == "all"
      StrCpy $0 "all"
    ${EndIf}
    nsExec::ExecToStack '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "$PLUGINSDIR\mypad-backup\update-backup.cjs" $0 "$INSTDIR\resources\app.asar\package.json"'
    Pop $1
    Pop $2
    System::Call 'Kernel32::SetEnvironmentVariableW(w "ELECTRON_RUN_AS_NODE", p 0)'
    ${If} $1 != 0
      ${IfNot} ${Silent}
        MessageBox MB_ICONSTOP|MB_OK "更新前備份未完成，原程式與資料仍保留。請檢查磁碟空間、資料夾權限及 MyPad 是否已全部關閉，再重試（代碼 44）。"
      ${EndIf}
      SetErrorLevel 44
      Abort
    ${EndIf}
    mypad_backup_done:
  !endif
!macroend

!macro customPageAfterChangeDir
  Page custom MyPadFreshInstallPage MyPadFreshInstallLeave
  Function MyPadFreshInstallPage
    nsDialogs::Create 1018
    Pop $0
    ${NSD_CreateLabel} 0 0 100% 80u "一般安裝與更新會保留課程、附件、登入設定及 HTTPS 憑證。首次安裝於沒有資料的電腦才是全新 MyPad。$\r$\n$\r$\n更新前會自動建立本機復原點。請結束授課並關閉 MyPad 後再安裝。"
    Pop $0
    ${NSD_CreateCheckbox} 0 88u 100% 30u "我要重設為全新 MyPad：刪除課程、附件、授權、憑證與內部備份"
    Pop $MyPadResetCheckbox
    ${NSD_SetState} $MyPadResetCheckbox $MyPadReset
    nsDialogs::Show
  FunctionEnd
  Function MyPadFreshInstallLeave
    ${NSD_GetState} $MyPadResetCheckbox $MyPadReset
    ${If} $MyPadReset == 1
      MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "確定重設並永久刪除 MyPad 本機資料？需要保留的課程請先另存外部 ZIP 或 Drive。全機模式會重設所有 Windows 使用者。" IDYES mypad_reset_confirmed
      Abort
      mypad_reset_confirmed:
    ${EndIf}
  FunctionEnd
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "解除安裝並刪除 MyPad 本機資料"
  !define MUI_WELCOMEPAGE_TEXT "解除安裝會刪除 MyPad 管理的本機資料，包括課程、資料庫、附件、背景、登入資料與內部備份。$\r$\n$\r$\n如需保留，請先取消並匯出完整 ZIP 至其他位置。自行匯出的外部 ZIP 與 Google Drive 備份不會刪除。"
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro MyPadCleanData
  mypad_cleanup_retry:
  StrCpy $0 "current"
  ${If} $installMode == "all"
    StrCpy $0 "all"
  ${EndIf}
  ; Node 模式不會建立 Electron 快取或開啟教師看板。
  System::Call 'Kernel32::SetEnvironmentVariableW(w "ELECTRON_RUN_AS_NODE", w "1")'
  nsExec::ExecToStack '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "$INSTDIR\resources\app.asar\src\desktop\install-cleanup.cjs" $0'
  Pop $1
  Pop $2
  System::Call 'Kernel32::SetEnvironmentVariableW(w "ELECTRON_RUN_AS_NODE", p 0)'
  DetailPrint "$2"
  ${If} $1 != 0
    ${If} $1 == 43
      ${IfNot} ${Silent}
        MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "MyPad 桌面程式仍在執行，尚未開始清理資料。$\r$\n$\r$\n請先關閉所有 MyPad 桌面管理視窗，再按「重試」。只關閉瀏覽器分頁不會結束 MyPad。$\r$\n$\r$\n若找不到視窗，請按 Ctrl+Shift+Esc 開啟工作管理員，確認 PCPS MyPad 已結束；也可取消安裝，重新啟動 Windows 後再安裝。全機安裝需結束其他 Windows 使用者的 MyPad。" IDRETRY mypad_cleanup_retry
      ${EndIf}
      SetErrorLevel 43
    ${Else}
      ${IfNot} ${Silent}
        MessageBox MB_ICONSTOP|MB_OK "MyPad 資料清理未完成，作業已停止（代碼 42）。$\r$\n$\r$\n請確認資料目錄的存取權、檔案占用及路徑是否正常，再重新執行安裝／移除。$\r$\n需要保留課程，請先做好外部 ZIP 備份。"
      ${EndIf}
      SetErrorLevel 42
    ${EndIf}
    Abort
  ${EndIf}
!macroend

!macro customInstall
  ${If} $MyPadReset == 1
    !insertmacro MyPadCleanData
  ${EndIf}
  FileOpen $0 "$INSTDIR\mypad-install-scope.txt" w
  ${If} $installMode == "all"
    FileWrite $0 "all"
  ${Else}
    FileWrite $0 "current"
  ${EndIf}
  FileClose $0
!macroend

!macro customUnInstall
  ; 更新過程只移除程式，保留資料；一般解除安裝仍明確清除資料。
  ${IfNot} ${isUpdated}
    !insertmacro MyPadCleanData
  ${EndIf}
  Delete "$INSTDIR\mypad-install-scope.txt"
!macroend
