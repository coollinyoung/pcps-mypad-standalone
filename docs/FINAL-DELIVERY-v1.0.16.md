# 板橋國小 MyPad v1.0.16｜最終交付清單

在看板右上角點齒輪，「功能與設定」左側的圖示排成一直線，選項文字從同一位置開始。「課程簡報與下載 QR 碼」換行時，圖示仍然對齊。「班級 QR 碼」維持單行。手機可左右滑動上方分類。

[霧藍版第 19 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#19) · [墨綠版第 19 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#19)

## 下載與教學

- [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [地圖貼文](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md)

- [五種版面教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md)

- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [正式發布](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.16)
- [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/MyPad-PCPS-Setup-1.0.16-x64.exe)
- [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/MyPad-PCPS-IT-Deployment-1.0.16.zip)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [110 款背景圖庫教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md)
- [貼文排程與看板外觀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md)
- [欄位顯示教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#19)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#19)
- [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/MyPad-PCPS-Guide-1.0.16.zip)
- [藍色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/MyPad-PCPS-Install-Slides-Blue-1.0.16.zip)
- [綠色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/MyPad-PCPS-Install-Slides-Forest-1.0.16.zip)
- [正式版校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.16/SHA256SUMS.txt)
- [測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md)
- [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md)
- [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.16-publication.json)
- [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.16-validation.json)

雙配色簡報各 46 頁，第 19 頁示範功能表，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫，第 43 頁介紹四種基本版面，第 44 頁示範地圖貼文，第 45 頁示範 AI 助教。請先完整解壓縮離線包，再開啟 index.html。登入及外部下載仍需網路。

## 已經在使用 MyPad 的老師

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

請認明「板橋國小 MyPad」，兩套 Windows 產品的安裝程式、資料與更新來源各自獨立。

## 本次確認範圍

228 項自動化測試通過，零失敗。桌面與手機共 8 組畫面實測中，10 個可見圖示的中心線偏差均為 0 像素。桌面文字起點一致，放大字體到 150% 仍對齊，長標題可換行。

核對 Windows 封裝中的 151 個程式檔案及專用 Drive 設定。先驗證 v1.0.15 安裝檔的 SHA-256，再用解出的舊版程式開啟隔離測試資料，接著用 v1.0.16 連續啟動兩次。課程、貼文、名單、附件內容、登入狀態、擁有者與 HTTPS 憑證均保留。未在教師正式電腦執行安裝或重新登入。

學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。未使用付費模型或真人 ChatGPT、Gemini 帳號測試。Windows 安裝程式未加 Authenticode 簽章，MyPad-Update.json 使用本產品的獨立簽章。

安裝檔 `MyPad-PCPS-Setup-1.0.16-x64.exe` 共 147677517 bytes，SHA-256 為 `e95f667e29177d06c91187ffb4b1fe0f88ac838d723e7e5535abbed5f3782de4`。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
