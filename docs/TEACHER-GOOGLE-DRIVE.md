# 教師 Google Drive 教材與 ZIP 備份

[完整離線部署包（含 Windows 安裝程式）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Offline-v1.0.37.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Offline-v1.0.37.zip.sha256) · [協同教師與 Google 授權說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)

## 電子白板畫筆

教師在看板功能表旁按「畫筆」，從下方選擇畫筆、螢光筆、步驟、箭頭或圖章。點一下放一個編號，拖曳可畫箭頭。六款圖章可重複蓋印。

iPad 可用 Apple Pencil。開啟「只用觸控筆書寫」後用手指捲動。授課教師可設定協同教師畫記與學生顯示。學生只能觀看，前景看板通常數秒內更新。

等候顯示「已儲存」再換頁。完整備份與課程 ZIP 都包含筆跡。暫時隱藏不會刪除，舊備份沒有筆跡仍可匯入。

### 課堂示範

1. 在功能表旁按「畫筆」。下方可選畫筆、螢光筆、顏色、粗細或橡皮擦。用「移動」捲動，按「完成」收起工具列。
2. 選「步驟」，每點一下自動加 1。需要重新編號時可從 1 開始。「箭頭」可單點或從起點拖至目標。選「蓋章」後點選好寶寶、冠軍、皇冠、太棒了、加油或創意，再點牆面。
3. iPad 使用 Safari。開啟畫筆設定的「只用觸控筆書寫」，用 Apple Pencil 畫記，手指移動。未開啟時可用手指或滑鼠。
4. 授課教師可在畫筆設定切換「允許協同教師畫記」及「學生端同步顯示」，兩項預設開啟。學生只有檢視權。每次放筆後自動儲存，學生端依看板重新整理頻率同步，前景通常約 3 秒，實際依網路而定。
5. 「此裝置顯示筆跡」只影響自己的畫面。可復原、重做，或確認後清除全部。每板上限 800 筆、24,000 個座標點及序列化資料 55 萬字元，先達者為準。
6. 等「已儲存」再切換看板或關閉。若提示未儲存，請連線後重試。兩位教師同時改動時，先寫入的內容保留，另一端會提示重新畫記。
7. 筆跡隨看板保存。課程 ZIP 可攜帶筆跡、編號與設定，匯入後會重新對應欄位及貼文。隱藏筆跡也會進入教師匯出檔，分享前請先核對內容。舊版備份可正常開啟。

## 影音貼文與看板容量

新增貼文時按「影音檔案」，選擇 MP4（建議 H.264／AAC）或 MP3，先預覽再發佈。按播放後可快轉、調速及全螢幕播放。

影音單檔最多 1 GB，每個看板共用 3 GB。教師可在「功能開關」查看容量、整理未引用的檔案或取消未完成的上傳。

預設允許教師上傳。學生上傳及下載須分別開啟，仍依原有分組及投稿權限。下載開關僅管理下載按鈕，無法防止錄製。

每篇附件合計最多 1 GB，非影音單檔維持 100 MB。1 GB 以 1,024³ 位元組計算。附件、背景、回收區和上傳預留共用看板額度。達 80% 及 90% 時提示，超額不接受新檔，既有資料保留。可按容量排序，確認後釋放未引用項目。釋放只取消看板引用，不會清除歷史備份、共用的原始檔或直接回收電腦及雲端硬碟空間。

搬移教材請匯出課程 ZIP，匯入時會檢查檔案大小及摘要，重建影音關聯和權限。舊課程未設定影音權限時，學生上傳和下載預設關閉。請保留原始檔，確認新看板能播放後再交接。課程分享包僅供教學交流，請勿公開含個資的檔案。

首次使用建議先試播一段短片。不同裝置可解碼的影片格式不同。若遇播放問題，請改用 H.264 影像與 AAC 音訊的 MP4，音訊可單獨使用 MP3。

需要完整保留班級與互動時請用啟動程式的完整備份 ZIP。

## 看板與啟動程式的更新入口

看板和「我的看板」不再提供軟體更新。請在授課電腦開啟 Windows 啟動程式。

選「軟體更新」並按「檢查更新」，下載完成後請等下課再安裝。

更新時會核對檔案完整性。連線失敗請稍後重試，原有課程和附件保留。


