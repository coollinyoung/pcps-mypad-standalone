# 板橋國小 MyPad v1.0.17｜最終交付清單

在 Windows 管理視窗開啟「資料與備份」，按「授權 Google Drive」。完成後核對信箱，可直接匯出或匯入完整備份 ZIP。桌面與「我的看板」共用有效授權。

備份存入「我的雲端硬碟 → MyPad」，依臺灣日期從 MyPad-20261214-1.zip、MyPad-20261214-2.zip 依序新增，每天從 -1 開始。請等大小與 SHA-256 核對完成。

匯入時可從清單選擇，或按「在 Google Drive 選取其他 ZIP」。檢查通過後仍須確認。還原會取代全部看板，原資料另存保留，取消則維持原狀。還原後請重新登入及授權 Drive。

[Google Drive 操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md) · [霧藍版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28) · [墨綠版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)

## 下載與教學

- [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [地圖貼文](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md)

- [五種版面教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md)

- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [正式發布](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.17)
- [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/MyPad-PCPS-Setup-1.0.17-x64.exe)
- [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/MyPad-PCPS-IT-Deployment-1.0.17.zip)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [110 款背景圖庫教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md)
- [貼文排程與看板外觀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md)
- [欄位顯示教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)
- [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/MyPad-PCPS-Guide-1.0.17.zip)
- [藍色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/MyPad-PCPS-Install-Slides-Blue-1.0.17.zip)
- [綠色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/MyPad-PCPS-Install-Slides-Forest-1.0.17.zip)
- [正式版校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.17/SHA256SUMS.txt)
- [測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md)
- [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md)
- [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.17-publication.json)
- [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.17-validation.json)

雙配色簡報各 46 頁，第 19 頁示範功能表，第 28、29 頁說明 Drive 授權、匯出及還原，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫，第 43 頁介紹四種基本版面，第 44 頁示範地圖貼文，第 45 頁示範 AI 助教。請先完整解壓縮離線包，再開啟 index.html。登入及外部下載仍需網路。

## 已經在使用 MyPad 的老師

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

請認明「板橋國小 MyPad」，兩套 Windows 產品的安裝程式、資料與更新來源各自獨立。

## 本次確認範圍

234 項自動化測試通過，零失敗。隔離的 Windows 管理視窗通過授權取消與重試、拒絕換帳號後沿用原授權、同日第 1 與第 2 份 ZIP、清單與選取舊檔、取消及確認還原測試。實際建立 ZIP 並還原隔離資料。Google 回應與系統確認對話框採模擬，未以真人 Google 帳號測試本次操作。

核對兩代安裝程式的 SHA-256，並驗證新版封裝內 154 個程式檔、更新公鑰與專用 Drive 設定。用 v1.0.16 開啟隔離資料，再用 v1.0.17 連續啟動兩次，確認桌面授權入口，以及原課程、貼文、名單、附件、登入狀態、擁有者和 HTTPS 憑證均保留。使用安裝包解出的程式，未執行正式電腦覆蓋安裝。

學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。未使用付費模型或真人 ChatGPT、Gemini 帳號測試。Windows 安裝程式未加 Authenticode 簽章，MyPad-Update.json 使用本產品的獨立簽章。

安裝檔 MyPad-PCPS-Setup-1.0.17-x64.exe 共 147689398 bytes，SHA-256 為 eb88c06037006c933dc953df9595adce5967ac75d8925c58be7354757b3bba10。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
