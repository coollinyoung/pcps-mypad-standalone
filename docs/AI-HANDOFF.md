# 板橋國小 MyPad 工作交接

請接手「板橋國小 MyPad」Windows 本機專用版。

GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
目標版本 v1.0.0，目前發布準備中；尚未正式發布。先核對 main、package.json、git status、Release 與 VALIDATION，不可把目標版本當成已發布。

只修改 pcps-mypad-standalone。原本機版 mypad-standalone、雲端版 mypad／github-workshop-publish、正式課程資料與原 Google 專案不要改動。ilovecoollin 雲端測試已停止，不得恢復。

必讀文件：
- [README](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md)
- [工作交接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md)
- [本提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md)
- [INSTALL](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [DRIVE-PUBLISHER](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md)
- [VALIDATION](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md)
- [ONLINE-UPDATE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md)
- [INSTALL-LIFECYCLE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md)
- [HTTPS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md)
- [SCHOOL-DEPLOYMENT](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md)
- [ARCHITECTURE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md)
- [PRIVACY](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md)
- [NTPC-LOGIN](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md)
- [LOGIN-DIAGNOSTICS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md)
- [TEACHER-GOOGLE-DRIVE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md)
- [TEACHER-COURSE-TRANSFER](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md)
- [COURSE-PRESENTATIONS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md)
- [FINAL-DELIVERY-v1.0.0](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.0.md)

一、校方分版
- 基於上游 v1.0.19 文件修訂 2，新的獨立版本軸從 1.0.0 開始。
- 使用者已選擇學校專用品牌與設定，維持原新北登入資格；不要擅自加上校籍或 Email 白名單限制。
- 學校維護帳號 mypad@pcps.ntpc.edu.tw。Google Drive 必須使用校方獨立專案，不得回退作者舊專案 magnetic-alloy-517217-k7。
- 已核對學校專案 pcps-mypad（637761943043）、組織 pcps.ntpc.edu.tw、學校帳號 IAM 擁有者、未連結帳單。Desktop JSON 已匯入、Drive／Picker API 已啟用、drive.file 已儲存，外部 OAuth 已顯示「實際運作中」；專用品牌網址儲存與真人授權仍待完成；Standard Tier 依未連結帳單及官方規則判斷，未取得獨立層級畫面。見 [GOOGLE-PROJECT-AUDIT](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/GOOGLE-PROJECT-AUDIT.md)。
- Desktop JSON 只放 resources/drive-desktop.json；公開 resources/school-google-project.json 僅記錄 projectId／clientId。不得提交 secret、權杖、教師資料或更新私鑰。
- 新北是 MyPad 登入方式；Google 只供教材、備份與課後分享。老師登入親師生平台不代表已授予 Drive 權限。
- 學校用戶端變更後本人重新授權；舊版 Drive 檔案須重新選取或下載 ZIP，舊分享從原版停止，不可僅以相同 Email 重用授權。

二、隔離與資料規則
- appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。
- 與原版不同資料目錄、埠、安裝識別、更新倉庫及 Ed25519 金鑰。不是原版原地升級；移轉用課程或整機 ZIP。
- 同學校版一般安裝、同版重裝與更新保留資料；更新前自動備份，失敗停止；上課中不強制退出或重啟。
- 只有明確重設與解除安裝清除學校版內部資料；不得清除原版目錄、外部 ZIP 或 Drive。
- HTTPS 私鑰與 Windows 授權不進可攜式 ZIP；學生裝置需要信任公開憑證，不能略過瀏覽器憑證驗證。
- 更新私鑰已獨立產生，resources/update-signing-private.pem 不進 Git 或安裝包；後續不得重新產生或遺失。更新清單僅接受本倉庫與 pcps-mypad-standalone 產品。

三、驗收與發布
- npm ci、npm run build、npm run test:unit 已通過：154 項測試，含學校設定防誤用、原版目錄保護及更新產品隔離。瀏覽器真人驗收與自動合成測試分開。
- 目前學校 Google 真人授權、教材匯入、Drive ZIP 備份還原與安裝包公開下載尚未完成。依 VALIDATION 更新實際結果，不抄上游通過結論。
- 學生真人跨裝置登入依先前指示略過；合成學生、教師登入及手機教材下載不替代。全校派送、第二台實體 Windows、手機 HTTPS 信任與 250 人負載未驗收。
- 真正學校 Google 設定完成後再 npm run dist、verify-package、sign-update、package-it、package-guide、verify-release-content，最後發布並驗證公開資產。
- 雙配色簡報共用 docs/installation/content.js，維持 39 頁與離線資源。發布文件與離線 AI 文件保持一致。

四、先前簡報刪除內容不可再加回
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
末頁僅有安裝程式、完整離線指南及教學 QR。技術手冊仍須如實記錄限制。

五、工作方法
保留中文註解、穩定身分 ID、教師／學生／協同權限、PKCE、一次性 state、HttpOnly Cookie 與 safeStorage。先查檔案及真正狀態再修改。只在獨立資料目錄測試；不把真人帳密、憑證或課程上傳 GitHub。使用者已授權完成本校版本與新倉庫發布，Google 官方登入及權限操作由本人完成。

## 來源與檔案位置

- src/desktop：Electron 管理、HTTPS、更新、安裝生命週期。
- src/server：Express、SQLite、權限、新北 OpenID、Drive、ZIP 與簡報。
- src/web：HTML/CSS/JavaScript 看板前端。
- resources：安裝器腳本、圖示與公開學校設定；私人 JSON 與簽章私鑰忽略。
- tools：建置、測試、打包與發布。
- docs：教學網站、39 頁雙配色簡報、交接與本版驗收。

上游來源：https://github.com/coollinyoung/mypad-standalone/tree/a333610a725055ec36e96a58488eefdfc1ce7d4b。獨立學生與教師歷史驗收不能當作新 Cloud 專案驗收。
