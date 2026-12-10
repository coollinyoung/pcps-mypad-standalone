# 板橋國小版驗收紀錄

目標版本 v1.0.0；2026-12-10。**尚未正式發布。**

## 已完成

- 從上游 v1.0.19 文件修訂 2 建立獨立來源副本，未複製資料庫、Google JSON、授權權杖或原更新私鑰。
- 學校版 appId、資料目錄、HTTPS 43120、更新倉庫及 Ed25519 金鑰獨立。
- npm ci、npm run build、npm run test:unit 通過：**154／154**。包括校方 projectId／clientId 比對、拒絕舊專案、清理保護原版資料目錄、更新產品及來源隔離。
- 學校 Cloud 專案 pcps-mypad（637761943043）、學校帳號 IAM 擁有者、未連結帳單已核對。詳見 [GOOGLE-PROJECT-AUDIT](GOOGLE-PROJECT-AUDIT.md)。

- 原版實際 ZIP 匯入獨立學校版測試目錄：8 個看板、7 篇貼文、11 份檔案；附件校驗通過，來源 ZIP 雜湊未變，未帶入登入權杖。尚未完成此副本的真人瀏覽器與新 Google 授權驗收。

- Windows 封裝程式已於獨立資料目錄啟動，管理畫面顯示 8 個看板；新的 HTTPS 憑證等待本人信任，真人登入尚未完成。
- 新倉庫的介紹、隱私權與使用條款頁已公開，三頁均以瀏覽器匿名讀取確認。雙配色簡報可開啟、切換；尚無正式安裝包下載。

## 發布前待完成

1. 專用品牌網址儲存與實際可授權狀態核對；Desktop JSON、Drive／Picker API、drive.file 保存、外部 OAuth「實際運作中」已確認。
2. 實際教師登入、教材匯入、Drive ZIP 上傳下載與獨立還原。
3. 安裝包學校設定比對、無私人資料、學校版／原版隔離；雙配色與離線文件一致。
4. 新倉庫 Release 與 Pages 公開下載、簽章及 SHA-256 核對。

學生真人跨裝置登入依使用者先前指示略過。全校派送、第二台實體 Windows、私人手機 HTTPS 信任與 250 人負載不能宣稱通過。自動測試不替代真人授權與校園連線實測。

[原版歷史證據](https://github.com/coollinyoung/mypad-standalone/tree/a333610a725055ec36e96a58488eefdfc1ce7d4b/docs/VALIDATION.md) 只供回歸範圍參考，不是學校版新 Google 專案的驗收。