## iPad 掃碼直達指定看板

老師開啟要上課的看板，從「功能與設定」開啟班級 QR 碼，投影或下載圖片、PDF。

學生用 iPad 相機掃碼，在 Safari 以新北市教育帳號登入。第一次加入，請輸入該看板的六位數班級代碼。已加入的學生會直接看到看板。

從一般入口登入仍會看到「我的看板」。要改上其他課程，請回到「我的看板」選課。教師主機換網卡或 IP 後，請重新分享看板 QR 碼。

## 欄寬隨欄名自動調整

在「欄位」版面，開啟「看板外觀」，選「標準」（230 px）或「寬」（340 px）作為基本欄寬。短欄名維持設定的寬度。

在欄名旁按「⋯」選「修改名稱」。試把「提問」改成「結構化提示詞」。只有放不下文字的欄位會加寬，標題、貼文數與選單維持一行。改短後會回復原寬。

左右滑動、按底部箭頭或使用 Page Up 和 Page Down。放大看板後仍依各欄實際位置移動，超過畫面寬度的欄位會分段捲動。長貼文和分組提示不會撐寬欄位。

## 核對協同看板與授權 Google Drive

在「我的看板」開啟課程，選「功能表 → 班級與資料 → 協同教師」。在名單和新增或移除的確認視窗中核對「目前看板」及教師帳號，再按確認。

在教師電腦開啟「資料與備份」。首次使用請先選「新北教師登入」，舊教室請先選「前往舊帳號轉換」並核對原授課教師。完成後按「授權 Google Drive」，在瀏覽器選擇存放教材的 Google 帳號。

等待中可取消授權，讀取失敗可按「重新讀取」。連接後即可匯入或匯出備份 ZIP。全機還原只限教學空間擁有者在原主機操作。

適用 板橋國小 MyPad v1.0.22（2026-12-14）。[Google Drive 操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md) · [霧藍版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28) · [墨綠版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)

以下為歷史驗收，與本次模擬授權測試分開記錄。2026-12-10 適用板橋國小版 v1.0.0。校方專案已完成教師真人授權、Google 文件轉 PDF、一般 PDF 匯入及 Drive ZIP 備份下載還原驗收，詳見 [VALIDATION](VALIDATION.md)。

## 教師免填設定的使用方式

MyPad 仍以新北教育帳號登入，課程與教材保存在教師電腦。Google Drive 是教師可以另外連接的教材與備份功能，不代替 MyPad 登入。老師不用建立 Google Cloud 專案、下載 JSON、設定 Firebase、GitHub 或 DNS；維護者事先完成桌面 OAuth 用戶端與對外發布設定，隨 Windows 安裝包提供。

1. 先在親師生平台登入並開通／進入 Google 服務，確認瀏覽器已登入自己的教育 Google 帳號。
2. 在**安裝 MyPad 的教師電腦**，用新北帳號登入「我的看板」，首次可按首頁的「授權我的 Google Drive」，也可以在 Windows 管理視窗的「資料與備份」按「授權 Google Drive」。
3. Google 官方頁面由本人確認帳號及允許；完成後關閉該分頁，回到 MyPad。程式以已驗證的 Email 提示 Google 使用既有帳號，不強制再選帳號；實際顯示仍由 Google 決定。
4. 面板與頁首會顯示 Google 回傳的姓名、完整 Email，請確認是要存放教材與備份的帳號。

有效授權會加密保存在教師電腦，重整、關閉或重新啟動 MyPad 後繼續使用；首頁不再顯示首次授權提示，ZIP 備份沿用有效授權。選取新教材時，Google 桌面 Picker 仍要求檔案授權確認，不代表原授權遺失。更換帳號、授權失效／被撤銷、學校政策要求或換機時，也可能需要再次允許。登入時不自動上傳課程，也不強制老師開啟 Drive 功能。

瀏覽器已登入 Google，只能減少重新輸入帳密的步驟，仍須授權。新北 OpenID 不會提供 Google Drive 權杖；MyPad 不讀取 Google 瀏覽器 cookie，也不把新北帳號自行補成 `@apps.ntpc.edu.tw`。

## 匯入教材

