# 板橋國小 MyPad

## v1.0.7 正式版｜隱藏欄位

**[最終交付清單](docs/FINAL-DELIVERY-v1.0.7.md)** · [下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Setup-1.0.7-x64.exe) · [正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.7)

在欄位標題旁按「⋯」→「隱藏欄位」，即可暫時收起整欄。要逐欄開放或一次調整多欄，請選齒輪 →「看板工具」→「欄位顯示設定」，勾選要顯示的欄位，再按「套用設定」。

教師投影與學生看板同步顯示已開放的欄位。隱藏會保留原來的貼文、留言、投票與附件。全部隱藏時，教師可從看板中央的「欄位顯示設定」重新開放，學生暫時無法投稿。

[欄位顯示設定](docs/SECTION-VISIBILITY.md) · [簡報第 39 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#39)

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

## 安裝、教學與維護

- [安裝說明](docs/INSTALL.md)／[線上更新與復原](docs/ONLINE-UPDATE.md)
- [安裝教學與雙配色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)／[完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Guide-1.0.7.zip)
- [學生首頁與加入課程](docs/STUDENT-HOME.md)／[HTTPS 信任](docs/HTTPS.md)
- [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)／[課程 ZIP 轉移](docs/TEACHER-COURSE-TRANSFER.md)
- [教師 Drive](docs/TEACHER-GOOGLE-DRIVE.md)／[課程簡報與課後下載](docs/COURSE-PRESENTATIONS.md)
- [本版驗證](docs/releases/v1.0.7-validation.json)／[歷史驗收與限制](docs/VALIDATION.md)
- [AI 工作交接](docs/AI-HANDOFF.md)／[完整 AI 接手提示詞](docs/AI-HANDOFF-PROMPT.md)

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId `tw.pcps.mypad.standalone`；產品 `PCPS MyPad`；資料 `%APPDATA%/PCPS MyPad/data`；HTTPS 43120。兩個 Windows 版本各自保存 Google Drive 用戶端與更新公鑰，不混用。

新北教育帳號負責登入，Google Drive 只供教師自選教材、備份與課後分享。學生登入先到「我的看板」，可加入或選擇自己的課程。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次更新沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。雲端版不要改動，ilovecoollin 測試維持停止。舊版 Release 與文件修訂保留歷史快照，不覆寫。

開發：Node.js／Electron、JavaScript、HTML／CSS、SQLite；`npm run build` 建置，`npm test` 驗證，發布程序見交接文件。

校方 Google 專案 `pcps-mypad`，維護帳號 `mypad@pcps.ntpc.edu.tw`；維持原新北登入資格，不另加校籍白名單。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
