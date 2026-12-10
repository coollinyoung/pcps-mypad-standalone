# 板橋國小 MyPad（PCPS MyPad）

安裝在教師 Windows 11 電腦，以新北市教育帳號登入；多位教師獨立管理課程，學生透過校園網路瀏覽器參與。

目前版本 **v1.0.1 正式版**。本次加入製作者與聯絡資訊；v1.0.0 已完成學校 Google 授權、教材匯入、Drive ZIP 備份還原、重啟保存及本機安裝生命週期驗收；完整範圍與限制見 [VALIDATION](docs/VALIDATION.md)。

[下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.1/MyPad-PCPS-Setup-1.0.1-x64.exe) · [正式發布頁](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.1)

- [安裝說明](docs/INSTALL.md) · [雙配色 HTML 簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [版本與交付清單](docs/FINAL-DELIVERY-v1.0.1.md) · [驗收狀態](docs/VALIDATION.md)
- [AI 工作交接](docs/AI-HANDOFF.md) · [完整接手提示詞](docs/AI-HANDOFF-PROMPT.md)
- [學校 Google 專案設定](docs/DRIVE-PUBLISHER.md) · [帳單與管理權查核](docs/GOOGLE-PROJECT-AUDIT.md) · [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)

## 學校版範圍

| 項目 | 學校版設定 |
| --- | --- |
| 倉庫 | https://github.com/coollinyoung/pcps-mypad-standalone |
| 維護帳號 | mypad@pcps.ntpc.edu.tw |
| Windows 產品 | PCPS MyPad |
| 桌面捷徑 | 板橋國小 MyPad |
| 資料目錄 | %APPDATA%/PCPS MyPad/data |
| 預設教學入口 | https://教師電腦IP:43120/ |
| Google 功能 | 教師自選教材匯入、ZIP 備份、課後簡報 ZIP 分享 |
| MyPad 登入 | 新北市教育帳號；維持原有新北登入資格，沒有新增校籍限制 |

學校版與原 MyPad Standalone 使用不同產品 ID、資料目錄、連接埠、更新倉庫及簽章公鑰。不能用本安裝器覆蓋更新原版，也不直接讀取原版資料庫；要移入課程請先匯出 ZIP，再於學校版匯入。更換 Google 專案後需本人重新授權，不能沿用原作者用戶端的權杖。

一般安裝、同版重裝及更新保留學校版課程、附件、有效登入設定及 HTTPS 憑證；更新前自動備份。只有明確重設或解除安裝才清除學校版本機資料。外部 ZIP 與 Google Drive 資料不會隨解除安裝刪除。

## 開發與發布

`npm ci` → `npm run build` → `npm run test:unit`。真人瀏覽器登入與裝置驗收分開記錄。

發布者提供學校的 Desktop JSON 至被 Git 忽略的 `resources/drive-desktop.json`，並核對公開 `resources/school-google-project.json` 的專案／用戶端識別碼。`npm run dist` 在缺少或不符時停止打包。正式發布另需校方 IAM、未綁帳單、免費 Standard Tier、API 與真人授權驗收；程式比對識別碼本身不證明這些 Cloud 狀態。

所有課程、資料庫、權杖、TLS 私鑰與更新簽章私鑰禁止提交 Git。雲端版及原本機版不修改。學生真人跨裝置登入仍依先前指示略過，不得以合成測試或教師手機下載取代。

基於 [上游 v1.0.19](https://github.com/coollinyoung/mypad-standalone/tree/a333610a725055ec36e96a58488eefdfc1ce7d4b)，保留原作者著作權與第三方 licenses。

## 版權宣告

[版權宣告文件](COPYRIGHT.md)

MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
