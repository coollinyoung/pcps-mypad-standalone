# MyPad Windows 新北專用版｜架構與中文導讀

適用板橋國小版 v1.0.0。新北教育帳號是唯一登入方式；Google Drive 僅作教師選用服務，不恢復舊 Google/Firebase 登入。

## 課程簡報

新增 `presentations.mjs`、`presentation-drive.mjs` 及前端 `presentation-client.js`／`presentation-render.js`。擁有者選取教材後，伺服器投影白名單內容、複製附件；瀏覽器產生 PPTX 與 PDF，再以 2 MB 分塊保存。原課程不改寫。既有 `records` 表記錄分享，`presentations/<random-id>/` 保存輸出；不變更 SQLite 結構，不把分享紀錄放進備份。

`/handouts/` 只接受 256-bit 隨機能力碼，重新核對有效期、看板狀態與擁有者；檔案僅能讀取登記的輸出或附件。七天有效，可停止，過期快照清理不觸及原附件。學生與協同教師不能建立分享。原班級 QR 碼仍為選單首項。

教師明確選用 Drive 課後分享時，才上傳獨立教材 ZIP；先校驗大小／雜湊，再開放單一 ZIP 的 anyone/reader 權限，不分享完整備份。Drive 分享不自動到期；不確定的權限請求仍保留可撤權狀態。上游曾驗收此路徑；學校版新用戶端仍須重新驗收，不能引用上游結果。重新授權使用 Google 官方 permissionId 與用戶端識別核對同一帳號；不以 Email 放行。詳見 [COURSE-PRESENTATIONS.md](COURSE-PRESENTATIONS.md)。

提供 `src/server/teacher-drive.mjs`、`drive-client.mjs` 與 `src/web/teacher-drive-client.js`，不恢復 Google 登入。前者驗證教師及本機授權來源，透過桌面 PKCE callback 連接 Drive；教材下載後存入原 assets，ZIP 壓縮在既有 worker 執行，上傳後核對 SHA-256。`auth.mjs` 只增加顯示資料，不重寫權限身分。學校用戶端已完成教師真人驗收，細節見 [Drive 文件](TEACHER-GOOGLE-DRIVE.md)。

## 多教師與課程轉移

`boards.mjs` 依伺服器保存的 `ntpcVerified` 判斷建立資格，新建／複製／匯入歸實際建立者；每個看板仍獨立判斷主體 ID 的擁有／協同／參與權限。官方 Email 只補足名單顯示，不用來授予管理權。

`teacher-course.mjs` 管理擁有者匯出快照、附件分塊讀取、隱藏暫存匯入、續傳／完成／取消；`teacher-course.js` 定義白名單格式與穩定身分引用，`teacher-course-client.js` 負責瀏覽器選檔與操作。完整課程 ZIP 不含全站設定、登入權杖或 TLS 私鑰，不接收新的全站帳號綁定。目的端產生獨立附件 ID 與新班級代碼；SQLite 結構未改。詳見[操作、限制與原始碼入口](TEACHER-COURSE-TRANSFER.md)。

## 資料流

```text
Electron 本機管理程式 → 每環境獨立 CA／裝置信任 → Node HTTPS（預設 TCP 43120）
教師／學生瀏覽器 → 同源 RPC → 身分及課程權限 → SQLite + files/*.bin
新北官方 HTTPS 驗證 → /auth/ntpc/callback → 官方驗簽 → 單次 handoff → 本機 session
```

課程與附件預設留在本機，不送往 Firebase 或 GitHub；教師主動按 Drive 完整備份，或確認課程簡報分享時，才上傳對應 ZIP 至自己的帳號。SQLite 使用 WAL + FULL，同步交易提交後才回覆保存；操作 ID 與摘要防止重試重複寫入。

## 主要檔案

