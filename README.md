# 板橋國小 MyPad

## v1.0.3 正式版：更新進度清楚顯示完成

修正下載已校驗後，底部仍停在 98%／99% 的顯示。更新改用獨立狀態與進度列：下載中 → 校驗中 → 完成 100%；延遲的舊進度不會蓋掉完成狀態。下載連線連續 60 秒沒有新資料會停止等待，提供「重試下載」，只有大小與 SHA-256 校驗通過才可安裝。

**[最終交付清單](docs/FINAL-DELIVERY-v1.0.3.md)**　[下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.3/MyPad-PCPS-Setup-1.0.3-x64.exe)　[正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.3)

舊版畫面若已顯示「下載已校驗」與「結束授課並更新」，可在下課後按更新。若下載中斷，可直接下載本版覆蓋安裝；不先解除安裝、不勾重設。

## 安裝、教學與維護

- [安裝說明](docs/INSTALL.md)／[線上更新與復原](docs/ONLINE-UPDATE.md)
- [安裝教學與雙配色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)／[完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.3/MyPad-PCPS-Guide-1.0.3.zip)
- [學生首頁與加入課程](docs/STUDENT-HOME.md)／[HTTPS 信任](docs/HTTPS.md)
- [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)／[課程 ZIP 轉移](docs/TEACHER-COURSE-TRANSFER.md)
- [教師 Drive](docs/TEACHER-GOOGLE-DRIVE.md)／[課程簡報與課後下載](docs/COURSE-PRESENTATIONS.md)
- [本版驗證](docs/releases/v1.0.3-validation.json)／[歷史驗收與限制](docs/VALIDATION.md)
- [AI 工作交接](docs/AI-HANDOFF.md)／[完整 AI 接手提示詞](docs/AI-HANDOFF-PROMPT.md)

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId `tw.pcps.mypad.standalone`；產品 `PCPS MyPad`；資料 `%APPDATA%/PCPS MyPad/data`；HTTPS 43120。兩個 Windows 版本各自保存 Google Drive 用戶端與更新公鑰，不混用。

新北教育帳號負責登入，Google Drive 只供教師自選教材、備份與課後分享。學生登入先到「我的看板」，可加入或選擇自己的課程。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次下載修正沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。雲端版不要改動，ilovecoollin 測試維持停止。舊版 Release 與文件修訂保留歷史快照，不覆寫。

開發：Node.js／Electron、JavaScript、HTML／CSS、SQLite；`npm run build` 建置，`npm test` 驗證，發布程序見交接文件。

校方 Google 專案 `pcps-mypad`，維護帳號 `mypad@pcps.ntpc.edu.tw`；維持原新北登入資格，不另加校籍白名單。

MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
