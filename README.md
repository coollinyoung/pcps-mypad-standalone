# 板橋國小 MyPad

文件修訂 2：[完整離線說明包（文件修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip)／[獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.sha256.txt)。逐字保存指定的完整「文件修訂 1」AI 提示詞，並同步工作交接與離線文件；安裝程式及更新清單維持原版，既有公開資產不覆寫。

## v1.0.5 正式版：修正更新安裝啟動

修正按「結束授課並更新」後未啟動安裝：更新輔助程序改由 Windows 獨立啟動，舊程式退出後仍會備份、安裝並重新開啟 MyPad。新增「開啟下載資料夾」，重新檢查更新時可校驗並沿用已下載完成的安裝檔。

本次須先完全關閉 MyPad，下載同產品新版 EXE 覆蓋安裝一次，不先解除安裝、不勾選重設。舊版的啟動錯誤無法由尚未執行的新安裝檔修正；本次覆蓋後，後續更新才會使用修正後的自動接續流程。

新增「我的看板」與課程主功能表的「軟體更新」。管理教師可在授課電腦開啟桌面更新頁並檢查新版，下載時繼續上課，下課後再確認安裝。修正個人安裝範圍的格式不一致，並等待 Windows 更新程序確認啟動後才關閉授課服務。

**[最終交付清單](docs/FINAL-DELIVERY-v1.0.5.md)**　[下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Setup-1.0.5-x64.exe)　[正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.5)

舊版若顯示「無法確認安裝範圍」，請下載新版 EXE，完全關閉 MyPad 後覆蓋安裝一次，不先解除安裝、不勾選重設。這是舊版更新程式本身的限制，僅發布新版檔案無法修好正在執行的舊程式。

## 安裝、教學與維護

- [安裝說明](docs/INSTALL.md)／[線上更新與復原](docs/ONLINE-UPDATE.md)
- [安裝教學與雙配色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)／[完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip)
- [學生首頁與加入課程](docs/STUDENT-HOME.md)／[HTTPS 信任](docs/HTTPS.md)
- [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)／[課程 ZIP 轉移](docs/TEACHER-COURSE-TRANSFER.md)
- [教師 Drive](docs/TEACHER-GOOGLE-DRIVE.md)／[課程簡報與課後下載](docs/COURSE-PRESENTATIONS.md)
- [本版驗證](docs/releases/v1.0.5-validation.json)／[歷史驗收與限制](docs/VALIDATION.md)
- [AI 工作交接](docs/AI-HANDOFF.md)／[完整 AI 接手提示詞](docs/AI-HANDOFF-PROMPT.md)

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId `tw.pcps.mypad.standalone`；產品 `PCPS MyPad`；資料 `%APPDATA%/PCPS MyPad/data`；HTTPS 43120。兩個 Windows 版本各自保存 Google Drive 用戶端與更新公鑰，不混用。

新北教育帳號負責登入，Google Drive 只供教師自選教材、備份與課後分享。學生登入先到「我的看板」，可加入或選擇自己的課程。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次更新沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。雲端版不要改動，ilovecoollin 測試維持停止。舊版 Release 與文件修訂保留歷史快照，不覆寫。

開發：Node.js／Electron、JavaScript、HTML／CSS、SQLite；`npm run build` 建置，`npm test` 驗證，發布程序見交接文件。

校方 Google 專案 `pcps-mypad`，維護帳號 `mypad@pcps.ntpc.edu.tw`；維持原新北登入資格，不另加校籍白名單。

MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