| 檔案                                                              | 責任                                                                                          |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| src/desktop/main.cjs、preload.cjs                                 | 啟動、網路選擇、備份與原生身分轉換；IPC 核對呼叫視窗，sandbox 與 context isolation 保持開啟。 |
| src/desktop/panel.*、help.html                                    | 教學空間、舊帳號轉換、資料備份及離線說明。教師不填 JSON、密鑰或 Cloud 設定。                  |
| src/server/ntpc-openid.mjs                                        | OpenID 2.0 官方 endpoint、discovery、簽章、signed 欄位、return_to、nonce 與網路超時限制。     |
| src/server/auth.mjs                                               | 單次 state、瀏覽器 verifier、handoff、12 小時 session、首次教師認領。                         |
| src/server/ntpc-migration.mjs                                     | 原生核准的舊身分轉換；驗證後仍無舊權限，須管理員確認，確認前備份。                            |
| src/server/identity-links.mjs                                     | 新北身分映射至穩定主體 ID；保留舊 Google sub 只是保留作者識別碼，不啟用 Google 登入。         |
| src/server/server.mjs                                             | HTTP／選配 TLS、實際網卡 Host、同源、RPC 白名單與 session 驗證。                              |
| src/server/database.mjs                                           | SQLite、檔案分塊及雜湊、重試、快照。                                                          |
| src/server/boards.mjs                                             | 每項操作重新驗證教師／學生、看板資格、活動時間與資產授權。                                    |
| src/server/backup*.mjs、src/desktop/backup-worker.mjs             | 一致快照、ZIP64、受限解壓、SHA-256、還原暫存與舊目錄保留。                                    |
| src/web/login-client.js、login-navigation.js                      | 單一新北登入，直接前往官方頁；回跳恢復原看板。                                                |
| src/web/core.js、co-teachers.js、board-copy.js、course-package.js | 以主體 ID 支援新北教師與協同教師，保留舊 Email 授權相容資料。                                 |
| test/、tools/*smoke.mjs                                           | 隔離自動測試及打包測試；真人結果另見 NTPC-ONLY-VALIDATION.md。                                |

## 身分與資料邊界

教師 Drive：`teacher-drive.mjs` 只用 drive.file、桌面 PKCE 及 loopback；Google 連線不取代新北登入。首頁首次授權提示，後續加密 refresh token 沿用。完整 ZIP 上傳前搜尋 ownedByMe、canAddChildren 與 appProperties 標記的 MyPad 資料夾；必要時在 root 建立，metadata parents 指定目的地，最終重讀 parents／大小／SHA-256 核對。每次查雲端，不依本機快取冒認別人的同名資料夾。發布者統一設定學校用戶端，教師不進 Cloud；學校專案已完成真人授權、教材匯入與 ZIP 備份還原。

新北 Email 只作顯示，不以同名或 Email 自動合併舊身分。教師職稱必須是官方簽署欄位，只用於首次認領與可指定協同教師資格；不自動授予所有課程權限。

首次認領由原生 IPC 產生短期單次能力連結。舊帳號轉換由本機管理員選定目標，本人新北驗證後，管理員核對並完成原生確認；網路 RPC 不提供核准端點。已有另一個課程身分者拒絕直接合併。這是資料管理員核准機制，不代表重新驗證舊 Google 帳號。

身份映射存於 settings；請勿變更原 ownerSub、作者或組別主體 ID。工作階段與短期請求存於 records。切換專用版使舊 session 失效，但原課程不變。

## 保存、還原與網路限制

附件完成後 fsync 並驗證，SQLite 另記 SHA-256。複製看板使用新 ID 與獨立附件。匯入先保持 preparing，全部附件完成才發布。

完整備份使用 VACUUM INTO，移除 session、舊密鑰與端點設定後 secure_delete + VACUUM。匯入拒絕路徑穿越、連結、重複檔案、非預期 schema；全部核對後才可確認。取消不覆寫，確認時原資料目錄另存，失敗可復原。不在程式運作中只複製 SQLite 主檔而忽略 WAL／附件。

Windows 課堂網站預設 HTTPS；每個 userData/tls 有獨立 CA，私鑰由 safeStorage 加密，TLS 資料不進課程 ZIP。網站憑證隨 IP 變更及到期前續發，保留同根；損毀或根到期明確停止，不降級 HTTP。教師本人確認後加入 CurrentUser Root，學生另行信任公開 `.cer`；可沿用校方提供的外部 TLS 憑證。詳細生命週期與清理邊界見 [HTTPS.md](HTTPS.md)。

新北登入使用服務端 HttpOnly Cookie 及每次請求獨立名稱綁定，HTTPS 下加 Secure。JS 不保存／計算新登入的持有證明；舊 verifier API 保留嚴格驗證且不能兌換新交接。`src/server/login-browser.mjs` 處理 Cookie，`login-diagnostics.mjs` 僅保存無秘密的有限診斷。`tls-manager.cjs` 管理憑證，`tls-trust.cjs` 處理原生同意與精確指紋信任。

派送只包含程式，不含教師資料庫／身分／session 或 TLS 私鑰。不同 Windows 使用者的資料目錄各自獨立。開發 CLI 可使用 HTTP，不能將該模式寫成 Windows 正式入口。

[安裝指南](INSTALL.md) · [資訊組派送](SCHOOL-DEPLOYMENT.md) · [本次驗證](NTPC-ONLY-VALIDATION.md)
