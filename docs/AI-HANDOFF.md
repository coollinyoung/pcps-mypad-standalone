# 板橋國小 MyPad 工作交接手冊

## 板橋國小 MyPad v1.0.12｜2026-12-13

變更設定、發布貼文、留言或按讚時，看板上方不再出現白色長條，貼文位置也不會被往下推。一般結果仍可用螢幕閱讀器聽取。操作失敗或需要手動處理時，請查看左下角的提示。按「×」即可關閉。

[四種版面教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md) · [簡報示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#43)

按右上角齒輪，選「看板外觀」→「版面配置」。點選版面即可預覽，等「已保存」出現，全班就會套用同一種版面。

「欄位」可拖曳整理貼文。「電子牆」把各欄貼文排在一起，卡片會標示欄名。「表格」依欄位分組，每篇貼文一列。「時間軸」依欄位展開，各欄按建立時間從左向右排列。

「班級 QR 碼」維持單行。電腦上的設定面板固定在右側，手機小螢幕改用全螢幕，可左右滑動上方分類。

原有看板預設沿用欄位版面。切換版面不會改寫貼文順序，也不會公開隱藏欄位或未到發布時間的貼文。

在「看板外觀」點選背景時，設定視窗不再用遮罩或陰影壓暗看板。視窗旁看到的顏色和亮度，關閉後保持一致。

開啟看板右上角的齒輪，選「看板外觀」，往下捲到「背景設定」。先選分類，再點縮圖。勾號表示目前選用的背景，等「已保存」出現後即可關閉。

內建 42 個純色、18 個漸層、18 個紋理、20 張照片與 12 幅插畫。照片包含留白較多的海面、雲朵與霧山。舊看板會沿用原背景。

切換分類只會瀏覽，點選縮圖才會套用並自動儲存，全班同步。滑鼠停留可看名稱。也可在「純色」自訂顏色、在「自訂」上傳圖片，或按「恢復預設背景」。

[110 款背景圖庫教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md) · [簡報操作示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#43)

老師新增或編輯自己的貼文時，展開主題下方的「顯示時間」，依臺北時間設定「開始顯示」和「停止顯示」。開始留白就立即顯示，停止留白就持續顯示。

設定未來的開始時間後按「排程發布」。貼文到期會自動隱藏，原文、留言與附件都會保留。在原欄展開「排程與已到期」，按「編輯貼文」修改或清除時間，再按「儲存變更」。

在「看板外觀」點選佈景、字型或貼文寬度，畫面立即套用並自動儲存。可選黑體、明體、楷體或預設字型。標準欄寬為 230 像素，寬版為 340 像素。舊看板未設定時保留寬版。

[貼文排程與看板外觀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md) · [簡報操作示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#40)

在欄位標題旁按「⋯」→「隱藏欄位」，即可暫時收起整欄。要逐欄開放或一次調整多欄，請選齒輪 →「看板工具」→「欄位顯示設定」，勾選要顯示的欄位，再按「套用設定」。

教師投影與學生看板同步顯示已開放的欄位。隱藏會保留原來的貼文、留言、投票與附件。全部隱藏時，教師可從看板中央的「欄位顯示設定」重新開放，學生暫時無法投稿。

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

204 項自動測試通過。Chrome 模擬桌面與手機，確認切換設定、發文後沒有白色長條，貼文位置不變，重新整理仍看得到新貼文。模擬剪貼簿失敗時可關閉提示。封裝檔已比對 137 個來源檔。以隔離資料啟動封裝程式兩次，課程、名單、附件、登入狀態與 HTTPS 憑證均保留。兩套 44 頁簡報均檢查桌面與窄螢幕。未在授課電腦覆蓋安裝或重做真人登入。

學生真人跨裝置測試依要求略過。ilovecoollin 測試維持停止。

[欄位操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md) · [最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.12.md) · [驗收報告](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.12-validation.json)

確認捷徑及執行檔指向正式安裝目錄。不得誤開 Footer Lab 測試程式、將 .disabled 測試檔重新啟用或把測試資料當成正式資料。保留新北帳號登入、每位老師的獨立權限、既有網址及授權設定。不得混用另一產品的 OAuth、更新簽章、下載來源或資料目錄。

本版回歸測試見 test/background-gallery.test.mjs、test/post-time.test.mjs、test/post-width.test.mjs 和 test/section-visibility.test.mjs。雙配色簡報各 44 頁，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫，第 43 頁介紹四種版面。更新以同一產品的正式來源為準。

[完整提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md) · [離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-Guide-1.0.12.zip)

「看板外觀」開啟時，.function-drawer 的 ::backdrop 須透明，視窗外側不得投影。保留其他設定頁的遮罩、原有關閉操作、背景識別碼及自動儲存。請用開關視窗前後同一區域的像素比對預覽效果。

[正式發布後的下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.12-publication.json)

程式從 src/web/board-layout.js 產生各版面。boardLayout 僅接受 columns、wall、table、timeline，舊看板未指定時用 columns。時間軸以每欄建立時間排序顯示，缺少時間的貼文排在末尾。保留欄位、附件、排程與學生權限限制，並核對課程複製、ZIP 匯入與舊客戶端保存。

## 先前版本紀錄

以下依當時的版號與驗收範圍保存。現行版本及下載請以上方清單為準。

## v1.0.6：看板底列透明正式版（2026-12-11）

底部「MyPad · 老師的資料，保存在老師的 Windows 電腦。」整列改為透明，移除自訂背景上的米白色底色。文字沿用看板深淺配色，照片背景保留文字陰影；不更動底部操作按鈕的預留空間。

已使用 1.0.5 的教師可從「軟體更新」下載本版，下課後再按「結束授課並更新」。更早版本若遇到更新停住或安裝未啟動，請先完全關閉程式，再下載同產品新版 EXE 覆蓋安裝一次；不要先解除安裝，也不要勾選重設。

一般安裝、同版重裝與更新保留課程、貼文、附件、登入設定與 HTTPS 憑證。更新前自動備份，備份失敗停止更新；不在上課中強制安裝或重啟。只有明確重設或解除安裝才清除本產品內部資料，外部 ZIP／Drive 備份不刪除。

本版完整自動測試 166 項通過、0 失敗；正式封裝 132 個來源檔一致，Google 用戶端及更新公鑰維持原設定。底列以建置後樣式與實際標記，在 1920 與 390 寬度、預設／漸層／深色／照片共 8 組隔離畫面通過透明與文字對比檢查。

隔離更新由 v1.0.5 標籤來源升至 v1.0.6：下載 100% → 舊 Electron 真正退出 → 真實 NSIS 安裝（exit 0）→ 自動重新開啟，更新前備份逐檔校驗通過。2 看板、1 附件、有效 session、加密設定與 HTTPS CA 保留，重整請求成功；沒有單獨補跑 runner 或修改安裝範圍檔。使用獨立產品識別、重新封裝的測試安裝器、本機傳輸及測試簽章，並非在正式教師資料上安裝。

正式封裝另外通過兩次啟動、首頁與課程重整、附件及 HTTPS 保存檢查。雙配色各 39 頁，桌面／手機尺寸、離線導覽、全螢幕、重新整理及配色切換通過。學生真人跨裝置登入測試仍略過。

[本版驗證](releases/v1.0.6-validation.json)／[版本說明](releases/v1.0.6.md)／[最終交付清單](FINAL-DELIVERY-v1.0.6.md)／[完整接手提示詞](AI-HANDOFF-PROMPT.md)／[完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.6/MyPad-PCPS-Guide-1.0.6.zip)。兩色簡報同為 39 頁，底列修正合併至「看板外觀」頁；維持既有 11 項刪除要求。

學生真人跨裝置登入測試仍略過。本次未重做新北／Google 真人授權、手機憑證信任、第二台實體 Windows、全校派送或 250 人負載；桌面／手機尺寸檢查不代表真人手機驗收。雲端版不改動，ilovecoollin 測試維持停止。歷史真人驗收來源維持板橋國小版 v1.0.2；沒有擴張成此次真人結果。

公開發布仍採草稿資產逐一完整下載校驗；發布後核對簽章安裝檔、Pages 與離線文件。維護者證據位於 artifacts/footer-transparent/ 與 artifacts/publication.json。

以下皆為歷史紀錄；舊版「最新」與「本次首次覆蓋安裝」只描述當時版本。

## v1.0.5 文件修訂 2：保存指定完整提示詞（2026-12-11）

[完整離線說明包（文件修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip)／[獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.sha256.txt)。程式版號及安裝程式不變；原始 7 項資產與文件修訂 1 的 2 項資產保留，不覆寫。最新線上／離線交接以本修訂為準。

已將使用者上一則指定的「文件修訂 1」完整提示詞逐字存入 [AI-HANDOFF-PROMPT.md](AI-HANDOFF-PROMPT.md) 的文字區塊，包含完整必讀網址、首次覆蓋安裝、資料保留、公開下載驗收、證據限制與 11 項簡報刪除要求。原文 SHA-256：`13929e43c1bbfc10cd6994fc313ff786529a7ba2c215407051c66e6841265a34`。原文中的修訂 1 與 9 項資產是歷史快照，檔案頂端另註明目前修訂 2 的下載入口，避免混淆。

GitHub main 與離線包以同一份來源打包，README、交付清單、安裝教學首頁及雙配色簡報的完整包連結一併更新。安裝器、程式來源、Google 設定及更新簽章不變；文件修訂不需重裝。受影響舊程式仍須先下載同產品新版 EXE 覆蓋安裝，不先解除安裝、不選重設。更新保留課程、附件、登入設定及 HTTPS 憑證，並先備份。

本次僅核對文件及離線包，不新增或擴張程式／真人驗收結果；既有公開下載證據仍見 [發布後驗收](releases/v1.0.5-postrelease.json)。學生真人跨裝置測試仍略過；雲端版不改動。[文件修訂 2 紀錄](releases/v1.0.5-docs.2.md)。

以下為歷史交接紀錄；舊文件修訂的「最新」與資產數量只代表當時。

## v1.0.5 文件修訂 1：完整提示詞與發布後驗收（2026-12-11）

[完整離線說明包（文件修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.1.zip)／[獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.1.sha256.txt)。程式版號不變，本次不修改安裝程式、簽章更新清單或原始公開資產。原派送包、雙色獨立簡報 ZIP 與原完整指南保留發布時快照；最新 AI 文件以 GitHub main 及文件修訂 1 完整包為準。

已將上一則對話的完整提示詞原文存入 [AI-HANDOFF-PROMPT.md](AI-HANDOFF-PROMPT.md)，並保留原始 11 項簡報刪除清單。本文中的首次覆蓋安裝指舊程式升級，本次純文件修訂不需重裝。

發布後實際結果：

- 正式發布提交為 234e015c3dc2ee9604f88e5f8094a0d959ce59fa，原始 Release 有 7 項資產，發布工具逐項完整下載核對 SHA-256。
- 產品更新器已完成公開安裝檔下載：143921323 bytes、ready、100%，原簽章及 SHA-256 通過；未執行正式教師安裝器。
- 安裝檔 SHA-256：101dba3070fd725d84be70f119e0eec8cc0f76901a69e93a76d3c23a3e6d17f0。
- GitHub 與原完整包的 AI 提示詞、交接手冊、安裝、線上更新、驗收及交付清單已核對一致；Pages 首頁、安裝教學首頁與簡報來源一致。
- 這些是發布後公開下載證據，與隔離 NSIS 安裝接續測試分開記錄，不混稱真人驗收。

[公開驗收摘要](releases/v1.0.5-postrelease.json) 收錄核對結果與原始資產識別。舊安裝交接修正、首次覆蓋安裝、更新前備份及課程／附件／登入／HTTPS 保存規則均維持。學生真人跨裝置測試仍略過；所有使用者 UAC 完整流程未重測；雲端版與正式教師資料不改動。

## v1.0.5：更新下載完成後的安裝交接修正（2026-12-11）

舊版直接從 Node 啟動 PowerShell，再呼叫 unref，仍可能在桌面父程序退出時一起被終止；安裝檔已下載完成卻沒有開始安裝。現在以 Windows Start-Process 啟動獨立更新程序，確認 PID 回報後才退出桌面，接續校驗、備份、NSIS 安裝及自動重新開啟。

本次請先完全關閉 MyPad，從同產品 v1.0.5 Release 下載 EXE 覆蓋安裝一次，不先解除安裝、不勾選重設。舊版正在執行的啟動錯誤無法只靠下載新檔修正；本次覆蓋後，後續更新才使用新的接續流程。

新增「開啟下載資料夾」，預設 %APPDATA%/PCPS MyPad/updates；每份安裝檔在 download-隨機字串/MyPad-Setup.exe，不在 Windows「下載」。重啟後按「檢查更新」，會以目前正式清單重驗快取的原簽章、版本、網址、大小及 SHA-256；符合才沿用，不接受半成品或遭修改的檔案。update-install-log.json 記錄安裝階段，update-result.json 記錄結果，不含課程與權杖。保留 60 秒停傳逾時、30 分鐘下載上限及手動確認；重新下載不是斷點續傳。

完整自動測試 181 項通過、0 失敗；正式封裝 132 個來源檔一致。tools/verify-update-handoff.mjs 由修正版 v1.0.5 升級至僅供隔離驗收的合成 v1.0.6（未發布）：從桌面按鈕下載到 100%、取消仍能授課，再確認更新；舊 Electron 真正退出後，由它啟動的更新程序自行完成 NSIS（exit 0）與自動重新開啟。沒有單獨補跑 runner、沒有編輯安裝範圍檔。更新前備份逐檔校驗通過，2 看板、1 附件、有效 session、加密設定及 HTTPS CA 保留，重整請求成功。正式封裝另通過兩次啟動，雙配色各 39 頁桌機／手機尺寸及離線操作通過。

更正 v1.0.4 的驗收解讀：當時在舊程式結束後另外執行 runner，只證明安裝器及資料保存，沒有證明原桌面能把更新工作完整交接。先前將此現象歸因於 Playwright 清理子程序並不充分；本次以獨立 Node 父程序也重現舊啟動方式失敗，已確認為實際啟動生命週期問題。歷史公開資產與標籤不覆寫。

以上使用獨立產品識別、虛構師生、本機傳輸及測試簽章，不等於真人登入或公開 GitHub 下載驗收，也不代表尚未修正的舊版可以自行完成這次升級。完整安裝接續在隔離的個人安裝範圍驗收；所有使用者安裝的 UAC 提升流程未重做完整端到端驗收。學生真人跨裝置測試仍略過。原教師資料、Google 設定及雲端版均未改動。

一般安裝、同版重裝及更新保留課程、附件、登入設定與 HTTPS 憑證；更新前自動備份，只有明確重設或解除安裝才清除本產品內部資料。各產品 Google 用戶端、資料目錄、埠與更新金鑰保持分離。

[本版驗證](releases/v1.0.5-validation.json) · [版本說明](releases/v1.0.5.md) · [交付清單](FINAL-DELIVERY-v1.0.5.md) · [完整 AI 提示詞](AI-HANDOFF-PROMPT.md)

以下為歷史紀錄；舊版安裝接續結論以本節更正為準。

## v1.0.4：看板更新入口與安裝接續（2026-12-11）

「我的看板」及課程主功能表新增「軟體更新」。管理教師在授課電腦按「開啟更新並檢查」即可開啟桌面更新頁。下載期間繼續上課，只有本人確認後才安裝；學生、遠端及其他教師不能啟動主機更新。

修正個人安裝的 CurrentUser/current 格式不一致，安裝器固定寫入 current 或 all；接受舊 AllUsers/all 標記。Windows 更新程序必須回報相符 PID，桌面才結束授課服務，啟動失敗則恢復服務。下載停傳逾時、重試、大小、SHA-256、簽章與產品來源限制保持有效。

舊版若回報「無法確認安裝範圍」，請完全關閉 MyPad，下載同產品新版 EXE 覆蓋安裝一次，不先移除、不勾重設；舊程式本身無法只靠新下載檔修正。一般安裝及更新保留課程、附件、登入設定與 HTTPS 憑證，更新前自動備份。只有明確重設或解除安裝才清除本產品內部資料。

完整自動測試 179 項通過、0 失敗；正式封裝 132 個來源檔一致。兩次正式封裝啟動確認課程、附件、登入與 HTTPS 保存；兩色各 39 頁桌機／手機尺寸及離線操作通過。原 v1.0.3 更新器接受新正式清單及原公鑰。

隔離產品從 v1.0.3 下載已簽署的 v1.0.4 測試包、取消安裝仍可授課，再以真實 PowerShell／NSIS 完成升級（exit 0）。備份逐檔 SHA-256 一致；升級與重啟後 2 看板、1 附件、登入設定、有效 session、加密資料及 HTTPS CA 保留，新版首頁與課程更新按鈕可開啟桌面並檢查版本。此測試使用本機傳輸與測試金鑰；先重現舊版 CurrentUser 錯誤，再僅修正隔離安裝的範圍檔。當時實際 runner 另行執行，未驗證父程序退出後的自動交接；原因與完整驗收已在 v1.0.5 節更正。

[本版驗證](releases/v1.0.4-validation.json) · [版本說明](releases/v1.0.4.md) · [交付清單](FINAL-DELIVERY-v1.0.4.md) · [完整 AI 提示詞](AI-HANDOFF-PROMPT.md)

學生真人跨裝置登入仍略過。本次未重做新北／Google 真人授權、手機憑證信任、第二台實體 Windows 或全校派送；正式教師資料與雲端版均未改動。 歷史真人教師驗收來源仍是板橋國小版 v1.0.2，不能改寫成本版真人驗收。兩個 Windows 版本各自保存 Google 用戶端、產品識別、資料目錄、HTTPS 埠及更新金鑰。

以下為歷史紀錄，版本及測試數量只代表當時。

## v1.0.3：更新下載進度修正（2026-12-11）

修正下載已校驗後，底部仍停在 98%／99% 的顯示。更新改用獨立狀態與進度列：下載中 → 校驗中 → 完成 100%；延遲的舊進度不會蓋掉完成狀態。下載連線連續 60 秒沒有新資料會停止等待，提供「重試下載」，只有大小與 SHA-256 校驗通過才可安裝。

舊版顯示「下載已校驗」即可在下課後按更新。必要時下載新版覆蓋安裝，不先移除、不勾重設。一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

新增獨立更新 IPC，完整狀態由 checking／available／downloading／verifying／ready／error 推送，序號避免舊事件蓋掉新結果；不再借用備份提示列顯示百分比。60 秒無新資料停止等待，30 分鐘下載上限仍保留；重試重新下載並校驗，不接受半成品。簽章、產品、網址、大小與 SHA-256 檢查不放寬。

本次完整自動測試 174 項通過、0 失敗；Windows 安裝包 129 個來源檔核對一致。打包程式於隔離資料完成兩次啟動，課程、附件、登入狀態與 HTTPS 憑證保留；兩色 39 頁簡報桌機／手機尺寸與離線操作通過。修正後下載器另已完整下載並校驗前一公開版本，完成狀態為 100%；此下載驗收沒有執行安裝器。

[本版驗證](releases/v1.0.3-validation.json) · [版本說明](releases/v1.0.3.md) · [交付清單](FINAL-DELIVERY-v1.0.3.md) · [AI 提示詞](AI-HANDOFF-PROMPT.md)

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次下載修正沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。本次同時修正兩個 Windows 版本，但 Google 設定、產品識別、資料目錄、HTTPS 埠與更新金鑰各自獨立。雲端版不改動，ilovecoollin 測試維持停止。

下方是歷史版本與文件修訂紀錄；其中的「本次」只指當時，不代表 v1.0.3 新驗收。

## 目前版本 v1.0.2／文件修訂 1（2026-12-11）

2026-12-11 已在本台 Windows 的正式安裝版 v1.0.2 完成首次教師建立、新北真人登入、目前 Windows 使用者的 HTTPS 憑證信任，以及瀏覽器重新整理保存。正式資料目錄有 1 個預設看板、0 份附件；先前隔離測試的 9 個看板、13 份附件仍在另一個資料目錄，未刪除、未自動匯入。學生真人跨裝置測試仍維持略過。

[首次設定驗收](releases/v1.0.2-first-setup.md)／[結構化摘要](releases/v1.0.2-first-setup-validation.json)。成功流程確認 `ownerReady=true`、`handoff-accepted`、`owner-created`、`session-created`；管理頁與 Windows 根憑證清單一致，Chrome HTTPS 重整後同一教師及看板保留。不要再寫成本台教師 Windows 信任仍待驗收，也不可擴張為學生或手機已通過。

[完整離線包（文件修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.docs.1.zip)／[獨立校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.2/MyPad-PCPS-Guide-1.0.2.docs.1.sha256.txt)。程式維持 v1.0.2；安裝程式、MyPad-Update.json、資訊組派送包與原 ZIP 是發布時快照，沒有覆寫。最新 AI 文件以 GitHub main 及文件修訂 1 完整包為準，舊派送包內的文件不代表最新補驗結果。

## v1.0.2 原始功能與發布驗收

學生完成新北登入後先進入「我的看板」，從一般課程網址或班級 QR 開始登入也相同。首頁可輸入班級代碼加入課程，或選擇已加入的課程。返回首頁會切換到 /?view=home，重新整理不會回到舊課程。已登入的課程瀏覽、教師指定課程、文字雲與嵌入活動保留原目的地。

只修改 pcps-mypad-standalone；本次為 v1.0.2 文件修訂 1，僅同步首次設定驗收與完整離線包。原本機版 mypad-standalone 不改動，各版的資料、Google 設定、安裝識別、更新來源與簽章金鑰保持獨立。雲端版 mypad／github-workshop-publish 不要改動，ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置登入依要求略過，不可把模擬登入、教師驗收或手機 Drive 下載當作學生真人驗收。

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設及解除安裝才清除該產品內部資料，外部 ZIP／Drive 備份不刪除。不可恢復歷史版本「每次安裝清除資料」規則。

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。校方 Google 專案 pcps-mypad（637761943043），由 mypad@pcps.ntpc.edu.tw 維護。不要回退作者的舊 Google 專案。保持原新北登入資格，不增加校籍或 Email 白名單。製作者宣告「MyPad由板橋國小 楊凱文製作」與 mailto:coollinyoung@gmail.com 保留。

完整最新版提示詞見 [AI-HANDOFF-PROMPT.md](AI-HANDOFF-PROMPT.md)；[學生首頁修正](STUDENT-HOME.md)、[本版驗證](releases/v1.0.2-validation.json)、[交付清單](FINAL-DELIVERY-v1.0.2.md)。v1.0.2 原始發布時已打包安裝程式、雙配色簡報、派送包及完整離線包；既有公開版本不覆寫。公開狀態以正式 Release 為準。

本次完整 npm test 共 169 項通過、0 失敗，包含 15 項獨立 Chromium 測試；新北官方回應使用明確測試替身。 詳細來源與限制見本版驗證 JSON。



Windows 封裝的 129 個來源檔逐一核對一致；兩次隔離啟動確認學生首頁、課程、貼文、附件、有效 session 與 HTTPS 根憑證保留，Windows safeStorage 加密回讀正常。兩色各 39 頁已在 1440 與 390 像素寬度及離線模式檢查，全部頁面無溢位或缺圖，導覽、放大、QR、重整與切換配色通過。以上是 v1.0.2 原始發布階段的封裝與合成測試，不是本次文件修訂重跑；教師首次設定真人補驗另見本次驗收段落。NSIS 安裝／移除及 Google 真人授權均未在此次文件修訂重驗。

## 歷史版本紀錄（下文版本與測試數量僅代表當時）



請接手「板橋國小 MyPad」Windows 本機專用版。

GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
目前發布版本 v1.0.1 正式版。開始工作前核對 main、package.json、git status、Release 與 VALIDATION；不可直接修改原版或拿歷史驗收代替本校驗收。
完整離線包：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.1/MyPad-PCPS-Guide-1.0.1.zip
發布頁：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.1

只修改 pcps-mypad-standalone。原本機版 mypad-standalone、雲端版 mypad／github-workshop-publish、正式課程資料與原 Google 專案不要改動。ilovecoollin 雲端測試已停止，不得恢復。

必讀文件：
- [README](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md)
- [工作交接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md)
- [本提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md)
- [INSTALL](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [DRIVE-PUBLISHER](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md)
- [VALIDATION](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md)
- [ONLINE-UPDATE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md)
- [INSTALL-LIFECYCLE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md)
- [HTTPS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md)
- [SCHOOL-DEPLOYMENT](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md)
- [ARCHITECTURE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md)
- [PRIVACY](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md)
- [NTPC-LOGIN](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md)
- [LOGIN-DIAGNOSTICS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md)
- [TEACHER-GOOGLE-DRIVE](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md)
- [TEACHER-COURSE-TRANSFER](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md)
- [COURSE-PRESENTATIONS](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md)
- [FINAL-DELIVERY-v1.0.1](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.1.md)

一、校方分版
- 基於上游 v1.0.19 文件修訂 2，新的獨立版本軸從 1.0.0 開始。
- 使用者已選擇學校專用品牌與設定，維持原新北登入資格；不要擅自加上校籍或 Email 白名單限制。
- 學校維護帳號 mypad@pcps.ntpc.edu.tw。Google Drive 必須使用校方獨立專案，不得回退作者舊專案 magnetic-alloy-517217-k7。
- 已核對學校專案 pcps-mypad（637761943043）、組織 pcps.ntpc.edu.tw、學校帳號 IAM 擁有者、未連結帳單。Desktop JSON 已匯入、Drive／Picker API 已啟用、drive.file 已儲存，外部 OAuth 已顯示「實際運作中」；使用者已確認品牌儲存；Google 真實同意頁顯示學校品牌，教師授權與 Drive 存取已通過；Standard Tier 依未連結帳單及官方規則判斷，未取得獨立層級畫面。見 [GOOGLE-PROJECT-AUDIT](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/GOOGLE-PROJECT-AUDIT.md)。
- Desktop JSON 只放 resources/drive-desktop.json；公開 resources/school-google-project.json 僅記錄 projectId／clientId。不得提交 secret、權杖、教師資料或更新私鑰。
- 新北是 MyPad 登入方式；Google 只供教材、備份與課後分享。老師登入親師生平台不代表已授予 Drive 權限。
- 學校用戶端變更後本人重新授權；舊版 Drive 檔案須重新選取或下載 ZIP，舊分享從原版停止，不可僅以相同 Email 重用授權。

二、隔離與資料規則
- appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。
- 與原版不同資料目錄、埠、安裝識別、更新倉庫及 Ed25519 金鑰。不是原版原地升級；移轉用課程或整機 ZIP。
- 同學校版一般安裝、同版重裝與更新保留資料；更新前自動備份，失敗停止；上課中不強制退出或重啟。
- 只有明確重設與解除安裝清除學校版內部資料；不得清除原版目錄、外部 ZIP 或 Drive。
- HTTPS 私鑰與 Windows 授權不進可攜式 ZIP；學生裝置需要信任公開憑證，不能略過瀏覽器憑證驗證。
- 更新私鑰已獨立產生，resources/update-signing-private.pem 不進 Git 或安裝包；後續不得重新產生或遺失。更新清單僅接受本倉庫與 pcps-mypad-standalone 產品。

三、驗收與發布
- v1.0.1 介面更新：啟動程式左下、「我的看板」側欄與功能表左下顯示兩行固定資訊：「MyPad由板橋國小 楊凱文製作」及「Email:coollinyoung@gmail.com」。此為製作者聯絡資訊；Google 專案仍由 mypad@pcps.ntpc.edu.tw 維護，不可替換校方 OAuth。資料與授權機制沿用 v1.0.0。Email 使用 mailto:coollinyoung@gmail.com，可開啟預設郵件程式；桌面透過固定收件人的受限 IPC，不開放任意外部網址。雙配色簡報、教學首頁、離線指引、README 與 COPYRIGHT.md 同步保留相同宣告。
- v1.0.1 已通過 154 項自動測試、129 個封裝來源一致性檢查，以及啟動程式／看板功能表／我的看板側欄的實際畫面檢查。點擊桌面 Email 已啟動 Outlook「新增郵件」視窗，未寄出郵件；網頁、兩色簡報及指引的 mailto 目標均為指定信箱。兩色簡報桌面版面與 390px 窄版頁尾已檢查，未遮擋換頁操作。重啟後隔離環境的 9 個看板、13 份檔案、教師設定、加密 Drive 授權及 HTTPS 憑證與基線一致；原 8 看板／11 檔案及來源備份未變。 瀏覽器真人驗收與自動合成測試分開。
- v1.0.0 歷史驗收：學校版教師真人新北登入、校方 Google 授權、原生文件轉 1 頁 PDF、一般 32 頁 PDF 匯入與重新整理已通過。完整 ZIP 上傳教師 Drive／MyPad，瀏覽器下載 25,084,666 bytes 並核對雲端 SHA-256，再還原至全新目錄：9 看板、8 貼文、13 檔案、權限及每份附件雜湊一致；原有 8 看板／11 檔案未變。
- v1.0.0 歷史安裝驗收：關閉及重啟後教師登入、加密 Drive 授權、HTTPS 憑證與課程保留，教材選取清單仍可讀取。NSIS 實際新裝、同版重裝保留測試資料、自動備份與移除只清除學校測試資料通過。這是本機目前使用者模式，不代表跨版本升級、全校派送或所有使用者模式已真人驗收。
- 發布資產由 tools/publish.mjs 在草稿階段下載核對 SHA-256，再公開並檢查匿名下載；公開檔請對照同版 SHA256SUMS.txt，不將本次打包檢查誤稱為學生實測。
- 學生真人跨裝置登入依先前指示略過；合成學生、教師登入及手機教材下載不替代。全校派送、第二台實體 Windows、手機 HTTPS 信任與 250 人負載未驗收。
- 後續修改後依序 npm run dist、verify-package、sign-update、package-it、package-guide、verify-release-content，發布後核對公開資產。v1.0.1 僅增製作者顯示；不把此介面檢查當作重新完成 Google 真人授權或跨版本安裝驗收。
- 雙配色簡報共用 docs/installation/content.js，維持 39 頁與離線資源。發布文件與離線 AI 文件保持一致。

四、先前簡報刪除內容不可再加回
1. 舊 v1.0.11 驗收前言與 INSTALLATION GUIDE / v1.0.11。
2. 不用 Firebase／OAuth JSON／自有網域／GitHub 帳號的段落。
3. GitHub 用途、登入不經作者網站及 HTTP 注意事項段落。
4. 未簽章與 Windows 防護提醒段落。
5. 舊 Google 身分重新驗證、管理員核實與停用 Google／Firebase 的說明。
6. Classroom 不提供及新北不自動取得全班名單段落。
7. 「已完成與待驗收，分開記錄」整張投影片。
8. 有效授權保留與老師不用 Cloud／JSON 的段落。
9. 正式用戶端、約 17 MB ZIP 及還原數量驗收段落。
10. 簡報末頁四個技術文件連結。
11. 「下載派送包」按鈕與派送 ZIP 下載步驟。
末頁僅有安裝程式、完整離線指南及教學 QR。技術手冊仍須如實記錄限制。

五、工作方法
保留中文註解、穩定身分 ID、教師／學生／協同權限、PKCE、一次性 state、HttpOnly Cookie 與 safeStorage。先查檔案及真正狀態再修改。只在獨立資料目錄測試；不把真人帳密、憑證或課程上傳 GitHub。使用者已授權完成本校版本與新倉庫發布，Google 官方登入及權限操作由本人完成。

## 來源與檔案位置

- src/desktop：Electron 管理、HTTPS、更新、安裝生命週期。
- src/server：Express、SQLite、權限、新北 OpenID、Drive、ZIP 與簡報。
- src/web：HTML/CSS/JavaScript 看板前端。
- resources：安裝器腳本、圖示與公開學校設定；私人 JSON 與簽章私鑰忽略。
- tools：建置、測試、打包與發布。
- docs：教學網站、39 頁雙配色簡報、交接與本版驗收。

上游來源：https://github.com/coollinyoung/mypad-standalone/tree/a333610a725055ec36e96a58488eefdfc1ce7d4b。獨立學生與教師歷史驗收不能當作新 Cloud 專案驗收。
