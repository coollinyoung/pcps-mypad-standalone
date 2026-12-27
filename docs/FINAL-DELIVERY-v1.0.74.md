# MyPad 板橋國小版 v1.0.74

## 學生參與統計

教師開啟「功能與設定」→「看板工具」→「學生參與統計」，即可查看全班的貼文、便利貼、按讚、留言及收到的讚與留言。零參與的學生也會列出。

停在數字上預覽明細，點選可定位原貼文、回覆或便利貼。觸控裝置先點數字，再選「查看原文」。可依姓名、組別或次數排序，依欄位、活動、指定貼文和表情篩選。

按「匯出 Excel」下載統計、明細與範圍。投影前先開啟「匿名投影」，只顯示代號與數字，匯出也會隱藏姓名、組別和原文。報表限授課與協同教師查閱，按「重新整理」可更新資料。

[統計操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-PARTICIPATION.md) · [需求與驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SDD-ACT-07.md)

## 安裝與更新

先匯出完整備份，課後從「軟體更新」檢查、下載及安裝。沿用原 Windows 帳戶、專屬網址、教師身分、權限及資料目錄，不要先移除舊版。Windows 安裝檔未簽署，執行前請先核對 SHA-256。線上更新會驗證更新清單簽章。離線包須完整解壓，登入、DNS 和公開憑證作業仍需網路。

管理者須事先確認 Let’s Encrypt 訂戶協議及公開 DNS 授權。真實 IP 及虛擬 IP 均使用公開憑證。公開 DNS 記錄隨機名稱及所選 IP。教師依原帳號登入，學生重掃本次邀請。

安裝檔 SHA-256　0310a80c786f0ede6b6ecf731a091a71b516ec54b15aed3506761b87175b45f2

## 下載與教學

- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Setup-1.0.74-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Offline-v1.0.74.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Offline-v1.0.74.zip.sha256)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/blue.html)
- [綠色簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Workshop-v1.0.74-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Workshop-v1.0.74-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [下載校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/SHA256SUMS.txt)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-IT-Deployment-1.0.74.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-IT-Deployment-1.0.74.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Guide-1.0.74.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.74/MyPad-PCPS-Guide-1.0.74.docs.1.sha256.txt)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)

## 發布前驗收

本版通過 411 項自動測試，0 失敗、0 略過。另通過五組 iPhone WebKit 共 55 次模擬。Windows 安裝程式解包核對通過，隔離測試重開後保留原教師身分與三面看板。ACT-07 涵蓋同名分辨與零參與、給出及收到的互動、篩選與排序、明細與原文定位、匿名投影及 Excel 匯出。每版另驗證 Chrome 7 個及 WebKit 觸控 6 個操作，核對 4 份 Excel 的數值、明細、文字安全和匿名欄位。

另列成人教師真人登入、校內受管 iPad、實機安裝與升級、Excel 開檔、跨裝置同步、Drive 真人授權及雲端備份還原。只用隔離教室，不測正式學生或既有部署。另測校內換卡、DNS 與公開憑證。
