# MyPad Windows 板橋國小版 v1.0.81

## 換網卡後拒絕連線自動重試

換網卡後請保持 MyPad 開啟。DNS 更新沿用原規則，一般最多 75 秒，仍查到舊位址時最多 120 秒。接著啟動器會核對 DNS 和 HTTPS，換卡時須連續兩次通過。開板、開啟瀏覽器前各最多檢查 12 次、65 秒。可按「取消等待」。

同一台教師電腦、同一瀏覽器成功載入新版入口後，若支援 Service Worker，日後遇到暫時斷線可在原分頁重試。若已顯示拒絕連線，請在啟動器確認網卡，再按「開啟我的看板」。不必連續點擊或刪除教室。遇到憑證警告請停止登入。

保留原專屬網址、教師帳號、教材、附件及備份。真實 IP、虛擬 IP 均使用 Let’s Encrypt 公開憑證。學生請重掃當次新碼。

## 更新前先備份

下課後匯出完整備份，停板並退出程式。從「軟體更新」下載同版本系列的更新，或比對安裝檔 SHA-256 後覆蓋安裝。使用原 Windows 帳戶，保留資料目錄。安裝可離線，啟動及登入需要網路。

[Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.81/MyPad-PCPS-Setup-1.0.81-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.81/MyPad-PCPS-Offline-v1.0.81.zip) · [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.81/MyPad-PCPS-Offline-v1.0.81.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/v1.0.81/docs/INSTALL.md) · [SDD](https://github.com/coollinyoung/pcps-mypad-standalone/blob/v1.0.81/docs/SDD-NET-07.md)

安裝檔 SHA-256 為 3eeef2f7a894c1f1ba0e8d08a85306d4fa381d1fd561d41808cb46cc4bf7f231。

## 自動驗證與限制

453 項自動測試通過，另完成 55 次 iPhone WebKit 模擬。解包比對安裝程式，隔離啟動後確認原測試教師和三個測試看板仍在。以隔離測試重現 TCP 拒絕連線並確認在原分頁恢復。未變更正式 DNS 或操作既有教室。

校內實體網卡雙向切換、無線網路重新認證、校園與權威 DNS 同步、憑證簽發及續期、受管 iPad、真人登入、實機覆蓋安裝及還原、Drive 授權、真實 AI API 及多人負載均另列補測。

[公開下載與線上更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.81-docs-r1-publication.json)
