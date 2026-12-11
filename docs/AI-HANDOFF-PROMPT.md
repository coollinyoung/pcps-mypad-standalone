# 板橋國小 MyPad AI 接手提示詞

更新：2026-12-11，v1.0.5 正式版。完整複製下列區塊。

```markdown
請接手 板橋國小 MyPad，先核對 GitHub main、Release、package.json 與 git status，保留未提交異動。

本次維護目標為 pcps-mypad-standalone v1.0.5。兩個 Windows 版本已同步修正下載後未啟動安裝，並新增下載資料夾入口與快取重驗，但後續不可混用資料、Google 設定、安裝識別、埠與更新金鑰。雲端版 mypad／github-workshop-publish 不要改動；ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置測試仍略過。

一、版本與下載

- GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
- Release：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.5
- Windows 安裝程式：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Setup-1.0.5-x64.exe
- 完整離線包：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.zip
- SHA-256：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/SHA256SUMS.txt
- 雙配色簡報：https://coollinyoung.github.io/pcps-mypad-standalone/installation/
- 本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
- 歷史 v1.0.2「文件修訂 1」及 v1.0.3保留歷史快照，不覆寫；本版安裝包與完整離線包同步新版文件。

二、必讀文件

- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.5-validation.json
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.5.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md

三、本次功能、修正與驗收

舊版直接從 Node 啟動 PowerShell，再呼叫 unref，仍可能在桌面父程序退出時一起被終止；安裝檔已下載完成卻沒有開始安裝。現在以 Windows Start-Process 啟動獨立更新程序，確認 PID 回報後才退出桌面，接續校驗、備份、NSIS 安裝及自動重新開啟。

本次請先完全關閉 MyPad，從同產品 v1.0.5 Release 下載 EXE 覆蓋安裝一次，不先解除安裝、不勾選重設。舊版正在執行的啟動錯誤無法只靠下載新檔修正；本次覆蓋後，後續更新才使用新的接續流程。

新增「開啟下載資料夾」，預設 %APPDATA%/PCPS MyPad/updates；每份安裝檔在 download-隨機字串/MyPad-Setup.exe，不在 Windows「下載」。重啟後按「檢查更新」，會以目前正式清單重驗快取的原簽章、版本、網址、大小及 SHA-256；符合才沿用，不接受半成品或遭修改的檔案。update-install-log.json 記錄安裝階段，update-result.json 記錄結果，不含課程與權杖。保留 60 秒停傳逾時、30 分鐘下載上限及手動確認；重新下載不是斷點續傳。

完整自動測試 181 項通過、0 失敗；正式封裝 132 個來源檔一致。tools/verify-update-handoff.mjs 由修正版 v1.0.5 升級至僅供隔離驗收的合成 v1.0.6（未發布）：從桌面按鈕下載到 100%、取消仍能授課，再確認更新；舊 Electron 真正退出後，由它啟動的更新程序自行完成 NSIS（exit 0）與自動重新開啟。沒有單獨補跑 runner、沒有編輯安裝範圍檔。更新前備份逐檔校驗通過，2 看板、1 附件、有效 session、加密設定及 HTTPS CA 保留，重整請求成功。正式封裝另通過兩次啟動，雙配色各 39 頁桌機／手機尺寸及離線操作通過。

更正 v1.0.4 的驗收解讀：當時在舊程式結束後另外執行 runner，只證明安裝器及資料保存，沒有證明原桌面能把更新工作完整交接。先前將此現象歸因於 Playwright 清理子程序並不充分；本次以獨立 Node 父程序也重現舊啟動方式失敗，已確認為實際啟動生命週期問題。歷史公開資產與標籤不覆寫。

以上使用獨立產品識別、虛構師生、本機傳輸及測試簽章，不等於真人登入或公開 GitHub 下載驗收，也不代表尚未修正的舊版可以自行完成這次升級。完整安裝接續在隔離的個人安裝範圍驗收；所有使用者安裝的 UAC 提升流程未重做完整端到端驗收。學生真人跨裝置測試仍略過。原教師資料、Google 設定及雲端版均未改動。

四、真人驗收來源及限制

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次更新沒有重做這些真人驗收。
來源：https://github.com/coollinyoung/pcps-mypad-standalone/blob/efee7a6f50df32d9c4824c81adacf8b360f342d6/docs/releases/v1.0.2-first-setup.md

該次 PCPS 正式資料為 1 看板、0 附件，另一份隔離資料為 9 看板、13 附件；不可移植為本版資料或當作附件保存驗收。只有 service-start 與 ownerReady=false 表示尚未完成教師建立，不足以證明失敗。

學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。教師驗收、合成學生與手機 Drive 下載不能替代學生真人測試。只在獨立測試環境寫入，正式教師資料與憑證不動。

五、資料與產品界線

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。新北為登入方式，Google 僅供教師教材、備份與課後分享；親師生平台登入不等於 Drive 授權。禁止用姓名／Email 合併身分或授權；保留官方簽章、state、nonce、return_to、Cookie、穩定 sub 及各看板權限。

resources/drive-desktop.json、resources/update-signing-private.pem、教師資料庫、附件、session、TLS 私鑰與 OAuth 權杖不得進 Git 或離線包。不得更換既有更新公鑰或遺失私鑰；各產品只接受自身固定倉庫及簽章。公開安裝包只帶既有桌面應用程式設定，不帶使用者資料。

學校 Drive 專案為 pcps-mypad，由 mypad@pcps.ntpc.edu.tw 管理；不能回退作者原用戶端。維持原新北登入資格，不另加校籍白名單。保留「MyPad由板橋國小 楊凱文製作」與可點擊的 Email:coollinyoung@gmail.com。

六、簡報與交付

兩色共用 docs/installation/content.js，維持 39 頁；更新頁說明下載、校驗、完成、開啟下載資料夾與第一次覆蓋安裝。README、安裝教學首頁、Release、安裝包、派送包、完整指南與 AI 文件均應指向 v1.0.5，舊公開資產不覆寫。

先前簡報刪除內容不可再加回：
1. 舊 v1.0.11 驗收前言與 INSTALLATION GUIDE / v1.0.11。
2. 不用 Firebase／OAuth JSON／自有網域／GitHub 帳號的段落。
3. GitHub 用途、登入不經作者網站及 HTTP 注意事項段落。
4. 未簽章與 Windows 防護提醒段落。
5. 舊 Google 身分重新驗證、管理員核實與停用 Google／Firebase 的說明。
6. Classroom 不提供及新北不自動取得全班名單段落。
7. 「已完成與待驗收，分開記錄」整張投影片。
8. 有效授權保留與老師不用 Cloud／JSON 的段落。
9. 正式用戶端、約 17 MB ZIP 及還原數量驗收段落。
10. 簡報末頁四個技術文件連結。
11. 「下載派送包」按鈕與派送 ZIP 下載步驟。
末頁只提供安裝程式、完整離線指南與教學 QR。技術文件仍須如實記錄限制。
七、發布方法

用 tools/verify-update-handoff.mjs prepare／run 驗收完整安裝交接，合成的下一版只在隔離環境使用，不發布。不得把單獨 runner 測試當作桌面一鍵更新成功。先 build 與必要測試，再以 electron-builder 產生 Windows x64 NSIS。使用 tools/verify-package.mjs、tools/sign-update.mjs、tools/package-it.mjs、tools/package-guide.mjs、tools/verify-release-content.mjs 與離線／封裝檢查。保留安裝前備份與下課後手動確認，不能自動強制重啟。

tools/publish.mjs 使用既有 Git credential helper，先草稿上傳、完整下載核對，再公開；不要輸出憑證。發布前核對 main 與提交一致，發布後用固定產品公鑰驗證公開更新清單、下載 EXE 與 SHA-256。純文件修訂使用新的檔名與獨立校驗碼，不覆寫已公開的程式或 ZIP。
```
