# MyPad Windows 板橋國小版 v1.0.83

## 換網卡首次連線提示與 DNS 更新重試

換卡按下啟動就顯示完整提示。DNS 位址更新暫時失敗時倒數 10 秒再試，含首次最多 3 次，成功即停，可按「取消等待」。首次連線即顯示「換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...」下方另列次數或倒數。例如第 25 秒遇到暫時失敗，約第 35 秒進行第 2 次。若網卡變動、限流、遭拒或結果不明，請依診斷處理。更新確認後等待 DNS 解析通常最多 75 秒，仍查到舊位址時可延至 120 秒。

同一台教師電腦、同一瀏覽器成功載入新版入口後，支援 Service Worker 的瀏覽器可在原分頁重試入口連線，含首次最多 3 次，每次失敗後等 10 秒。已交給瀏覽器時可停止載入或關閉分頁。若仍遭拒，請先核對網卡再按「開啟我的看板」。不必刪除教室，遇到憑證警告請停止登入。

保留原專屬網址、教師帳號、教材、附件及備份。真實 IP、虛擬 IP 均使用 Let’s Encrypt 公開憑證。學生請重掃當次新碼。

## 更新前先備份

下課後匯出完整備份，停板並退出程式。從「軟體更新」下載同版本系列的更新，或比對安裝檔 SHA-256 後覆蓋安裝。使用原 Windows 帳戶，保留資料目錄。安裝可離線，啟動及登入需要網路。

[Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.83/MyPad-PCPS-Setup-1.0.83-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.83/MyPad-PCPS-Offline-v1.0.83.zip) · [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.83/MyPad-PCPS-Offline-v1.0.83.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/v1.0.83/docs/INSTALL.md) · [SDD](https://github.com/coollinyoung/pcps-mypad-standalone/blob/v1.0.83/docs/SDD-NET-07.md)

安裝檔 SHA-256 為 b7416de96966a3136e3d781c06fd1321e511fbcf203c10058f13d3b8d348a527。

## 自動驗證與限制

460 項自動測試通過，另完成 55 次 iPhone WebKit 模擬。解包比對安裝程式，隔離啟動後確認原測試教師和三個測試看板仍在。隔離環境暫停 TCP 服務 2.2 秒（WebKit）與 13 秒（Chrome），分別在第二次、第三次於原分頁恢復。持續拒絕時實測最多 3 次，每次失敗後等 10 秒，期間可取消。另以模擬登入站讓第一次 DNS 更新在第 25 秒回報暫時失敗，確認倒數 10 秒後以同一目標再試。未變更正式 DNS 或操作既有教室。

校內實體網卡雙向切換、無線網路重新認證、校園與權威 DNS 同步、憑證簽發及續期、受管 iPad、真人登入、實機覆蓋安裝及還原、Drive 授權、真實 AI API 及多人負載均另列補測。

[公開下載與線上更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.83-docs-r1-publication.json)
