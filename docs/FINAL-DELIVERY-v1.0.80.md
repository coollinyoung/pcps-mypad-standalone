# MyPad Windows 板橋國小版 v1.0.80

## 換網卡後約 8 秒就顯示「DNS 位址更新未通過」

2026-12-28 共用登入站已修正。沿用原程式、網址、帳號和教室資料，不需重裝。

先前登入站向 DNS 業者查詢或寫入時，每次請求最多等 8 秒。業者即使已寫入，回覆較慢也可能顯示失敗。現在整段位址更新共用 25 秒上限，成功就往下進行。寫入結果不明時只讀回核對，不重送寫入。服務拒絕或限流仍可能提早結束。

四版相關自動測試 189 項全部通過（共用服務及 Windows 免啟用碼版 129、本機版 21、板橋國小版 21、macOS 版 18）。原登入站 8 項線上檢查在部署後兩輪均符合預期。校內實機、正式 DNS 寫入與同步、真人登入及受管 iPad 另列補測。

[文件修訂 2 驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.80-docs-r2-publication.json) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.80/MyPad-PCPS-Offline-v1.0.80.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.80/MyPad-PCPS-Offline-v1.0.80.zip.sha256)

## 換網卡後重新連線與 DNS 等待改善

請選學生可連到的實體網卡。若專屬網址更新未確認，請先看啟動診斷，確認網路已連線。若換卡後已確認更新但仍查到舊位址，會從 75 秒延長至最多 120 秒，只重查 DNS，可取消。

私有 IP 更新若尚未建立連線，可在核對原網卡後重連一次。送出結果不明、拒絕或限流時不自動重送。等滿仍未解析成功時，保持程式開啟，約一分鐘後再按啟動。原教室及相同私有網卡兩分鐘內首次手動重試可只重查 DNS。若仍失敗，請資訊組核對校內 DNS，並請維護人員比對權威 DNS。

保留原專屬網址、教師帳號、教材及備份。真實 IP 和虛擬 IP 均核對 DNS、公開憑證及 HTTPS。學生請掃當次新碼。不要略過安全警告。

## 更新前先備份

下課後匯出完整備份，停板並退出程式。從「軟體更新」下載同版本系列的更新，或比對安裝檔 SHA-256 後覆蓋安裝。使用原 Windows 帳戶，保留資料目錄。安裝可離線，啟動及登入需要網路。

[Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.80/MyPad-PCPS-Setup-1.0.80-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.80/MyPad-PCPS-Offline-v1.0.80.zip) · [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.80/MyPad-PCPS-Offline-v1.0.80.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) · [SDD](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SDD-NET-07.md)

安裝檔 SHA-256 為 be560780a796e93ec3c9f8a0ce918fe150d71bb742dc60df970dd1bd9dfbaecf。

## 自動驗證與限制

447 項自動測試通過，另完成 55 次 iPhone WebKit 模擬。解包比對安裝程式，隔離啟動後確認原測試教師和三個測試看板仍在。模擬換卡後 DNS 延遲至第 90 秒才回復，過程僅寫入一次。未變更正式 DNS 或操作既有教室。

校內實體網卡雙向切換、無線網路重新認證、校園與權威 DNS 同步、憑證簽發及續期、受管 iPad、真人登入、實機覆蓋安裝及還原、Drive 授權、真實 AI API 及多人負載均另列補測。

[公開下載與線上更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.80-docs-r1-publication.json)
