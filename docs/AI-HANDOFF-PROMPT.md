# 板橋國小 MyPad AI 接手提示詞

更新：2026-12-11，v1.0.2。可完整複製下列區塊。

```markdown
請接手板橋國小 MyPad，先核對 GitHub main、Release、package.json 與 git status，保留既有未提交異動。

只修改 pcps-mypad-standalone；本次依使用者指示與原本機版 v1.0.20同步發布相同修正，但各版的資料、Google 設定、安裝識別、更新來源與簽章金鑰保持獨立。雲端版 mypad／github-workshop-publish 不要改動，ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置登入依要求略過，不可把模擬登入、教師驗收或手機 Drive 下載當作學生真人驗收。

一、版本與下載

- 本次正式版本：v1.0.2（2026-12-11），學生登入首頁修正。
- GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
- Release：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.2
- Windows 安裝程式：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Setup-1.0.2-x64.exe
- 完整離線包：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.zip
- 雙配色簡報：https://coollinyoung.github.io/pcps-mypad-standalone/installation/
- 本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
- 舊版 v1.0.1 的安裝包與文件修訂保留歷史快照，不覆寫。是否已正式公開，以 Release 的 draft=false 及本次發布後下載核對為準。

二、必讀文件

- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.2-validation.json
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.2.md

三、這次修正與驗證

學生完成新北登入後先進入「我的看板」，從一般課程網址或班級 QR 開始登入也相同。首頁可輸入班級代碼加入課程，或選擇已加入的課程。返回首頁會切換到 /?view=home，重新整理不會回到舊課程。已登入的課程瀏覽、教師指定課程、文字雲與嵌入活動保留原目的地。

本次完整 npm test 共 169 項通過、0 失敗，包含 15 項獨立 Chromium 測試；新北官方回應使用明確測試替身。 封裝、簡報與離線驗證見 docs/releases/v1.0.2-validation.json。公開資產由發布工具完整下載比對 SHA-256 後才公開；發布紀錄與限制以該檔及 docs/VALIDATION.md 為準。不可將歷史真人 Drive／ZIP 驗收描述成本次重新驗收。

新增回歸涵蓋新學生從課程網址登入、零課程加入、兩門課程清單、投稿與重整、登出後重新登入、私人課程不外洩及教師原入口。先完成一次性交接與 Cookie 驗證、保存 session 後才轉首頁，不能先改 boardId 或放寬驗證。首頁與課程內重新整理的目的地不同，兩者皆須保留。



Windows 封裝的 129 個來源檔逐一核對一致；兩次隔離啟動確認學生首頁、課程、貼文、附件、有效 session 與 HTTPS 根憑證保留，Windows safeStorage 加密回讀正常。兩色各 39 頁已在 1440 與 390 像素寬度及離線模式檢查，全部頁面無溢位或缺圖，導覽、放大、QR、重整與切換配色通過。本次沒有重新執行 NSIS 安裝／移除或真人授權。

四、資料、登入與更新

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設及解除安裝才清除該產品內部資料，外部 ZIP／Drive 備份不刪除。不可恢復歷史版本「每次安裝清除資料」規則。

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。校方 Google 專案 pcps-mypad（637761943043），由 mypad@pcps.ntpc.edu.tw 維護。不要回退作者的舊 Google 專案。保持原新北登入資格，不增加校籍或 Email 白名單。製作者宣告「MyPad由板橋國小 楊凱文製作」與 mailto:coollinyoung@gmail.com 保留。

新北為 MyPad 登入方式；Google 只用於教師自選教材、備份與課後分享。新北登入或先登入親師生平台不代表取得 Drive 權限。保留穩定 sub、各看板權限、一次性 state、HttpOnly Cookie、PKCE 舊流程相容性及 Windows safeStorage；不要以姓名／Email 或前端角色授權。

resources/drive-desktop.json 與 resources/update-signing-private.pem 不進 Git 或離線包；不得更換更新公鑰或遺失私鑰。不得提交教師資料庫、附件、session、HTTPS 私鑰與 OAuth 權杖。公開安裝包只帶既有桌面應用程式設定，不帶使用者資料。

五、驗收限制

學生真人跨裝置測試維持略過。第二台實體 Windows、全校派送、手機 HTTPS 信任及 250 人實際負載未在本次驗收。只有隔離環境可寫入測試資料；原教師資料及正式憑證不動。不自行恢復 ilovecoollin 測試。

六、簡報與文件

雙配色 HTML 共用 docs/installation/content.js，維持 39 頁。學生首頁操作已放入原「我的看板」頁。所有公開文件、完整離線包及派送包中的 AI 文字應一致；發布後檢查下載、版本、SHA-256 與更新簽章。後續內容變更另開新版或文件修訂，不覆寫舊公開資產。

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

先測試及 build，再由 electron-builder 產生 Windows x64 NSIS；執行 tools/verify-package.mjs、tools/sign-update.mjs、tools/package-it.mjs、tools/package-guide.mjs、tools/verify-release-content.mjs。tools/publish.mjs 使用既有 Git credential helper，先草稿上傳及下載比對，最後公開。不要輸出憑證；發布前核對 main 與待發布提交一致。安裝說明、README、教學首頁、簡報下載與最終交付清單必須指向同版。
```
