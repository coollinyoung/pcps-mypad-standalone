# 板橋國小 MyPad AI 接手提示詞

更新：2026-12-11，v1.0.2「文件修訂 1」。可完整複製下列區塊。

```markdown
請接手板橋國小 MyPad，先核對 GitHub main、Release、package.json 與 git status，保留既有未提交異動。

只修改 pcps-mypad-standalone；本次為 v1.0.2 文件修訂 1，僅同步首次設定驗收與完整離線包。原本機版 mypad-standalone 不改動，各版的資料、Google 設定、安裝識別、更新來源與簽章金鑰保持獨立。雲端版 mypad／github-workshop-publish 不要改動，ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置登入依要求略過，不可把模擬登入、教師驗收或手機 Drive 下載當作學生真人驗收。

一、版本與下載

- 程式正式版本：v1.0.2（2026-12-11），學生登入首頁修正；文件為修訂 1，補入正式安裝版首次教師設定、Windows HTTPS 信任及重整保存驗收。
- GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
- Release：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.2
- Windows 安裝程式：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Setup-1.0.2-x64.exe
- 完整離線包（文件修訂 1）：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.docs.1.zip
- 文件修訂 1 校驗碼：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.docs.1.sha256.txt
- 雙配色簡報：https://coollinyoung.github.io/pcps-mypad-standalone/installation/
- 本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
- v1.0.2 安裝程式、更新清單、資訊組派送包與原 ZIP，以及更舊版本都保留發布時快照。最新文件使用 main 與文件修訂 1 完整包；不因補記驗收而重打安裝程式或更換更新簽章。

二、必讀文件

- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.2-first-setup.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.2-first-setup-validation.json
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

三、本次首次設定真人驗收與原始發布測試

2026-12-11 已在本台 Windows 的正式安裝版 v1.0.2 完成首次教師建立、新北真人登入、目前 Windows 使用者的 HTTPS 憑證信任，以及瀏覽器重新整理保存。正式資料目錄有 1 個預設看板、0 份附件；先前隔離測試的 9 個看板、13 份附件仍在另一個資料目錄，未刪除、未自動匯入。學生真人跨裝置測試仍維持略過。

最後一次成功診斷包含 handoff-accepted、owner-created、session-created，ownerReady=true。管理頁顯示「目前 Windows 使用者已信任此 MyPad」；Windows 根憑證清單及 HTTPS 服務驗證已交叉核對。Chrome 在 /?view=home 顯示同一教師與「我的第一個共學牆」，實際重新整理後仍保留。初始只有 service-start 不是登入失敗；不同資料目錄的看板數不能直接當成更新遺失資料。

教師本人完成官方登入及 Windows 確認，本次沒有進行學生真人登入、手機信任、第二台 Windows、NSIS 重裝／移除、程式重啟、Google Drive、ZIP 或附件保存驗收。不要自行搬移隔離測試資料或重新要求信任已確認的憑證。公開摘要不含真人密碼、權杖、Cookie、憑證私鑰或完整診斷原文。

以下為 v1.0.2 原始發布驗證，本次文件修訂沒有重跑這些程式測試：

學生完成新北登入後先進入「我的看板」，從一般課程網址或班級 QR 開始登入也相同。首頁可輸入班級代碼加入課程，或選擇已加入的課程。返回首頁會切換到 /?view=home，重新整理不會回到舊課程。已登入的課程瀏覽、教師指定課程、文字雲與嵌入活動保留原目的地。

本次完整 npm test 共 169 項通過、0 失敗，包含 15 項獨立 Chromium 測試；新北官方回應使用明確測試替身。 封裝、簡報與離線驗證見 docs/releases/v1.0.2-validation.json。公開資產由發布工具完整下載比對 SHA-256 後才公開；發布紀錄與限制以該檔及 docs/VALIDATION.md 為準。不可將歷史真人 Drive／ZIP 驗收描述成本次重新驗收。

新增回歸涵蓋新學生從課程網址登入、零課程加入、兩門課程清單、投稿與重整、登出後重新登入、私人課程不外洩及教師原入口。先完成一次性交接與 Cookie 驗證、保存 session 後才轉首頁，不能先改 boardId 或放寬驗證。首頁與課程內重新整理的目的地不同，兩者皆須保留。



Windows 封裝的 129 個來源檔逐一核對一致；兩次隔離啟動確認學生首頁、課程、貼文、附件、有效 session 與 HTTPS 根憑證保留，Windows safeStorage 加密回讀正常。兩色各 39 頁已在 1440 與 390 像素寬度及離線模式檢查，全部頁面無溢位或缺圖，導覽、放大、QR、重整與切換配色通過。以上是 v1.0.2 原始發布階段的封裝與合成測試，不是本次文件修訂重跑；教師首次設定真人補驗另見本次驗收段落。NSIS 安裝／移除及 Google 真人授權均未在此次文件修訂重驗。

四、資料、登入與更新

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設及解除安裝才清除該產品內部資料，外部 ZIP／Drive 備份不刪除。不可恢復歷史版本「每次安裝清除資料」規則。

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。校方 Google 專案 pcps-mypad（637761943043），由 mypad@pcps.ntpc.edu.tw 維護。不要回退作者的舊 Google 專案。保持原新北登入資格，不增加校籍或 Email 白名單。製作者宣告「MyPad由板橋國小 楊凱文製作」與 mailto:coollinyoung@gmail.com 保留。

新北為 MyPad 登入方式；Google 只用於教師自選教材、備份與課後分享。新北登入或先登入親師生平台不代表取得 Drive 權限。保留穩定 sub、各看板權限、一次性 state、HttpOnly Cookie、PKCE 舊流程相容性及 Windows safeStorage；不要以姓名／Email 或前端角色授權。

resources/drive-desktop.json 與 resources/update-signing-private.pem 不進 Git 或離線包；不得更換更新公鑰或遺失私鑰。不得提交教師資料庫、附件、session、HTTPS 私鑰與 OAuth 權杖。公開安裝包只帶既有桌面應用程式設定，不帶使用者資料。

五、驗收限制

學生真人跨裝置測試維持略過。第二台實體 Windows、全校派送、手機 HTTPS 信任及 250 人實際負載未在本次驗收。只有隔離環境可寫入測試資料；原教師資料及正式憑證不動。不自行恢復 ilovecoollin 測試。

六、簡報與文件

雙配色 HTML 共用 docs/installation/content.js，維持 39 頁。學生首頁操作已放入原「我的看板」頁。目前 GitHub main 與文件修訂 1 完整離線包的 AI 文字應一致；原資訊組派送包和舊 ZIP 保留當時文件，使用時搭配最新完整指南；發布後檢查下載、版本、SHA-256 與更新簽章。後續內容變更另開新版或文件修訂，不覆寫舊公開資產。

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

本次文件修訂：使用 tools/package-guide.mjs 搭配 --docs-revision=1 產生新檔名完整包與獨立 .sha256.txt，檢查離線相依與 AI 原文，再新增至既有 v1.0.2 Release。不得覆寫原資產、安裝程式、更新清單或原 SHA256SUMS.txt；發布後完整下載核對雜湊及 GitHub／離線 AI 原文一致。後續修訂另編號。

下列流程僅適用後續程式版本發布：

先測試及 build，再由 electron-builder 產生 Windows x64 NSIS；執行 tools/verify-package.mjs、tools/sign-update.mjs、tools/package-it.mjs、tools/package-guide.mjs、tools/verify-release-content.mjs。tools/publish.mjs 使用既有 Git credential helper，先草稿上傳及下載比對，最後公開。不要輸出憑證；發布前核對 main 與待發布提交一致。安裝說明、README、教學首頁、簡報下載與最終交付清單必須指向同版。
```
