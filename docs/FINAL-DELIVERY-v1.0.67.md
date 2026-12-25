# MyPad 板橋國小版 v1.0.67 · 文件修訂 1

## 啟動進度、DNS 等待與自動重試

啟動時顯示網卡、專屬網址、憑證及服務檢查進度。真實 IP 與虛擬 IP 仍使用原專屬網址與 Let’s Encrypt 公開憑證。

切換網卡後，DNS 更新最多等待 75 秒，可按「取消等待」。已送出的位址變更不會撤回。首次簽發另需時間。公網仍須核對來源。

若瀏覽器拒絕連線，請稍候重載或按「開啟我的看板」。不用停板，遇到憑證警告請停止登入。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、專屬網址與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

379 項自動測試通過。NET-05 已驗證逾時、取消等待、切回原卡、拒絕連線後恢復與憑證錯誤攔截。五種 iPhone WebKit 設定共 55 次模擬通過。已解開安裝檔，在隔離教室驗證原教師及三面看板、公網與私有 IPv4 實體網卡切換、啟用前確認、取消與重試。公網來源核對通過，未寫入正式 DNS。真人登入與校內受管 iPad Safari 的新北教師登入依本次安排另列補測。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.67)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Setup-1.0.67-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Offline-v1.0.67.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Offline-v1.0.67.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-IT-Deployment-1.0.67.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-IT-Deployment-1.0.67.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Guide-1.0.67.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Guide-1.0.67.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Workshop-v1.0.67-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.67/MyPad-PCPS-Workshop-v1.0.67-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.67-docs-r1-publication.json)
