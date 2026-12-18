# MyPad 板橋國小版 v1.0.33 · 文件修訂 1

## iPad 掃碼直達指定看板

老師開啟要上課的看板，從「功能與設定」開啟班級 QR 碼，投影或下載圖片、PDF。

學生用 iPad 相機掃碼，在 Safari 以新北市教育帳號登入。第一次加入，請輸入該看板的六位數班級代碼。已加入的學生會直接看到看板。

從一般入口登入仍會看到「我的看板」。要改上其他課程，請回到「我的看板」選課。教師主機換網卡或 IP 後，請重新分享看板 QR 碼。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

287 項自動測試通過。以 WebKit 模擬 iPad Mini，從全新瀏覽器掃指定與預設看板，核對畫面、投影、PNG 和 PDF 內的 QR 碼。使用模擬登入，錯誤代碼遭拒，正確加入後重新整理仍在原看板。未使用實體 iPad。解開 Windows 安裝檔，在隔離教室從 v1.0.32 升級測試。原有課程、成員、附件、登入狀態與 HTTPS 憑證均保留。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.33)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Setup-1.0.33-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Offline-v1.0.33.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Offline-v1.0.33.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-IT-Deployment-1.0.33.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-IT-Deployment-1.0.33.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Guide-1.0.33.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Guide-1.0.33.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Workshop-v1.0.33-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.33/MyPad-PCPS-Workshop-v1.0.33-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.33-docs-r1-publication.json)
