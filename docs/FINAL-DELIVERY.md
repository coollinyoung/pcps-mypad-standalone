# MyPad 板橋國小版 v1.0.56 · 文件修訂 1

## 看板首頁與選單全面移除整機備份

「我的看板」、齒輪「看板資料」、Drive 管理及貼文都不提供整機操作、前綴、結果或連結。保留 Drive 授權及教材。

看板資料只提供「備份看板」與「匯入看板」。只列自己擁有的看板，存入 MyPad/Pad，匯入建立副本。

整機僅用啟動程式或雲端工具「資料與備份」。保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

348 項自動測試通過。「我的看板」與齒輪只保留單板操作，無整機表單、前綴、結果與連結。三主機另測 Drive 管理與教材，雲端版隔離工具指令。隔離驗證整機自訂檔名前綴、612 和 613 分別編號、留空沿用舊名及拒絕無效輸入。Drive 採模擬測試。隔離驗證教師選板、匯入備份、帳號權限與 Server、Pad 分流及序號。以 Playwright WebKit 模擬五種 iPhone 直橫向設定，驗證看板 QR 解碼、模擬身分回傳、錯碼後直接重試及貼文操作。未使用實體 iPhone、相機或真實帳號授權。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.56)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Setup-1.0.56-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Offline-v1.0.56.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Offline-v1.0.56.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-IT-Deployment-1.0.56.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-IT-Deployment-1.0.56.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Guide-1.0.56.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Guide-1.0.56.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Workshop-v1.0.56-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.56/MyPad-PCPS-Workshop-v1.0.56-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.56-docs-r1-publication.json)