1. 選擇課程，開啟新增或編輯貼文。
2. 按「Drive 教材」→「在 Google 選取教材」，在 Google 官方選檔頁授權並選擇檔案。
3. 回到 MyPad，對教材按「加入這篇貼文」。
4. 看到「已加入」後按「返回」，確認貼文與附件，再按「發布」。

每次最多選 10 個檔案。一般檔案每份上限 100 MB；Google 文件、簡報、試算表與繪圖匯出為 PDF，受 Google 匯出 10 MB 上限限制。資料夾、捷徑或禁止下載的文件不能直接匯入。保留既有貼文對附件數量、總量與格式的限制。

匯入的是本機副本。之後 Drive 原檔更改不會自動更新教材；需要更新時重新選取並匯入。學生憑課程權限閱讀本機附件，不必連接 Google。移除 Drive 連接不會刪除已匯入附件。

## Google Drive 完整教材備份 ZIP

### 從 Windows 管理視窗授權

1. 在教師電腦開啟 MyPad 的「資料與備份」，找到最上方的「Google Drive 備份」。若尚未建立教學空間，請先按「新北教師登入」完成首次登入。舊帳號請先完成轉換。
2. 按「授權 Google Drive」，在預設瀏覽器的 Google 官方頁面確認帳號並允許。若關閉授權分頁或選錯帳號，可回到管理視窗按「取消授權流程」再重試。
3. 回到「資料與備份」，確認顯示「已連接」和正確的 Google 信箱，就可以直接按「從 Google Drive 匯入備份 ZIP」或「匯出備份 ZIP 到 Google Drive」。要換帳號請按「重新授權 Google Drive」。

Windows 管理視窗與本機教學空間擁有者的「我的看板」及「Google Drive 教材與備份」共用有效的授權。先前已連接就不必重複授權。桌面管理視窗可直接操作完整備份，使用共用電腦時請保護自己的 Windows 帳戶。

### 匯出

1. 按「匯出備份 ZIP 到 Google Drive」，保持 MyPad 開啟。
2. 備份會存入「我的雲端硬碟 → MyPad」。檔名按臺灣日期編號，例如 2026 年 12 月 13 日依序為 `MyPad-20261213-1.zip`、`MyPad-20261213-2.zip`、`MyPad-20261213-3.zip`。新的一天從 `-1` 開始。每次新增檔案，不覆寫舊檔。
3. 顯示「雲端大小及 SHA-256 核對一致」後，桌面可按「開啟 MyPad 資料夾」。在看板也可按「開啟已驗證的 ZIP 備份」。

程式會重用該帳號根目錄下由 MyPad 標記、可寫入且未共用的 MyPad 資料夾。兩版沿用各自的 Google 授權，只能看見已獲授權的檔案。若既有同名資料夾未授權給目前版本、已改名或已共用，會另外建立私人的 MyPad 資料夾。原有備份不會自動移動或刪除。

### 匯入

1. 按「從 Google Drive 匯入備份 ZIP」。清單依建立時間由新到舊排列，可核對檔名、時間和大小。若是自行上傳的完整備份或找不到舊檔，按「在 Google Drive 選取其他 ZIP」，用目前的帳號選擇自己擁有的完整備份。
2. 按「匯入並檢查」。MyPad 會下載至暫存區，核對檔案大小、校驗值、ZIP 結構、資料庫及附件。檢查通過後會顯示桌面確認視窗。此時仍可按「取消」，保留原有資料。
3. 先請學生停止操作，核對看板、貼文及附件數量，再按「還原並重新啟動」。這會**取代全部看板**，目前資料會另存保留。重新啟動後請重新登入，需要使用 Drive 時再授權。

完整 ZIP 內含全部課程、貼文、留言、表情、名單、附件、背景與帳號對應，不含登入工作階段或 Google 權杖。授權 Google Drive 不會取得整機備份權限。協同教師請用單一課程的分享或匯入功能，請勿將完整備份作為貼文附件。電腦上已有完整 ZIP 時，也可從管理程式「資料與備份」直接匯入。

中斷、空間不足、授權失效或校驗不符均不顯示成功。關閉程式中斷的工作，重開後可重試。Google 端若已產生檔案但回覆失敗，該檔案可能仍存在，不能把它當成已驗證備份。

