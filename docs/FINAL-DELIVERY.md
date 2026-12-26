# MyPad 板橋國小版 v1.0.71 · 文件修訂 1

## 啟動失敗自動診斷

按啟動後，展開「啟動診斷」，查看已等待秒數，以及教師主機、網卡與 IP、專屬網址、DNS 解析、公開憑證、HTTPS 連線和教師瀏覽器七項結果。遇到紅色叉號，先依下方提示處理。標示「未執行」的步驟尚未檢查。

- 等待 DNS 更新時可按「取消等待」。先核對網卡，重試會清除上次結果。遇到憑證警告請停止登入。
- 若看板仍在運作，只有瀏覽器尚未連線，請重新載入或按「開啟我的看板」，不用停板。瀏覽器連上後仍需完成登入。
- 需要協助時，按「複製診斷結果」。若無法自動複製，請手動複製已選取的文字。只提供版本、等待秒數、各步驟狀態與固定提示，不含 IP 位址、網址、帳號、邀請碼或原始錯誤，程式不會自動上傳。

## 安裝與更新

先匯出完整備份，課後從「軟體更新」檢查、下載及安裝。沿用原 Windows 帳戶、專屬網址、教師身分、權限及資料目錄，不要先移除舊版。Windows 安裝檔未簽署，執行前請先核對 SHA-256。線上更新會驗證更新清單簽章。離線包須完整解壓，登入、DNS 和公開憑證作業仍需網路。

管理者須事先確認 Let’s Encrypt 訂戶協議及公開 DNS 授權。真實 IP 及虛擬 IP 均使用公開憑證。公開 DNS 記錄隨機名稱及所選 IP。教師依原帳號登入，學生重掃本次邀請。

安裝檔 SHA-256　cbe59ed3e2f813e75407c692107a39135a4977fbb1bfd9aba81be440d6f35a91

## 下載與教學

- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Setup-1.0.71-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Offline-v1.0.71.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Offline-v1.0.71.zip.sha256)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/blue.html)
- [綠色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Workshop-v1.0.71-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Workshop-v1.0.71-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [下載校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/SHA256SUMS.txt)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-IT-Deployment-1.0.71.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-IT-Deployment-1.0.71.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Guide-1.0.71.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.71/MyPad-PCPS-Guide-1.0.71.docs.1.sha256.txt)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)

## 發布前驗收

板橋國小版 394 項自動測試通過，0 失敗、0 略過。五種 iPhone WebKit 設定共 55 次模擬通過。從安裝程式解出應用程式，核對版本、封裝內容和原始碼。隔離教室保留原測試教師和三面看板，驗證公網與私有 IPv4 選項、七項診斷、DNS 失敗、瀏覽器延遲與重試計時。未操作正式教室或改寫 DNS。真人登入、校內受管 iPad、實體換卡、正式簽發續期、Drive 授權與備份還原、實機更新另列補測。

[正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.71) · [發布前驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.71-validation.json) · [發布後公開下載與線上更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.71-docs-r1-publication.json)
