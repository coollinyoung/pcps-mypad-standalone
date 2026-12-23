# MyPad 板橋國小版 v1.0.52 · 文件修訂 1

## 文字雲 QR 碼自動縮放

開啟「文字雲」並選擇活動，按「QR 碼／分享」。畫面會自動移到完整的 QR 碼，班級代碼及操作按鈕另行排列。

瀏覽器縮放、調整視窗或旋轉手機後，QR 碼會依可用寬高重新置中，保留四周白邊。

學生掃碼進入同一活動。按「下載 QR 碼圖片」可保存原解析度 PNG，顯示縮放不影響圖片或活動網址。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

344 項自動測試通過。隔離驗證文字雲 QR 碼在桌機、投影、手機直橫向及縮放時完整顯示，畫面與下載圖均解碼至同一活動。以 Playwright WebKit 模擬五種 iPhone 直橫向設定，驗證看板 QR 解碼、模擬身分回傳、錯碼後直接重試及貼文操作。未使用實體 iPhone、相機或真實帳號授權。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.52)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Setup-1.0.52-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Offline-v1.0.52.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Offline-v1.0.52.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-IT-Deployment-1.0.52.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-IT-Deployment-1.0.52.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Guide-1.0.52.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Guide-1.0.52.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Workshop-v1.0.52-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.52/MyPad-PCPS-Workshop-v1.0.52-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.52-docs-r1-publication.json)
