# 線上更新與原機復原｜v1.0.22

在 Windows 管理視窗開啟「資料與備份」，按「授權 Google Drive」。完成後核對信箱，可直接匯出或匯入完整備份 ZIP。桌面與「我的看板」共用有效授權。

備份存入「我的雲端硬碟 → MyPad」，依臺灣日期從 MyPad-20261214-1.zip、MyPad-20261214-2.zip 依序新增，每天從 -1 開始。請等大小與 SHA-256 核對完成。

匯入時可從清單選擇，或按「在 Google Drive 選取其他 ZIP」。檢查通過後仍須確認。還原會取代全部看板，原資料另存保留，取消則維持原狀。還原後請重新登入及授權 Drive。

[Google Drive 操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md) · [霧藍版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28) · [墨綠版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)

在「設定」→「看板工具」→「AI 助教」選「欄位與貼文」，輸入欄位數、貼文總篇數及教學需求。也可選「只建欄位」或「只寫貼文」。免金鑰練習可選「匯入」→「欄位與貼文範例」→「預覽貼文」。先改欄名、調整貼文歸屬，再按「確認發布」或「確認建立」。

使用 ChatGPT 或 Gemini 網頁可先複製提示詞，再匯入 JSON。直接生成需自備模型 API 金鑰，可能產生費用。請勿輸入學生個資。外部串接預設先送審，看板金鑰限七天，可隨時撤銷，請勿貼入 AI 對話。

[AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [藍色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [綠色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#45)

在「看板外觀」的「版面配置」選「地圖」。左側清單依欄位顯示貼文與縮圖。點清單會移到對應圖釘，點圖釘也會選取貼文。手機可從左下角展開清單。未設定地點的貼文集中在下方「未定位」區。

放大看路名、學校與地標。點空白處或拖放彩色圖釘選地點，選名稱會保留原落點。請用公共場所練習，避免分享住家位置。「街道」會連線載入圖資，按「查附近門牌」才會把約略座標送到 Photon。關閉「街道」仍可用內建地圖及自訂名稱。

[地圖貼文教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md) · [霧藍版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#44) · [墨綠版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#44)

變更設定、發布貼文、留言或按讚時，看板上方不再出現白色長條，貼文位置也不會被往下推。一般結果仍可用螢幕閱讀器聽取。操作失敗或需要手動處理時，請查看左下角的提示。按「×」即可關閉。

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

[新版欄位操作](SECTION-VISIBILITY.md) · [完整交付清單](FINAL-DELIVERY-v1.0.22.md) · [本版驗證](releases/v1.0.22-validation.json)

## 教師操作

1. 首次安裝學校版 v1.0.0 會建立獨立環境；原版資料透過 ZIP 移轉，不覆蓋原版安裝。學校版後續一般更新不勾選「重設」。
2. 之後從桌面管理視窗「軟體更新」按「檢查更新」，有新版時按「下載新版」。這兩步可以在上課時進行。
3. 上課結束後按「結束授課並更新」，確認才停止新請求，等待既有投稿、教材與分享工作完成。未完成會取消這次更新，恢復服務。
4. 安裝器在替換舊程式前建立並核對本機復原點。磁碟空間、權限或程序占用導致備份失敗時停止，原程式與資料保留。
5. 成功後重新開啟管理視窗，回到原網址授課。其他使用者仍在授課時，安裝器會拒絕更新；全機安裝可能需要 Windows 管理員確認。

沒有背景強制安裝、退出時自動安裝或定時重新啟動。網路不通時仍能使用原課程。尚未按更新前，老師可繼續授課；關閉程式後下次按「檢查更新」，完整且符合最新正式清單的快取會重新校驗後沿用，否則重新下載。自訂 `--user-data-dir` 不提供線上一鍵安裝，資訊組應另存該目錄並手動更新。

## 更新前備份

桌面「軟體更新 → 開啟更新前備份」。預設位置：`%APPDATA%\PCPS MyPad\update-backups\時間-隨機碼`。每份包含原機 `data/`、`tls/`、`Local State`，若有學校外部 PEM 也會保存；`COMPLETE.json` 記錄逐檔 SHA-256，只有該檔存在才代表備份完整。全機更新也逐一備份其他已登錄 Windows 使用者的產品資料。

這是含私人授權資料的**同機復原點**，不是可分享的課程 ZIP，不能放到公開 Drive。Windows 加密授權只適用原 Windows 使用者；搬移課程仍使用整機 ZIP 或教師課程 ZIP。復原點不自動刪除，應由資訊組定期評估磁碟空間。重設與解除安裝會刪除內部復原點，外部 ZIP／Drive 備份不受影響。

復原需先完全結束 MyPad，由資訊組核對 COMPLETE.json 及每個檔案雜湊，另存目前資料，再將同一 Windows 使用者的備份項目復原至原位置。不提供自動降版或無條件覆寫。不要使用原版或較舊安裝器進行降版；先由資訊組核對產品及資料相容性。

## 維護與發布

- 正式來源：`https://github.com/coollinyoung/pcps-mypad-standalone/releases/latest/download/MyPad-Update.json`。只查詢公開版本，不上傳教師帳號、課程或備份；GitHub 仍可見一般連線資訊。
- `src/desktop/online-update.cjs` 驗證固定 Ed25519 公鑰、產品、x64、正式版本、固定倉庫網址、大小與 SHA-256。HTTP 降級、異常轉址、較舊版本、簽章錯誤及不完整下載都不安裝。
- `update-runner.ps1` 先寫入本次啟動確認；桌面收到相符 PID 才結束服務，無回應時保留原服務。然後等原程序正常結束，再次核對安裝檔後執行 NSIS；不強制結束程序。`installer.nsh` 在舊移除器之前備份，備份失敗回傳 44；仍使用中回傳 43；清理失敗 42。
- `src/server/maintenance.mjs` 追蹤回應與非同步處理，更新前先擋新請求，既有工作未結束不得關閉資料庫。
- **保管簽章私鑰**：`resources/update-signing-private.pem` 已忽略，不能提交 Git、打包或顯示內容。應由維護者離線備份；不可每次發布重新產生。遺失後舊程式不能信任新金鑰，需要另外規劃人工安裝的金鑰轉換版本。公鑰 `src/desktop/update-public.pem` 隨程式與 Git 發布。
- 建置 EXE 後執行 `node tools/sign-update.mjs`，再產生資訊組／離線包、校驗碼，最後發布。Release 需包含 MyPad-Update.json；不能覆寫已公開版本或先發布清單再替換安裝檔。
- 更新清單簽章不是 Windows Authenticode；不能宣稱安裝器已取得 Windows 程式碼簽章。

詳見 [驗收紀錄](VALIDATION.md)、[安裝資料政策](INSTALL-LIFECYCLE.md)。只適用本機版，不更新雲端 MyPad。

## 安裝檔位置與失敗診斷

預設更新資料夾為 %APPDATA%/PCPS MyPad/updates，不是 Windows 的「下載」。每次下載使用 download-隨機字串/MyPad-Setup.exe；在桌面更新頁按「開啟下載資料夾」，完成下載時會選取該檔。重新檢查更新會重驗原簽章、大小及 SHA-256，只有與目前新版一致的完整檔案才沿用。

本版使用 Start-Process 啟動獨立 worker，收到相符 PID 後才結束授課。worker 於下載子資料夾寫入 update-install-log.json，記錄等待結束、校驗、安裝及重新開啟；主資料夾 update-result.json 記錄版本、安裝退出碼與失敗階段，不記錄課程或權杖。

早期版本以 attached 子程序加 unref 的方式啟動，舊 MyPad 結束時 worker 也會停止。先前把中斷歸因於測試宿主並改成分段執行，只證明安裝器及資料保存，未證明完整自動接續；該說法已在前次安裝接續修正的驗收中更正。參考 [Node.js 子程序說明](https://nodejs.org/api/child_process.html#optionsdetached)與 [Microsoft Start-Process](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/start-process)。
