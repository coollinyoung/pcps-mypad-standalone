# 板橋國小 MyPad v1.0.19｜最終交付清單

2026-12-14

## 貼文一鍵置頂與移動

有管理權限的老師可按貼文右上角的圖釘置頂，再按一次即可解除。學生可看到置頂標記。

在「欄位」版面拖曳貼文左上角的把手，可調整同一區內的順序或跨欄移動。也能聚焦把手後按上下鍵排序、左右鍵換欄，或在「⋯」選「移動貼文…」。移到另一欄時仍會置頂。若要排進一般貼文，請先解除置頂。

欄位和表格各欄置頂，電子牆將各欄的置頂貼文集中排在前面。時間軸各欄先列出置頂貼文，其餘依建立時間排列。地圖調整清單順序，保留地點座標。置頂不會改變隱藏、排程或審核規則。

[完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-Guide-1.0.19.zip) · [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.19.md) · [發布後公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.19-publication.json)

## AI 助教建立欄位與貼文

在「設定」→「看板工具」→「AI 助教」選「欄位與貼文」，輸入欄位數、貼文總篇數及教學需求。也可選「只建欄位」或「只寫貼文」。

免金鑰練習可選「匯入」→「欄位與貼文範例」→「預覽貼文」。先改欄名、調整貼文歸屬，再按「確認發布」或「確認建立」。

同名可見欄位會沿用，隱藏欄位受保護。每批最多 20 篇，每個看板合計最多 50 欄。復原時貼文移至回收桶，只封存本批新建且未被修改、沒有其他貼文的欄位。

[AI 助教操作與 API 串接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [藍色示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [綠色示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#45)

## Google Drive 桌面備份

在 Windows 管理視窗開啟「資料與備份」，按「授權 Google Drive」。完成後核對信箱，可直接匯出或匯入完整備份 ZIP。桌面與「我的看板」共用有效授權。

備份存入「我的雲端硬碟 → MyPad」，依臺灣日期從 MyPad-20261214-1.zip、MyPad-20261214-2.zip 依序新增，每天從 -1 開始。請等大小與 SHA-256 核對完成。

匯入時可從清單選擇，或按「在 Google Drive 選取其他 ZIP」。檢查通過後仍須確認。還原會取代全部看板，原資料另存保留，取消則維持原狀。還原後請重新登入及授權 Drive。

[Google Drive 操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md) · [霧藍版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28) · [墨綠版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)

## 下載與教學

- [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [地圖貼文](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md)

- [五種版面教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md)

- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [正式發布](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.19)
- [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-Setup-1.0.19-x64.exe)
- [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-IT-Deployment-1.0.19.zip)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [110 款背景圖庫教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md)
- [貼文排程與看板外觀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md)
- [欄位顯示教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)
- [完整離線說明包（正式版）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-Guide-1.0.19.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/SHA256SUMS.txt) · [文件下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.19-publication.json)
- [藍色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-Install-Slides-Blue-1.0.19.zip)
- [綠色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/MyPad-PCPS-Install-Slides-Forest-1.0.19.zip)
- [正式版校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.19/SHA256SUMS.txt)
- [測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md)
- [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md)
- [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.19-publication.json)
- [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.19-validation.json)

雙配色簡報各 46 頁，第 19 頁示範功能表，第 28、29 頁說明 Drive 授權、匯出及還原，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫，第 43 頁介紹四種基本版面，第 44 頁示範地圖貼文，第 45 頁示範 AI 助教。請先完整解壓縮離線包，再開啟 index.html。登入及外部下載仍需網路。

## 已經在使用 MyPad 的老師

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

請認明「板橋國小 MyPad」，兩套 Windows 產品的安裝程式、資料與更新來源各自獨立。

## 本次確認範圍

245 項自動化測試通過，零失敗。核對 154 個封裝檔案，從新版 EXE 解出的程式與建置結果一致。

在隔離資料夾以 v1.0.18 啟動，升級至 v1.0.19 再重新啟動，核對虛構課程、會員、附件位元組、登入工作階段、擁有者與 HTTPS 憑證一致。

以安裝檔解出的正式程式和虛構教師測試圖釘切換、多篇置頂排序、跨欄移動、重新載入及 390 像素窄螢幕，均通過。未在正式課程新增測試貼文。未執行 Windows 安裝精靈，EXE 未加 Windows 程式碼簽章，線上更新清單另有簽章。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

MyPad-PCPS-Setup-1.0.19-x64.exe
SHA-256 `9a04cbd16bb03d2c1fee0e5bd799b239fc9ff7caa2102e8f0939a7c7e0c9a8a4`
