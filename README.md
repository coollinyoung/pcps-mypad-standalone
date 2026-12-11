# 板橋國小 MyPad

## v1.0.2 正式版：學生登入後先選課

學生完成新北登入後先進入「我的看板」，從一般課程網址或班級 QR 開始登入也相同。首頁可輸入班級代碼加入課程，或選擇已加入的課程。返回首頁會切換到 /?view=home，重新整理不會回到舊課程。已登入的課程瀏覽、教師指定課程、文字雲與嵌入活動保留原目的地。

**[最終交付清單](docs/FINAL-DELIVERY-v1.0.2.md)**　[下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Setup-1.0.2-x64.exe)　[正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.2)

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。校方 Google 專案 pcps-mypad（637761943043），由 mypad@pcps.ntpc.edu.tw 維護。不要回退作者的舊 Google 專案。保持原新北登入資格，不增加校籍或 Email 白名單。製作者宣告「MyPad由板橋國小 楊凱文製作」與 mailto:coollinyoung@gmail.com 保留。

文件更新：**v1.0.2 文件修訂 1**（2026-12-11）。2026-12-11 已在本台 Windows 的正式安裝版 v1.0.2 完成首次教師建立、新北真人登入、目前 Windows 使用者的 HTTPS 憑證信任，以及瀏覽器重新整理保存。正式資料目錄有 1 個預設看板、0 份附件；先前隔離測試的 9 個看板、13 份附件仍在另一個資料目錄，未刪除、未自動匯入。學生真人跨裝置測試仍維持略過。 [首次設定驗收](docs/releases/v1.0.2-first-setup.md)。安裝程式與既有更新清單維持原 v1.0.2；新版完整離線包另附獨立 SHA-256。

## 安裝與操作

- [安裝說明](docs/INSTALL.md)
- [安裝教學與雙配色 HTML 簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [完整離線包（文件修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.docs.1.zip)
- [學生登入與加入課程](docs/STUDENT-HOME.md)
- [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)
- [HTTPS 信任與連線](docs/HTTPS.md)
- [線上更新與復原](docs/ONLINE-UPDATE.md)
- [多教師與課程 ZIP 轉移](docs/TEACHER-COURSE-TRANSFER.md)
- [Drive 教材及備份](docs/TEACHER-GOOGLE-DRIVE.md)
- [課程簡報與課後下載](docs/COURSE-PRESENTATIONS.md)

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設及解除安裝才清除該產品內部資料，外部 ZIP／Drive 備份不刪除。不可恢復歷史版本「每次安裝清除資料」規則。

新北帳號負責登入；Google Drive 為教師選用功能。教師電腦需保持開啟，學生裝置依 HTTPS 指南完成信任，再從同一可互連網路登入。

## 驗證與維護

[本版驗證紀錄](docs/releases/v1.0.2-validation.json) · [驗收與限制](docs/VALIDATION.md) · [AI 工作交接](docs/AI-HANDOFF.md) · [完整 AI 接手提示詞](docs/AI-HANDOFF-PROMPT.md) · [架構](docs/ARCHITECTURE.md)

學生真人跨裝置測試仍依要求略過；模擬登入不能替代官方真人登入。雲端版不要改動，ilovecoollin 測試維持停止。前版 Release 保留，不覆寫已公開資產。

開發：Node.js／Electron、JavaScript、HTML／CSS、SQLite。執行 npm install、npm run build；npm test 進行自動化測試。發布程序與私密設定保護見交接文件。

## 版權宣告

MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
