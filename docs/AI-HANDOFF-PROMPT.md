# 板橋國小 MyPad AI 接手提示詞

更新：2026-12-11，v1.0.4 正式版。完整複製下列區塊。

```markdown
請接手 板橋國小 MyPad，先核對 GitHub main、Release、package.json 與 git status，保留未提交異動。

本次維護目標為 pcps-mypad-standalone v1.0.4。兩個 Windows 版本已同步新增看板更新入口與安裝接續修正，但後續不可混用資料、Google 設定、安裝識別、埠與更新金鑰。雲端版 mypad／github-workshop-publish 不要改動；ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置測試仍略過。

一、版本與下載

- GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
- Release：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.4
- Windows 安裝程式：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.4/MyPad-PCPS-Setup-1.0.4-x64.exe
- 完整離線包：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.4/MyPad-PCPS-Guide-1.0.4.zip
- SHA-256：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.4/SHA256SUMS.txt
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
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.4-validation.json
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.4.md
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

新增「我的看板」與課程主功能表的「軟體更新」。管理教師可在授課電腦開啟桌面更新頁並檢查新版，下載時繼續上課，下課後再確認安裝。修正個人安裝範圍的格式不一致，並等待 Windows 更新程序確認啟動後才關閉授課服務。

舊版若顯示「無法確認安裝範圍」，請下載新版 EXE，完全關閉 MyPad 後覆蓋安裝一次，不先解除安裝、不勾選重設。這是舊版更新程式本身的限制，僅發布新版檔案無法修好正在執行的舊程式。

更新格式接受 CurrentUser/current 與 AllUsers/all；安裝器固定寫入 current 或 all。保留簽章、固定來源、大小、SHA-256、60 秒停傳逾時及 30 分鐘下載上限。重試重新下載，不是續傳。

本版測試數量與實際 NSIS 升級及封裝驗收結果見 docs/releases/v1.0.4-validation.json。隔離跨版本測試先重現舊版 CurrentUser 格式錯誤，再僅正規化該測試安裝的範圍檔，讓舊版完成真實 NSIS 更新；不得宣稱未修復的舊版個人安裝可直接一鍵更新。資料與簽章均使用隔離環境，不當作真人登入。

完整自動測試 179 項通過，正式封裝 132 個來源檔一致。隔離真實 NSIS 升級 exit 0，2 看板、1 附件、有效 session、加密設定與 HTTPS CA 保留，首頁及課程更新入口通過。正式封裝兩次啟動及雙配色各 39 頁檢查通過。Playwright 會清理舊 Electron 子程序，因此 runner 獨立執行並確認 PID 回報；此限制必須保留。公開資產由發布工具逐檔下載核對，發布後另檢查匿名安裝檔下載，勿把隔離傳輸寫成公開下載。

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

兩色共用 docs/installation/content.js，維持 39 頁；更新頁說明下載、校驗、完成及逾時重試。README、安裝教學首頁、Release、安裝包、派送包、完整指南與 AI 文件均應指向 v1.0.4，舊公開資產不覆寫。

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

先 build 與必要測試，再以 electron-builder 產生 Windows x64 NSIS。使用 tools/verify-package.mjs、tools/sign-update.mjs、tools/package-it.mjs、tools/package-guide.mjs、tools/verify-release-content.mjs 與離線／封裝檢查。保留安裝前備份與下課後手動確認，不能自動強制重啟。

tools/publish.mjs 使用既有 Git credential helper，先草稿上傳、完整下載核對，再公開；不要輸出憑證。發布前核對 main 與提交一致，發布後用固定產品公鑰驗證公開更新清單、下載 EXE 與 SHA-256。純文件修訂使用新的檔名與獨立校驗碼，不覆寫已公開的程式或 ZIP。
```
