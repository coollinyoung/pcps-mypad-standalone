# 新北登入診斷｜板橋國小版

目前使用服務端 HttpOnly Cookie 與每次請求專用綁定，保留官方簽章、state、nonce、return_to 及一次性檢查。先讀 [HTTPS](HTTPS.md)，本校實測見 [VALIDATION](VALIDATION.md)。

上游曾出現約 10 秒內 NTPC-H03，官方驗證成功但交接證明不一致；不能一概歸因於重複點擊或逾時。[歷史演進](https://github.com/coollinyoung/mypad-standalone/tree/a333610a725055ec36e96a58488eefdfc1ce7d4b/docs/LOGIN-DIAGNOSTICS.md)。

## v1.0.2 首次設定的成功判讀

文件修訂 1（2026-12-11）補入[本台真人驗收](releases/v1.0.2-first-setup.md)。新的正式資料目錄初始只有 `service-start`、`ownerReady=false`，並非已發生登入失敗。完成設定後，最後一次流程出現 `handoff-accepted`、`owner-created` 與 `session-created`，且 `ownerReady=true`；桌面及 Chrome 均顯示教師，首頁重新整理後同一看板仍在。HTTPS 頁面顯示已信任，Windows 信任清單及連線驗證也已交叉核對。

舊隔離測試的 9 看板／13 附件與正式新資料目錄的 1 看板／0 附件是不同資料來源；不要據此判定更新刪除資料，也不要自動搬移舊權杖或憑證。學生真人跨裝置仍略過。

## 安裝器提示程式仍在執行

請正常結束桌面 MyPad 管理視窗；只關閉 Chrome 不會結束服務。全機更新須等待其他 Windows 使用者結束授課，不可強制終止。

桌面版本應與安裝包一致；「複製登入診斷」位於桌面建立教學空間按鈕下方，不在 Chrome。

## 如何提供診斷

1. 同學校版的一般安裝、同版重裝及更新保留課程、附件、登入設定與 HTTPS 憑證；更新前自動備份。只有明確重設或解除安裝才清除本機資料及內部備份，外部 ZIP／Drive 備份不刪除。診斷測試仍不可在唯一資料副本上直接執行安裝器。
2. 關閉先前失敗的 MyPad／新北登入分頁，從桌面程式按「使用新北帳號建立教學空間」。在新開的同一分頁完成官方本人驗證。
3. 若仍失敗，保留畫面上的 `NTPC-…` 代碼；回到桌面 MyPad 按「複製登入診斷」，將複製的文字提供給協助人員。不需傳送密碼或帶 `#` 的登入網址。
4. 若成功，確認桌面顯示教師身分、網頁進入「我的看板」，重新整理後仍可進入；再回報結果。本次診斷不代表學生跨裝置已驗收。

## 代碼含義

| 代碼 | 意義與查核方向 |
| --- | --- |
| NTPC-H01 | 服務端找不到有效交接資料；可能未建立、已使用或已過期。需對照階段紀錄，不能只憑代碼認定逾時。 |
| NTPC-H02 | 交接要求的看板與目前頁面不同。 |
| NTPC-H03 | 瀏覽器帶回的驗證資料與登入開始時不符。 |
| NTPC-H04 | 交接參數型別不正確。 |
| NTPC-B01 | 瀏覽器未送回本次登入 Cookie；請允許該 MyPad 網址使用必要的 Cookie，再由桌面重新開始。 |
| NTPC-C01 | 舊 verifier 入口找不到待登入資料或時間不合；新版 Cookie 入口不依賴這份 JS 持有證明。 |

## 診斷資料範圍

只在本機記錄最近 24 小時、最多 48 筆的時間、固定階段名稱、錯誤代碼與檢查布林值。複製報告另含程式版本、是否已建立教師空間。**不含密碼、交接碼、verifier、權杖、憑證雜湊、姓名、Email、IP、看板名稱或課程內容。** 不自動傳送；只有桌面受限 IPC 可複製，沒有網路診斷 API。診斷紀錄不進入課程 ZIP 備份，安裝／移除依既有清理規則處理。

所有官方簽章、state、nonce、return_to、看板與一次性使用檢查保留；新版另比對每次請求的瀏覽器 Cookie。舊 verifier API 仍嚴格驗證，不能用它繞過新版 Cookie 交接。診斷增加 `browserCookieMode` 布林值，不記錄 Cookie 值、名稱、請求 ID 或雜湊。診斷讀寫失敗不會繞過安全檢查。

維護者必讀 [VALIDATION.md](VALIDATION.md)、[AI-HANDOFF.md](AI-HANDOFF.md)。診斷採用 `src/server/login-diagnostics.mjs`，登入失敗分類在 `auth.mjs`。正式 NTPC 提供者沒有替換為測試服務。
