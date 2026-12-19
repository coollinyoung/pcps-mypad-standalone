# MyPad 板橋國小版 v1.0.36 · 文件修訂 1

## 影音貼文與看板容量

新增貼文時按「影音檔案」，選擇 MP4（建議 H.264／AAC）或 MP3，先預覽再發佈。按播放後可快轉、調速及全螢幕播放。

影音單檔最多 1 GB，每個看板共用 3 GB。教師可在「功能開關」查看容量、整理未引用的檔案或取消未完成的上傳。

預設允許教師上傳。學生上傳及下載須分別開啟，仍依原有分組及投稿權限。下載開關僅管理下載按鈕，無法防止錄製。

每篇附件合計最多 1 GB，非影音單檔維持 100 MB。1 GB 以 1,024³ 位元組計算。附件、背景、回收區和上傳預留共用看板額度。達 80% 及 90% 時提示，超額不接受新檔，既有資料保留。可按容量排序，確認後釋放未引用項目。釋放只取消看板引用，不會清除歷史備份、共用的原始檔或直接回收電腦及雲端硬碟空間。

搬移教材請匯出課程 ZIP，匯入時會檢查檔案大小及摘要，重建影音關聯和權限。舊課程未設定影音權限時，學生上傳和下載預設關閉。請保留原始檔，確認新看板能播放後再交接。課程分享包僅供教學交流，請勿公開含個資的檔案。

首次使用建議先試播一段短片。不同裝置可解碼的影片格式不同。若遇播放問題，請改用 H.264 影像與 AAC 音訊的 MP4，音訊可單獨使用 MP3。

需要完整保留班級與互動時請用啟動程式的完整備份 ZIP。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

291 項自動測試通過。新增影音容量、功能開關及課程 ZIP 往返測試。用 Chrome 及合成 MP4、MP3 在隔離看板驗證發文前預覽、發布後播放、快轉、調速、全螢幕與分段讀取，並確認未登入請求遭拒。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.36)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Setup-1.0.36-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Offline-v1.0.36.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Offline-v1.0.36.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-IT-Deployment-1.0.36.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-IT-Deployment-1.0.36.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Guide-1.0.36.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Guide-1.0.36.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Workshop-v1.0.36-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.36/MyPad-PCPS-Workshop-v1.0.36-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.36-docs-r1-publication.json)
