# MyPad 板橋國小版 v1.0.47 · 文件修訂 1

## iPad 掃碼與校內專屬網址

在「教學空間 → 學生連線網址」選校內實體網卡，閱讀訂戶協議後按「啟用專屬網址」。系統透過 dynv6 配發 mypad.dns.army 子網域，公開隨機名稱與內網 IP。教材保留在本機。

驗證通過後，老師先以新北市教育帳號建立教學空間，再讓學生用 Safari 掃本次班級 QR 碼。Let’s Encrypt 憑證自動續期，無須在 iPad 安裝。重開請重掃，換網卡或 IP 後請重新啟用。

跨網段須允許內網路由、DNS 及 TCP 43120。若出現警告請停止，核對校內網路並按「重新檢查」。可切回原 IP 模式，沿用原來的信任設定。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

329 項自動測試通過。以 Playwright WebKit 模擬五種 iPhone 直橫向設定，驗證看板 QR 解碼、模擬身分回傳、錯碼後直接重試及貼文操作。iPhone 為模擬裝置與合成帳號。

校內受管 iPad 以真人新北教師帳號掃描隔離教室的私人設定碼，在 Safari 登入並開啟看板，未出現憑證警告。確認兩版各自公開簽發。安裝檔內的啟動程式重用加密憑證，另以 WebKit 解碼進入登入頁並檢查錯碼指引。

隔離 ACME 驗證涵蓋 DNS-01、清理 TXT、重用、網卡位址更新、舊 DNS 阻擋及到期前換證。跨網段授權使用合成位址。未等待正式憑證到期，未修改校園路由、防火牆或 MDM。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.47)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Setup-1.0.47-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Offline-v1.0.47.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Offline-v1.0.47.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-IT-Deployment-1.0.47.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-IT-Deployment-1.0.47.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Guide-1.0.47.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Guide-1.0.47.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Workshop-v1.0.47-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.47/MyPad-PCPS-Workshop-v1.0.47-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.47-docs-r1-publication.json)
