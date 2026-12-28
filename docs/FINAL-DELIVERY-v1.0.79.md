# MyPad 板橋國小版 v1.0.79

## 教師研習｜校園裡，哪裡最涼快？

五年級自然課比較樹下與操場的氣溫。教師選用 OpenAI 或 Gemini，從設定金鑰、預覽三欄六篇，到改寫第一題並核對發布紀錄。沒有金鑰也能匯入範例練習。

[下載 PowerPoint](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-Teacher-Workshop.pptx) · [三欄六篇操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-LESSON.md) · [霧藍簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/blue.html) · [森林綠簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/forest.html) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Offline-v1.0.79.zip) · [部署包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Offline-v1.0.79.zip.sha256)

PowerPoint 第 14～27 頁是五版共用課例。前 13 頁示範 Windows 免啟用碼版的登入操作。文件修訂 2 沿用原安裝檔、程式版本、網址與資料。研習請使用成人教師練習板，範例畫面採模擬回覆。真實 API 可能收費。

## OpenAI 與 Gemini 生成及預覽修正

在「看板工具 → AI 共用金鑰」選擇服務並套用金鑰。「已設定」只代表本分頁已暫存金鑰。開啟「AI 助教 → 生成貼文」，先試一篇不含個資的題目，按「生成並預覽」，核對後再發布。

展開「指定模型」，留白使用預設值。OpenAI 改用 gpt-6.1-terra，Gemini 使用 gemini-4-hydrogen。若專案無權使用，請改選可用型號。費率依模型而異。失敗會保留題目，請依提示核對權限、額度或服務狀態後再手動重試。

[API 串接圖解 PDF](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MyPad-AI-API.pdf) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) · [需求與驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SDD-ACT-08.md)

## 安裝與更新

先匯出完整備份，課後從「軟體更新」檢查、下載及安裝。沿用原 Windows 帳戶、專屬網址、教師身分、權限及資料目錄，不要先移除舊版。Windows 安裝檔未簽署，執行前請先核對 SHA-256。線上更新會驗證更新清單簽章。離線包須完整解壓，登入、DNS 和公開憑證作業仍需網路。

管理者須事先確認 Let’s Encrypt 訂戶協議及公開 DNS 授權。真實 IP 及虛擬 IP 均使用公開憑證。公開 DNS 記錄隨機名稱及所選 IP。教師依原帳號登入，學生重掃本次邀請。

安裝檔 SHA-256　4bd476f33269caf19fa2fa8f15f84348151181ddaaf3d258db54bf5d11fa4305

## 下載與教學

- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Setup-1.0.79-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Offline-v1.0.79.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Offline-v1.0.79.zip.sha256)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/blue.html)
- [綠色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Workshop-v1.0.79-docs-r2.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Workshop-v1.0.79-docs-r2.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [下載校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/SHA256SUMS.txt)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-IT-Deployment-1.0.79.docs.2.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-IT-Deployment-1.0.79.docs.2.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Guide-1.0.79.docs.2.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.79/MyPad-PCPS-Guide-1.0.79.docs.2.sha256.txt)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)

## 發布前驗收

本版通過 438 項自動測試，0 失敗、0 略過。另通過五組 iPhone WebKit 共 55 次模擬。Windows 安裝程式解包核對通過，隔離測試重開後保留原教師身分與三面看板。ACT-08 在 Chrome 及行動版 WebKit 驗證生成操作。另以模擬方式核對兩項服務共 20 次請求及 4 次評量格式檢查，未使用真實金鑰。

另列真實 Gemini 與 OpenAI API 授權、評量與費用、成人教師真人登入、校內受管 iPad、實機安裝與升級、Excel 開檔、跨裝置同步、Drive 真人授權及雲端備份還原。只用隔離教室，不測正式學生或既有部署。另測校內換卡、DNS 與公開憑證。
