# MyPad 板橋國小版 v1.0.64 · 文件修訂 1

## 一律使用 Let’s Encrypt 公開憑證

在教學空間選擇有線網路或 Wi-Fi 的內網 IPv4，首次使用請閱讀訂戶協議並同意啟用專屬網址。

隨機子網域和內網 IP 會寫入公開 DNS，教材留在教師主機。驗證通過再登入並分享本次 QR 碼，無須安裝根憑證。

憑證自動續期。無有效憑證時暫停連線，請檢查網路、DNS 和系統時間後重試。原有專屬網址和教材保留，舊 IP 書籤請改掃新碼。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、專屬網址與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

364 項自動測試通過。五種 iPhone WebKit 設定共 55 次模擬通過。隔離教室使用既有 Let’s Encrypt 公開憑證，HTTPS 健康檢查、QR 解碼、錯誤 Host、錯誤 SNI、直接 IP 與停用後拒絕連線均通過。另用 Pebble 隔離測試 DNS-01 簽發、錯誤金鑰、網卡變更、快取與續期。未在正式教室測試。受管 iPad 真人登入留待到校補驗。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.64)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Setup-1.0.64-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Offline-v1.0.64.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Offline-v1.0.64.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-IT-Deployment-1.0.64.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-IT-Deployment-1.0.64.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Guide-1.0.64.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Guide-1.0.64.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Workshop-v1.0.64-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.64/MyPad-PCPS-Workshop-v1.0.64-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.64-docs-r1-publication.json)
