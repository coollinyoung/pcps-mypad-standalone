# MyPad 板橋國小版 v1.0.65 · 文件修訂 1

## 修正升級後無法登入

在「教學空間」首頁的「教室內網」選擇學生可連到的實體有線或 Wi-Fi 內網。已有教師帳號時按「啟用專屬網址並開啟看板」，首次使用則按「啟用專屬網址並登入」。

核對所選內網 IP 與訂戶協議。同意後隨機名稱與 IP 會寫入公開 DNS。Let’s Encrypt 公開憑證驗證成功後會自動開啟瀏覽器，請使用原新北市教育帳號。已有有效專屬網址時，直接按「開啟我的看板」。

取消或驗證失敗不會開啟登入。網路異動時可按「重新偵測」。沿用原帳號、專屬網址與教材，不必重建教室。學生請掃描當次 QR 碼。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、專屬網址與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

367 項自動測試通過。五種 iPhone WebKit 設定共 55 次模擬通過。已解開安裝檔，在隔離教室驗證原教師及三面看板、實體內網篩選、首頁啟用、取消與重試。真人登入與校內受管 iPad Safari 的新北教師登入排定 2026-12-26 補測。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.65)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Setup-1.0.65-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Offline-v1.0.65.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Offline-v1.0.65.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-IT-Deployment-1.0.65.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-IT-Deployment-1.0.65.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Guide-1.0.65.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Guide-1.0.65.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Workshop-v1.0.65-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.65/MyPad-PCPS-Workshop-v1.0.65-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.65-docs-r1-publication.json)