Google 未提供 SHA-256 時，程式會讀回雲端 ZIP 串流核對，因此可能多花一次下載的流量與時間；不把「上傳請求完成」當成完整性驗證。

## 帳號顯示與權限

頁首顯示官方新北姓名／Email，以及已授權的 `Google Drive：完整信箱`。Google 教材帳號可以不同於新北 Email，兩者會清楚標示。移除本機連接後不再顯示該 Google 帳號。

授課與協同權限仍依原本 MyPad 主體 ID 判定。連接、更換或移除 Google 帳號，不改寫 owner、作者、學生、組別或協同教師識別；不依同名或 Email 合併身分。

## 資訊組與維護者

- 一般教師不填設定。維護者使用 **Desktop / installed application** OAuth 用戶端，啟用所需 Google 服務並處理應用程式對外發布與學校存取政策。
- 發布者只需統一完成一次正式用戶端、OAuth 對外發布及適用的驗證；資訊組派送同一安裝包。一般教師不需要進 Google Cloud、不需要新增測試帳號、不需要提供用戶端 JSON。發布者若仍停在 Testing，就尚未完成這項分送條件，不能轉嫁成每位老師的設定工作。
- 設定放於被 Git 忽略的 `resources/drive-desktop.json`，只允許 `installed` 桌面設定。`npm run pack/dist` 先檢查，再隨安裝包複製到 resources。不可放網頁用戶端密鑰、教師 JSON、access token、refresh token 或資料庫。
- 原生桌面用戶端是公開用戶端，分送中的識別設定不構成保密邊界。使用系統瀏覽器、PKCE S256、單次 state、127.0.0.1 短期隨機連接埠；不經作者 GitHub。
- 授權只要求 `drive.file`，只處理教師選取或 MyPad 建立的檔案。Google 桌面 Picker 必須同時帶 `trigger_onepick=true` 及 `prompt=consent`，回傳選取 ID；不能把其他 OAuth scopes 混入選檔請求。明確更換帳號才加上 `select_account`。
- Windows safeStorage 加密教師權杖，瀏覽器不接收 Google 權杖。完整 ZIP 會清除 records。解除本機連接只清除本機記錄，不更改 Google 的其他應用程式授權，也不刪除 Drive 檔案。
- 學校管理員的第三方應用程式政策仍有效。若 Google 顯示僅限測試使用者或學校封鎖，不能要求一般教師自行建專案來宣稱「免設定」完成；應先由維護者／學校管理員處理，再驗收。

官方依據：[Google 桌面 OAuth](https://developers.google.com/identity/protocols/oauth2/native-app)、[桌面與行動 Picker](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker)、[Drive 權限範圍](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)、[Google 文件匯出](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export)。

登入與授權是兩件事：親師生平台協助取得 Google 工作階段，MyPad 仍需自己的 Drive 授權。不得把新北 OpenID 當成 Google 存取權杖，也不能省略首次本人同意。參閱 [Google 登入與授權說明](https://developers.google.com/identity/oauth2/web/guides/migration-to-gis)及[正式發布資格](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)。

## 新專案移轉與驗收

桌面授權與完整備份可在建置後執行 `node tools/desktop-drive-smoke.mjs` 驗證。這項測試使用隔離的 Windows 管理視窗、暫存資料庫和模擬的 Google 回應，檢查取消與重試、切換帳號時拒絕授權、同日兩份 ZIP、選取舊檔、取消及確認還原。這項測試未使用真人 Google 帳號。

新北身分與課程權限不變。原版 Google 授權不能轉成學校版授權，教師需本人重新允許。drive.file 是每個用戶端各自取得的檔案權限；舊教材須重新選取，或先下載備份再匯入。原版公開分享從原版停止，不承諾新用戶端能直接撤銷。

學校專案、教師實際授權、教材下載與 ZIP 還原各自驗收，結果見 [VALIDATION](VALIDATION.md)；不引用上游 106 項或舊 17 MB ZIP 結果作為本校新專案證據。

## 課程簡報分享

教師確認後可將所選教材 PPTX、PDF 與附件 ZIP 上傳自己的 Drive；只有分享 ZIP 開放連結，資料庫與整機備份不公開。停止分享後保留私人檔案，已下載副本不能收回。詳見 [課程簡報](COURSE-PRESENTATIONS.md)。
