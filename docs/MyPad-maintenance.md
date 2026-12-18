# MyPad 四版程式維護導讀

[搜尋板橋國小版註解](https://coollinyoung.github.io/pcps-mypad-standalone/MyPad-source-index.html?edition=P) · [搜尋四版註解](https://coollinyoung.github.io/pcps-mypad-standalone/MyPad-source-index.html) · [下載索引 HTML](https://raw.githubusercontent.com/coollinyoung/pcps-mypad-standalone/main/docs/MyPad-source-index.html) · [自動測試紀錄](maintenance/annotations-20261217.json)

在搜尋欄輸入「便利貼」、「登入」或函式名稱，也可以用空格組合關鍵字。點選行號會開啟 GitHub 上本次提交的對應程式段落。若日後行號移動，可從函式名稱追到最新版。使用索引頁上方的「下載離線索引」保存 HTML，離線時仍能搜尋、切換版本及翻頁。

## 各版程式入口

| 版本 | 註解異動檔案 | 新增註解位置 | 建議先讀 |
|---|---:|---:|---|
| [免啟用碼版 v1.0.10](https://coollinyoung.github.io/cloudlogin-mypad/MyPad-source-index.html?edition=F) | 42 | 102 | [主機啟動](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/desktop/service.mjs) · [首次登入與角色](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/pilot/roles.mjs) · [登入站](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/src/worker.mjs) · [看板補丁](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/tools/patch-board.mjs) |
| [雲端版 v0.2.100](https://coollinyoung.github.io/mypad/MyPad-source-index.html?edition=C) | 152 | 283 | [前端](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/client.js) · [Apps Script](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/server.gs) · [部署更新](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/cloud-installer/lib/engine.mjs) |
| [本機版 v1.0.48](https://coollinyoung.github.io/mypad-standalone/MyPad-source-index.html?edition=N) | 157 | 307 | [桌面程式](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/desktop/main.cjs) · [本機服務](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/server/server.mjs) · [看板操作](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/server/boards.mjs) |
| [板橋國小版 v1.0.30](https://coollinyoung.github.io/pcps-mypad-standalone/MyPad-source-index.html?edition=P) | 157 | 307 | [桌面程式](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/desktop/main.cjs) · [本機服務](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/server/server.mjs) · [看板操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/server/boards.mjs) |

共 508 個檔案有註解異動。索引收錄其中 501 個檔案的 999 處新增註解，另 7 個檔案只修正舊檔頭。各版本共用的程式碼按實際檔案分別計數。雲端工具版號為 0.1.32。

## 從畫面追到資料

### 1. 學生為什麼能在這個欄位發文？

先在 `groups.js` 的 `students` 與 `autoGroup` 核對身分及分組，再到 `core.js` 查 `assertCanPostInSection`。比對發文按鈕、送出貼文與跨欄移動三個入口，確認都使用目的欄位的權限。測試學生的分頁副本由 `student-lab.js` 維護，分組和移除操作要分開驗證。

[雲端分組](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/groups.js) · [雲端投稿權限](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/core.js) · [本機練習名單](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/web/student-lab.js) · [板橋版投稿權限](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/web/core.js)

### 2. 為什麼共貼有時會少一張？

沿著 `sticky-client.js` 的 `save`、`core.js` 的 `stickyRestriction` 和 `sticky-board.js` 的 `mutateStickyNote` 閱讀。兩位同學新增不同張便利貼時，應各自保留操作識別碼。若是同一張的編輯衝突，則核對單張版本及作者。雲端寫入再查 `saveStickyNote` 取得鎖後讀到哪份看板，本機與板橋版則追到 `BoardService.call` 的資料庫交易。

[共貼介面](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/sticky-client.js) · [便利貼寫入](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/src/sticky-board.js) · [本機資料庫](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/server/database.mjs) · [板橋版資料庫](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/server/database.mjs)

### 3. 登入取消後視窗還在等待

免啟用碼版檢查登入分頁、回傳來源與本次流程編號。雲端工具從 `run`、`stop` 和 `allowClose` 查看取消後如何釋放操作狀態。本機版及板橋版分開檢查新北帳號登入與 Google Drive 授權，避免把備份帳號當成課程身分。

[免碼登入分頁](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/pilot/client.js) · [登入站與主機交接](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/src/schools.mjs) · [雲端工具取消及關閉](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/cloud-installer/desktop/operations.cjs) · [本機登入](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/server/auth.mjs) · [板橋版 Drive 授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/server/teacher-drive.mjs)

### 4. 更新後如何找到原課程？

免啟用碼版先核對原主機識別與教室資料目錄。本機版及板橋版查 `backup-archive.mjs` 的暫存驗證和桌面主程式的 `restoreBackup`。雲端工具分開檢查看板內容上傳、建立版本與切換部署，原網址應指向原部署。

[主機識別](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/desktop/registration.mjs) · [雲端部署](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/cloud-installer/lib/engine.mjs) · [本機備份還原](https://github.com/coollinyoung/mypad-standalone/blob/35c25d21e2bb0d70eb9008b608d1b627d7df2a40/src/server/backup-archive.mjs) · [板橋版備份還原](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7f2a398e58dd0fd415e39f2d42a41b9cda07720a/src/server/backup-archive.mjs)

## 修改來源與驗證

- 免啟用碼版從固定的上游提交建置看板。先查看 [準備順序](https://github.com/coollinyoung/cloudlogin-mypad/blob/cc9a78081888e5d7be4e306eb6da810426305e51/tools/prepare-board.mjs)、各項補丁及 `pilot/` 來源。直接改 `.local/board` 會在下一次建置時被覆蓋。
- 雲端共用規則位於 `src/`，本機版及板橋版前端位於 `src/web/`。每個專案各自保留版本、登入設定及更新來源。修改共享規則時，需逐版核對授權、重送、多人同時寫入與失敗復原。
- 調整介面時，同時檢查桌面、平板與窄螢幕的按鈕及文字。程式改版後，請依新提交重核索引與函式位置，歷史連結保留原來的比對基準。

### 2026 年 12 月 17 日自動測試

四版均執行 `npm run build`。免啟用碼版先執行 `npm run prepare:board -- --reuse`。雲端另執行 `npm run verify:annotations` 及 `npm --prefix cloud-installer run prepare:bundle`。

| 測試組別 | 指令 | 通過 |
|---|---|---:|
| 登入服務 | `npm test` | 16 / 16 |
| 免啟用碼看板 | `npm run test:board` | 33 / 33 |
| 免啟用碼 Windows | `npm run test:windows` | 43 / 43 |
| 雲端看板 | `npm test` | 819 / 819 |
| 雲端 Windows 工具 | `npm --prefix cloud-installer test` | 106 / 106 |
| 本機版 | `npm test` | 278 / 278 |
| 板橋國小版 | `npm test` | 282 / 282 |
| 合計 | | **1,577 / 1,577** |

免啟用碼版桌面測試首輪並行執行時，school.test.mjs 未結束。停止該測試程序後，將全部 43 項依序重跑，再以原指令重跑，兩次均通過。總數只計入最後一輪。

504 個 JavaScript 與 Apps Script 檔案的語法樹一致，1 個 SQL 和 3 個 PowerShell 檔案排除整行註解後內容一致。雲端原有 138 個模組基準檢查通過。索引另外使用 Chrome、WebKit 在 320、768、1240 像素寬度檢查搜尋、分頁、版本篩選及操作按鈕。

### 文件修訂 3 的維護資料

[前次公開核對](maintenance/handoff-20261217.json) · [本次文件同步驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.30-docs-r3-publication.json)

本修訂將提示詞、手冊、索引與導讀收入完整離線包。完整解壓縮後開啟同一目錄的 MyPad-source-index.html 即可離線查詢。查閱程式行號時需要連線到 GitHub。雲端工具的 [Markdown](https://github.com/coollinyoung/mypad/blob/main/cloud-installer/README.md) 與 [HTML](https://github.com/coollinyoung/mypad/blob/main/cloud-installer/GUIDE.html) 說明已同步。請使用各 ZIP 隨附的獨立 SHA-256。

### 歷史核對｜文件修訂 2 的雲端工具說明與離線包

[Markdown 說明](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/cloud-installer/README.md) 與 [HTML 說明](https://github.com/coollinyoung/mypad/blob/f0c7a6e3333b9f2e189b47db28548af1a03539e4/cloud-installer/GUIDE.html) 已與 `workshop/documentation-release.json` 的文件修訂 2 對齊。從 [雲端看板 Release](https://github.com/coollinyoung/mypad/releases/tag/v0.2.100) 和 [Windows 工具 Release](https://github.com/coollinyoung/mypad/releases/tag/cloud-installer-v0.1.32) 下載的部署包與各自校驗檔一致。兩份 ZIP 的 SHA-256 均為 `487bfc73949f4dd911f1f23eecb192bb1f27c7596f6f1d7cda4d9abf5f21aa0f`。

當時僅更新 GitHub 原始碼、工具說明與維護文件。既有 Windows 安裝檔與離線部署包未重新封裝，已安裝的說明不會自行變更。保留原網址、既有帳號、課程、附件及各版獨立資料目錄。海山版等待校方補齊權限，學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。
