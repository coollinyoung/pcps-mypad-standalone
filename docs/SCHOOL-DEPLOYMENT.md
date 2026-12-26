# 資訊組統一派送｜新北專用版

## v1.0.70　取消等待

開板前若在等待 DNS 更新，按「取消等待」可停止本次啟動。一小時後或重開程式都不會自行重試。要繼續時，請核對網卡並按「啟動並開啟我的看板」，首次使用請按「啟動並登入」。

已送出的 DNS 更新不會撤回。網路暫時失敗仍會自動重試。若看板已在運作，取消檢查會保留課堂連線、邀請與憑證續期。若畫面提示無法儲存停止設定，請先檢查磁碟空間及寫入權限，重開程式可能會再試。

v1.0.69 起，在「教學空間 → 教室網卡」選擇學生能連到的實體網卡，按「啟動並開啟我的看板」。首次使用按「啟動並登入」。網卡下方會顯示進度和已等待秒數。驗證成功後，iPad 用 Safari 掃本次班級 QR 碼，以新北市教育帳號登入，免安裝憑證。重開後請重掃。詳見[校內 HTTPS 操作指南](HTTPS.md)。

跨網段須允許校內 DNS、路由及 TCP 43120。啟用校內專屬網址後，共用服務會核對隨機主機識別及權杖，將隨機子網域與所選校內 IPv4 登記在 dynv6 公開 DNS。Let’s Encrypt 簽發的憑證名稱會公開。此流程不傳送師生帳號、作品或教材。主機金鑰和私鑰加密留在 Windows，不隨課程 ZIP 搬移。停用會停止專屬連線及續期，已公開的記錄可能保留。

## 教師管理學生貼文與討論

授課教師與協同教師可按學生貼文上方的垃圾桶，或展開留言，按姓名旁的「刪除留言」或「刪除回覆」。請先核對作者和內容，再按確認視窗中的刪除按鈕。

貼文移到原作者的回收區，只有原作者能還原，附件和討論會保留。刪除單則留言會保留下方的回覆。老師與原留言者可在「已刪留言」還原，仍須符合活動時間設定。

學生只能刪除自己的內容。老師不能代改學生的文字，也不能刪除另一位老師的貼文。學生檢視維持唯讀。

[刪除與還原操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md)


在「設定」→「看板工具」→「AI 助教」選「欄位與貼文」，輸入欄位數、貼文總篇數及教學需求。也可選「只建欄位」或「只寫貼文」。免金鑰練習可選「匯入」→「欄位與貼文範例」→「預覽貼文」。先改欄名、調整貼文歸屬，再按「確認發布」或「確認建立」。

使用 ChatGPT 或 Gemini 網頁可先複製提示詞，再匯入 JSON。直接生成需自備模型 API 金鑰，可能產生費用。請勿輸入學生個資。外部串接預設先送審，看板金鑰限七天，可隨時撤銷，請勿貼入 AI 對話。

[AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [藍色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [綠色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#45)

在「看板外觀」的「版面配置」選「地圖」。左側清單依欄位顯示貼文與縮圖。點清單會移到對應圖釘，點圖釘也會選取貼文。手機可從左下角展開清單。未設定地點的貼文集中在下方「未定位」區。

放大看路名、學校與地標。點空白處或拖放彩色圖釘選地點，選名稱會保留原落點。請用公共場所練習，避免分享住家位置。「街道」會連線載入圖資，按「查附近門牌」才會把約略座標送到 Photon。關閉「街道」仍可用內建地圖及自訂名稱。

[地圖貼文教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md) · [霧藍版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#44) · [墨綠版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#44)

目前派送使用 v1.0.22，已加入桌面 Google Drive 授權與 ZIP 匯入、匯出，沿用更新下載校驗、備份與安裝接續。歷史文件修訂紀錄不代表本次重新真人驗收；本版派送包已包含同版文件。

## v1.0.22：保留資料的線上更新

請先閱讀 [HTTPS 指南](HTTPS.md)。師生一律使用專屬網址，免安裝根憑證。

學校版 v1.0.0 已完成本機目前使用者的實際安裝、同版重裝、自動備份與移除測試；校方派送系統、所有使用者模式及第二台實體 Windows 尚未驗收。本機測試不等於全校派送通過。

只派送一致版本的 EXE，不派送教師資料庫、登入狀態或憑證。學校版固定使用 `tw.pcps.mypad.standalone` 與 `%APPDATA%\PCPS MyPad`，不要派送到原版產品目錄。

NSIS 支援以下參數，已核對本專案 electron-builder 範本：

```powershell
& '.\MyPad-PCPS-Setup-1.0.22-x64.exe' /S /allusers
```

以系統管理員或 SYSTEM 執行，`/S` 大寫。安裝結束不啟動 MyPad，不在 SYSTEM 帳號建立教師資料。教師日後點桌面捷徑，先在「HTTPS 連線」由本人核對並信任憑證，再完成新北官方驗證。

也可用 [Deploy-MyPad.ps1](../tools/Deploy-MyPad.ps1)，提供安裝檔及實際 SHA-256。使用中時腳本停止派送，避免中斷授課；請安排維護時段、先備份並結束程式。

```powershell
.\tools\Deploy-MyPad.ps1 -InstallerPath '.\MyPad-PCPS-Setup-1.0.22-x64.exe' -ExpectedSha256 'SHA256SUMS.txt 中安裝檔的64位校驗值'
```

腳本不修改防火牆。資訊組用既有 GPO／MDM 原則建立僅限授課網段的 TCP 43120 入站規則，不開放公網。Wi-Fi 必須允許裝置互連。安裝檔未簽章，須符合校方軟體信任政策。

資料位於 `%APPDATA%\PCPS MyPad\data`。全機安裝共用程式，各 Windows 使用者獨立保存；相同 Windows 帳號共用教學空間。每台主機同時提供一份預設 43120 服務；不能為另一位使用者啟動而強制結束授課服務。

本學校版一般安裝、同版重裝及更新保留課程、附件、登入設定與 HTTPS 憑證；更新前自動備份。只有明確選擇「重設」或解除安裝才清除本機資料及內部備份。外部 ZIP 與 Drive 備份不刪除。 全機更新先備份已登錄使用者資料；所有 MyPad 都必須先結束。詳見 [線上更新](ONLINE-UPDATE.md)。

清理失敗回傳非零結束碼，不可當作派送成功。路徑含 junction／符號連結、權限不足或檔案被占用時先處理再重試；重新導向 AppData、漫遊設定檔及自訂測試目錄需另行核對。自行匯出的外部 ZIP 與 Drive 備份不受影響。

## 同一服務供多位教師使用

同一主機服務可讓不同新北已驗證教師登入，各自建立自己的看板；登入不會自動取得其他教師課程管理權。協同教師需先加入再授權；各看板擁有者可分別匯出完整課程 ZIP，接手教師匯入為新看板。詳見[課程轉移](TEACHER-COURSE-TRANSFER.md)。

這是同一 SQLite 服務中的應用程式權限隔離，不是防止本機管理員讀取磁碟的加密隔離。整機備份仍由教學空間擁有者操作；不同 Windows 使用者的 AppData 仍各自獨立。

## 派送包內容

[下載資訊組派送 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-IT-Deployment-1.0.22.zip)，解壓縮後先讀「先讀我.html」。包含同版 EXE、tools/Deploy-MyPad.ps1、安裝／派送／轉換／驗證及內部 SHA256SUMS.txt。Release 外層 SHA256SUMS.txt 另列整個 ZIP 校驗碼。

先在一台校內測試電腦執行，再以教師 Windows 帳號開啟、完成官方驗證，並從另一台學生裝置加入及投稿。實際校內驗收通過後再擴大派送；不要把使用者資料目錄一併派送。

## HTTPS 憑證派送

安裝檔不包含共用根憑證或私鑰；每個教師使用者資料目錄首次啟動自行產生 CA。教師匯出 `.cer` 後，資訊組核對指紋，再依校方政策派送該主機的公開根憑證至授課裝置；不要複製 TLS 私鑰或教師 userData。

一般更新及同版重裝保留原根憑證；明確重設或換機才更換，屆時須更新學生信任。解除安裝只移除目前執行使用者中已記錄的同一根；其他使用者、GPO 與手機的信任需另外移除。先依 [HTTPS 指南](HTTPS.md) 在一台師生裝置驗收，再擴大派送。派送腳本不自動修改憑證信任。
