# MyPad 板橋國小版 v1.0.70 · 文件修訂 2

文件修訂 2 更新隱私說明、操作指南及離線教材。已安裝本版的教師無須重裝。原版本下載檔及校驗值保留。

## 專屬網址與換卡操作

真實 IP 和虛擬 IP 均使用同一個專屬網址與 Let’s Encrypt 公開憑證。選好網卡後再啟動，驗證成功後請學生重掃新碼。教師以原帳號開啟有權限的看板。遇憑證警告請停止登入，勿安裝根憑證。

按「停止看板」會停止連線與自動續期，下次須手動啟動。只結束程式會保留啟動設定，下次開啟時重新核對。詳見[連線與隱私說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md)。

## 老師抽籤

重新載入已加入的學生只會更新草稿。確認名單後再儲存並開始新一輪，先前抽籤紀錄會保留。請見[抽籤操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOTTERY-ROSTER.md)與[板橋版抽籤驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.70-docs-r2-lottery-validation.json)。

## 原程式版本的取消等待修正

開板前若在等待 DNS 更新，按「取消等待」可停止本次啟動。一小時後或重開程式都不會自行重試。要繼續時，請核對網卡並按「啟動並開啟我的看板」，首次使用請按「啟動並登入」。

已送出的 DNS 更新不會撤回。網路暫時失敗仍會自動重試。若看板已在運作，取消檢查會保留課堂連線、邀請與憑證續期。若畫面提示無法儲存停止設定，請先檢查磁碟空間及寫入權限，重開程式可能會再試。

部署方統一管理專屬網址，教師無須勾選。真實 IP 和虛擬 IP 都使用 Let’s Encrypt 公開憑證。原網址、教師帳號、看板、附件和備份保留。遇憑證警告請停止登入。

## 安裝與更新

部署前由管理者確認訂戶協議及公開 DNS 授權。隨機名稱和所選 IP 會寫入公開 DNS，系統自動申請及續期。

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、專屬網址與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 原程式發布前驗收（文件修訂 1）

388 項自動測試通過。NET-05 開板前取消等待後，模擬一小時與程式重開，均未自動重試。手動可再啟動，遲到的結果不會開板。保留已開板連線及續期，暫時連線失敗仍會重試，停止設定寫入失敗會提示。解開安裝程式，以隔離教室核對兩種 IP、計時、原教師及三面看板。五種 iPhone WebKit 設定共 55 次模擬通過。未改寫正式 DNS。真人登入與校內受管 iPad Safari 的成人教師新北登入待補測。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.70)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Setup-1.0.70-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Offline-v1.0.70-docs-r2.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Offline-v1.0.70-docs-r2.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-IT-Deployment-1.0.70.docs.2.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-IT-Deployment-1.0.70.docs.2.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Guide-1.0.70.docs.2.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Guide-1.0.70.docs.2.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Workshop-v1.0.70-docs-r2.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.70/MyPad-PCPS-Workshop-v1.0.70-docs-r2.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.70-docs-r2-publication.json)
