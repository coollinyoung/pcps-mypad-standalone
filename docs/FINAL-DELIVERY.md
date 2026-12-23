# MyPad 板橋國小版 v1.0.54 · 文件修訂 1

## 整機備份自訂檔名前綴

在「資料與備份」選整機備份，輸入班級或科目作為檔名前綴，留空沿用原名。存放位置為 MyPad/Server。

例如填入 612，第一份為 612-MyPad-YYYYMMDD-1，同日再備份為 -2。依臺灣日期及前綴分別編號。

看板資料仍存 MyPad/Pad，原備份可以繼續匯入。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

346 項自動測試通過。隔離驗證整機自訂檔名前綴、612 和 613 分別編號、留空沿用舊名及拒絕無效輸入。Drive 採模擬測試。隔離驗證教師選板、匯入備份、帳號權限與 Server、Pad 分流及序號。以 Playwright WebKit 模擬五種 iPhone 直橫向設定，驗證看板 QR 解碼、模擬身分回傳、錯碼後直接重試及貼文操作。未使用實體 iPhone、相機或真實帳號授權。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.54)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Setup-1.0.54-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Offline-v1.0.54.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Offline-v1.0.54.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-IT-Deployment-1.0.54.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-IT-Deployment-1.0.54.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Guide-1.0.54.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Guide-1.0.54.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Workshop-v1.0.54-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.54/MyPad-PCPS-Workshop-v1.0.54-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.54-docs-r1-publication.json)
