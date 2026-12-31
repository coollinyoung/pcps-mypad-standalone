# MyPad 板橋國小版 v1.0.86 · 文件修訂 1

## 第三階段課堂教學與學習回饋

[課堂教學研習講義](docs/WORKSHOP-C.html) · [第三階段需求與驗收](docs/SDD-CLASSROOM-C.md) · [課前檢查研習講義](docs/WORKSHOP-B.html)

[安裝檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip.sha256)

1. **備課**　建立「我的觀察」「小組推論」「我想再問」三欄。在「教學階段」選「課前準備」。若要分組，先在學生分組中指定組員及對應討論欄。
2. **獨立作答**　選「學生作答」，再到「作品公開與分組」設定「我的觀察」。選「同欄先交再看」，學生交出通過審核的作品後才能看該欄其他學生的內容。教師教材仍可見。若原本有審核、隱藏或時間限制，仍然有效。定時公開使用臺北時間。
3. **設倒數**　在「課堂倒數」選「投稿」，按「3 分鐘」。也能選留言與按讚、投票、白板、同儕互評或離堂回饋。剩 30 秒會變色，提示音依裝置播放權限而定。到期後先保留草稿。老師可延長 1 分鐘或按「解除倒數限制」。暫停倒數時仍可作答。
4. **追蹤進度**　在「全班進度」點選欄位，查看完成率、待審及未交學生。點座號欄可填寫，點作品標題可定位，按「提醒未完成者」會在學生看板顯示提醒。投影時選「匿名投影」，結束投影後可匯出 Excel。近期連線反映兩分鐘內看板回應，不能作為出缺席證明。
5. **小組與分享**　選「小組討論」，確認受限欄位已指定組別。學生可看自己的討論欄及共用欄。「公開各組成果」解除小組閱讀限制，原有分組投稿規則仍保留。若要評閱同學作品，先建立互評任務，在「教學階段」選擇任務再按「同儕互評」。
6. **退回與重交**　選學生作品，填寫退回原因與具體建議，按「私下退回給作者」。學生按「修改並重交」，在原欄編輯後送出。老師可對照文字及時間，視需要先核准，開啟「AI 重新評量」，最後確認 1 至 10 分。原先未保存的舊稿無法回溯。
7. **收課**　開啟匿名或記名「離堂回饋」。學生填寫所學、疑惑、理解程度及提問。匿名模式分開保存完成名單和無署名答案，仍應提醒學生不要在回答中填入個資。教師可檢視歷次回饋。使用「AI 下堂課建議」前，請先設定本分頁共用金鑰並自行摘要概念。確認後才會把摘要和理解度統計送到所選服務，可能產生費用。最後選「課程結束」並備份。

下課後先備份，使用原版別的軟體更新，保留原網址、帳號與教學資料。






## 換網卡首次連線提示與 DNS 更新重試

換卡按下啟動就顯示完整提示。DNS 位址更新暫時失敗時倒數 10 秒再試，含首次最多 3 次，成功即停，可按「取消等待」。首次連線即顯示「換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...」下方另列次數或倒數。例如第 25 秒遇到暫時失敗，約第 35 秒進行第 2 次。若網卡變動、限流、遭拒或結果不明，請依診斷處理。更新確認後等待 DNS 解析通常最多 75 秒，仍查到舊位址時可延至 120 秒。

同一台教師電腦、同一瀏覽器成功載入新版入口後，支援 Service Worker 的瀏覽器可在原分頁重試入口連線，含首次最多 3 次，每次失敗後等 10 秒。已交給瀏覽器時可停止載入或關閉分頁。若仍遭拒，請先核對網卡再按「開啟我的看板」。不必刪除教室，遇到憑證警告請停止登入。

保留原專屬網址、教師帳號、教材、附件及備份。真實 IP、虛擬 IP 均使用 Let’s Encrypt 公開憑證。學生請重掃當次新碼。

[Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip) · [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) · [SDD](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SDD-NET-07.md)

## 換網卡後約 8 秒就顯示「DNS 位址更新未通過」

先前共用登入站已修正 DNS 位址更新逾時。本次的拒絕連線重試功能需更新教師主機程式。

先前登入站向 DNS 業者查詢或寫入時，每次請求最多等 8 秒。業者即使已寫入，回覆較慢也可能顯示失敗。現在整段位址更新共用 25 秒上限，成功就往下進行。寫入結果不明時只讀回核對，不重送寫入。服務拒絕或限流仍可能提早結束。

1. 完成校園 Wi-Fi 認證並確認能上網。按「重新偵測」，選學生能連到的網卡，再按「啟動並開啟我的看板」。
2. 若「DNS 位址更新」未通過，展開「啟動診斷」，依提示稍後重試。持續失敗請複製診斷結果給維護人員，避免連續按啟動或刪除教室。
3. 若已進入「等待 DNS 更新」，這是另一個解析階段，通常最多 75 秒。換卡後仍查到舊位址時，最多等到 120 秒，可取消。持續失敗請資訊組檢查校內 DNS。
4. 保留真實 IP、虛擬 IP 與 Let’s Encrypt 公開憑證。請勿略過安全警告。確認 HTTPS 通過後，再讓學生掃描當次新碼。

四版相關自動測試 189 項全部通過（共用服務及 Windows 免啟用碼版 129、本機版 21、板橋國小版 21、macOS 版 18）。原登入站 8 項線上檢查在部署後兩輪均符合預期。校內實機、正式 DNS 寫入與同步、真人登入及受管 iPad 另列補測。

## 換網卡後重新連線與 DNS 等待改善

請選學生可連到的實體網卡。若專屬網址更新未確認，請先看啟動診斷，確認網路已連線。若換卡後已確認更新但仍查到舊位址，會從 75 秒延長至最多 120 秒，只重查 DNS，可取消。

私有 IP 更新若尚未建立連線，可在核對原網卡後重連一次。送出結果不明、拒絕或限流時不自動重送。等滿仍未解析成功時，保持程式開啟，約一分鐘後再按啟動。原教室及相同私有網卡兩分鐘內首次手動重試可只重查 DNS。若仍失敗，請資訊組核對校內 DNS，並請維護人員比對權威 DNS。

保留原專屬網址、教師帳號、教材及備份。真實 IP 和虛擬 IP 均核對 DNS、公開憑證及 HTTPS。學生請掃當次新碼。不要略過安全警告。

[本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

## 教師研習｜校園裡，哪裡最涼快？

五年級自然課比較樹下與操場的氣溫。教師選用 OpenAI 或 Gemini，從設定金鑰、預覽三欄六篇，到改寫第一題並核對發布紀錄。沒有金鑰也能匯入範例練習。

[下載 PowerPoint](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-Teacher-Workshop.pptx) · [三欄六篇操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-LESSON.md) · [霧藍簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/blue.html) · [森林綠簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/forest.html) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip) · [部署包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip.sha256)

PowerPoint 第 14～27 頁是五版共用課例。前 13 頁示範 Windows 免啟用碼版的登入操作。本次升級保留教室、網址與資料。研習請使用成人教師練習板，範例畫面採模擬回覆。真實 API 可能收費。

## OpenAI 與 Gemini 生成及預覽修正

在「看板工具 → AI 共用金鑰」選擇服務並套用金鑰。「已設定」只代表本分頁已暫存金鑰。開啟「AI 助教 → 生成貼文」，先試一篇不含個資的題目，按「生成並預覽」，核對後再發布。

展開「指定模型」，留白使用預設值。OpenAI 改用 gpt-6.1-terra，Gemini 使用 gemini-4-hydrogen。若專案無權使用，請改選可用型號。費率依模型而異。失敗會保留題目，請依提示核對權限、額度或服務狀態後再手動重試。

## 畫筆、步驟與蓋章後，背景維持滿版

在內容較少的看板開啟「畫筆」，畫第一筆、放置步驟編號或蓋章時，背景會持續覆蓋整個視窗。按「復原」「重做」或「完成」後，底部也不會露出底色。

若筆跡超出視窗，仍可用「移動」捲動查看。既有背景、貼文及畫記都會保留，無須重新設定。更新完成後，請先儲存工作再重新整理原看板。

## AI 共用金鑰新增「查看 API 金鑰申請圖解」

教師開啟「功能與設定 → 看板工具 → AI 共用金鑰」，選 Gemini 或 OpenAI，按「查看 API 金鑰申請圖解」另開教學分頁。Gemini 見第 2 頁，OpenAI 見第 4 頁。切回原分頁即可繼續設定。在同一分頁、同一看板與同一教師帳號下，AI 助教和 AI 學習評量共用這個設定。

兩個工具的「設定共用金鑰」都開啟同一個遮蔽欄位。金鑰只暫存在記憶體，切換服務或重新整理後須重新設定。請勿把金鑰貼到貼文、投影或傳給他人。設定時不呼叫模型，使用前請確認校方規範、預覽內容和費用。

## AI 學習評量與 AI 即時學習引導

教師從「功能與設定」→「看板工具」→「學生參與統計」開啟「AI 學習評量」。設定學習目標、選擇作品，預覽送出內容後再執行。模型預設關閉，使用外部模型會傳送預覽文字，請先依校方規範核對資料與費用。

檢視每件作品的 1～10 分建議、總評語與異常標記。教師可定位原文、調整分數、確認或撤回，選擇只給學生本人查看。修改後重新讀取並重評，可匯出 Excel。缺乏評分依據時請人工檢視。

「即時學習引導」預設為課後分析。可改為溫和提醒或提醒並列入教師檢視。送出前只用裝置上的規則提醒，不外送草稿，學生可修改或照常送出。標記供教師覆核，請勿直接用來處分學生。

[教師操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-LEARNING.md) · [ACT-08 需求與驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SDD-ACT-08.md)

## 學生參與統計

教師開啟「功能與設定」→「看板工具」→「學生參與統計」，即可查看全班的貼文、便利貼、按讚、留言及收到的讚與留言。零參與的學生也會列出。

停在數字上預覽明細，點選可定位原貼文、回覆或便利貼。觸控裝置先點數字，再選「查看原文」。可依姓名、組別或次數排序，依欄位、活動、指定貼文和表情篩選。

按「匯出 Excel」下載統計、明細與範圍。投影前先開啟「匿名投影」，只顯示代號與數字，匯出也會隱藏姓名、組別和原文。報表限授課與協同教師查閱，按「重新整理」可更新資料。

## 尚未儲存內容的離開提醒

貼文還沒發布、附件尚未上傳，或留言、白板和活動內容還沒儲存時，離開看板前會提醒。按「取消」可留在原畫面繼續編輯。

縮小貼文框可保留草稿。儲存失敗時仍會提醒，儲存成功或復原原文後不再提醒。重新整理、關閉分頁時由瀏覽器決定是否顯示警告，手機強制關閉可能無法提醒。未上傳的附件離開後可能要重新選取，請先確認送出成功。

## 教師換網卡後自動恢復連線

看板運作中改選網卡後，MyPad 會重新驗證並恢復連線。原卡離線時，只自動切換到本次執行中唯一已驗證且硬體相符的替代網卡。無法判定時，請按「重新偵測」再選卡。

沿用原專屬網址及資料。切換會更新公開 DNS 中的 IP，核對原網址、網卡、DNS、Let’s Encrypt 公開憑證及 HTTPS 後才發出新邀請。教師權限仍依有效登入帳號及各看板授權，學生須重掃新 QR 碼。取消等待或停止看板後不會自行重開。

## 啟動失敗自動診斷

按啟動後，展開「啟動診斷」，查看已等待秒數，以及教師主機、網卡與 IP、專屬網址、DNS 解析、公開憑證、HTTPS 連線和教師瀏覽器七項結果。遇到紅色叉號，先依下方提示處理。標示「未執行」的步驟尚未檢查。

- 等待 DNS 更新時可按「取消等待」。先核對網卡，重試會清除上次結果。遇到憑證警告請停止登入。
- 若看板仍在運作，只有瀏覽器尚未連線，請重新載入或按「開啟我的看板」，不用停板。瀏覽器連上後仍需完成登入。
- 需要協助時，按「複製診斷結果」。若無法自動複製，請手動複製已選取的文字。只提供版本、等待秒數、各步驟狀態與固定提示，不含 IP 位址、網址、帳號、邀請碼或原始錯誤，程式不會自動上傳。

[完整離線部署包（含 Windows 安裝程式）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip.sha256) · [協同教師與 Google 授權說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)

## 專屬網址與換卡操作

真實 IP 和虛擬 IP 均使用同一個專屬網址與 Let’s Encrypt 公開憑證。選好網卡後再啟動，驗證成功後請學生重掃新碼。教師以原帳號開啟有權限的看板。遇憑證警告請停止登入，勿安裝根憑證。

按「停止看板」會停止連線與自動續期，下次須手動啟動。只結束程式會保留啟動設定，下次開啟時重新核對。詳見[連線與隱私說明](docs/PRIVACY.md)。

## 老師抽籤

重新載入已加入的學生只會更新草稿。確認名單後再儲存並開始新一輪，先前抽籤紀錄會保留。請見[抽籤操作](docs/LOTTERY-ROSTER.md)與[板橋版抽籤驗收](docs/releases/v1.0.70-docs-r2-lottery-validation.json)。

## 取消等待後，只有手動啟動才會再試

開板前若在等待 DNS 更新，按「取消等待」可停止本次啟動。一小時後或重開程式都不會自行重試。要繼續時，請核對網卡並按「啟動並開啟我的看板」，首次使用請按「啟動並登入」。

已送出的 DNS 更新不會撤回。網路暫時失敗仍會自動重試。若看板已在運作，取消檢查會保留課堂連線、邀請與憑證續期。若畫面提示無法儲存停止設定，請先檢查磁碟空間及寫入權限，重開程式可能會再試。

部署方統一管理專屬網址，教師無須勾選。真實 IP 和虛擬 IP 都使用 Let’s Encrypt 公開憑證。原網址、教師帳號、看板、附件和備份保留。遇憑證警告請停止登入。

## 選好網卡即可啟動，進度與秒數一目了然

選擇學生可以連到的網卡，按「啟動並開啟我的看板」。網卡下方會顯示目前步驟，每秒更新已等待時間。

換步驟會繼續計時。等待 DNS 更新時可按「取消等待」，重新啟動從 0 秒開始。DNS 的等待上限與整次啟動時間分開顯示。

部署方統一管理專屬網址，教師無須勾選。真實 IP 和虛擬 IP 都使用 Let’s Encrypt 公開憑證。原網址、教師帳號、看板、附件和備份保留。遇憑證警告請停止登入。

## 啟動方式與部署前準備

選好網卡後按啟動按鈕。網卡下方會顯示目前步驟和已等待秒數。換卡時若需等待 DNS 更新，可在同一處取消。

部署前，請由有權代表部署單位的管理者確認並接受 [Let’s Encrypt 訂戶協議](https://letsencrypt.org/documents/LE-SA-v1.8-July-06-2026.pdf)，確認獲准公開所選 IP 並自動申請與續期。啟動時，隨機名稱與所選 IP 會寫入公開 DNS，憑證名稱也會公開。教材留在教師主機。程式不會代個別教師建立同意紀錄。

## 換網卡後以教師帳號開啟看板

換網卡後，請等專屬網址就緒，從啟動程式按「開啟我的看板」。教師不用掃學生 QR 碼。

看板依已登入的帳號和每個看板的授權顯示。若登入逾期，請以原本的教師帳號重新登入。學生請掃本次新碼。

真實 IP、虛擬 IP 都沿用原專屬網址與 Let’s Encrypt 公開憑證。若連到舊網卡，等 DNS 生效再重開看板。遇到憑證警告請停止登入。

## 啟動進度、DNS 等待與自動重試

啟動時顯示網卡、專屬網址、憑證及服務檢查進度。真實 IP 與虛擬 IP 仍使用原專屬網址與 Let’s Encrypt 公開憑證。

切換網卡後，DNS 更新一般最多等待 75 秒，換卡仍有舊值時可續查至 120 秒，可按「取消等待」。已送出的位址變更不會撤回。首次簽發另需時間。公網仍須核對來源。

若瀏覽器拒絕連線，請稍候重載或按「開啟我的看板」。不用停板，遇到憑證警告請停止登入。

## 真實 IP 與虛擬 IP 都能啟用專屬網址

在「教學空間」選擇學生可連到的實體有線或 Wi-Fi 網卡。真實 IP 是公網 IPv4，虛擬 IP 是私有 IPv4。優先使用可達的私有 IP。

核對所選 IP，隨機名稱與 IP 會寫入公開 DNS。公網可能從校外連到，須確認允許公開且能從所選位址直接連線。來源不符時請改選可達的私有網卡。

驗證 Let’s Encrypt 公開憑證後，以原新北市教育帳號登入。保留原專屬網址與教材。更換網卡請重新啟用，只向班級分享當次 QR 碼。


## 一律使用 Let’s Encrypt 公開憑證

在教學空間選擇有線網路或 Wi-Fi 的私有或公網 IPv4，按啟動按鈕。網卡下方會顯示進度和已等待秒數。

隨機子網域和所選 IP 會寫入公開 DNS，教材留在教師主機。驗證通過再登入並分享本次 QR 碼，無須安裝根憑證。

憑證自動續期。無有效憑證時暫停連線，請檢查網路、DNS 和系統時間後重試。原有專屬網址和教材保留，舊 IP 書籤請改掃新碼。

## 畫筆與共作白板九種工具統一紫色指標

在畫筆或共作白板上，畫筆、螢光筆、步驟、直線、箭頭、圖形、蓋章、橡皮擦和框選擦除都使用紫色箭頭。

用箭頭尖端對準要畫、蓋章或擦除的位置。移動畫面時顯示手型，移動底圖時保留移動指標，切回繪圖工具就恢復紫色箭頭。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 登入帳號與 Google Drive 分列對齊

看板上方顯示姓名。連接 Google Drive 後，「登入帳號」與「Google Drive」上下分列，標籤與信箱起點各自對齊。

長信箱可從功能表查看完整內容。切換身分或中斷連接時會更新顯示，原有登入與授權方式不變。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 畫筆與共作白板直線及框選擦除

在看板畫筆或共作白板選「直線」，拖曳預覽，放開即畫出直線。可調整顏色與粗細。

選「框選擦除」並拖出矩形，放開後會整筆移除碰到選框範圍且有權刪除的筆跡與圖形。框在空心圖形內不碰邊線就會保留。原本的橡皮擦仍可擦除單筆。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 畫筆與共作白板幾何及文具圖形

按「畫筆」再選「圖形」。點選矩形、梯形、星形等 12 種幾何圖形，或鉛筆、橡皮擦、圓規、兩款三角板、量角器、直尺等 7 種文具圖形。

點一下放置，或拖曳預覽大小，放開完成。可換顏色和粗細。共作白板依權限同步，兩指平移不誤畫。文具是插圖，橡皮擦圖形不會擦除筆跡。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 看板分區捲動與共作白板多指平移

在長欄位上滾動滑鼠只捲該欄。要捲整頁，將游標移到視窗最右側再滾動。用兩指或三指左右拖曳，看板和下方捲軸會一起移動。

在共作白板上用兩指或三指向任意方向平移。滾輪以游標為中心縮放 10%～600%，按「回復原點」回到 100%。每人視角獨立，唯讀也可操作。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 共作白板縮放、手型平移與回復原點

所有共作者可用畫面滑桿縮放 10%～600%。選手型向四方拖曳，再選畫筆即可在原框外書寫。按「回復原點」回到初始 100%。

每人獨立檢視，底圖、筆跡一起移動。底圖本身仍可另調 10%～500%。唯讀可移動畫面，不可書寫。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 看板首頁與選單全面移除整機備份

「我的看板」、齒輪「看板資料」、Drive 管理及貼文都不提供整機操作、前綴、結果或連結。保留 Drive 授權及教材。

看板資料只提供「備份看板」與「匯入看板」。只列自己擁有的看板，存入 MyPad/Pad，匯入建立副本。

整機僅用啟動程式或雲端工具「資料與備份」。保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 看板選單僅備份及匯入單一看板

齒輪「看板資料」只提供「備份看板」與「匯入看板」。只列登入帳號擁有的看板，匯入建立副本，原看板不變。

單一看板存入 MyPad/Pad。選單不顯示整機操作、前綴、狀態及連結。

整機請從啟動程式或雲端工具的「資料與備份」操作，MyPad/Server 和 612-MyPad-YYYYMMDD-1 等自訂命名保留。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 整機備份自訂檔名前綴

在「資料與備份」選整機備份，輸入班級或科目作為檔名前綴，留空沿用原名。存放位置為 MyPad/Server。

例如填入 612，第一份為 612-MyPad-YYYYMMDD-1，同日再備份為 -2。依臺灣日期及前綴分別編號。

看板資料仍存 MyPad/Pad，原備份可以繼續匯入。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 整機備份與看板資料分流

啟動程式「資料與備份」分為整機備份與看板備份。整機使用 MyPad/Server，名稱為 MyPad-YYYYMMDD-1。

看板選單開啟「看板資料」，按「備份看板」選擇自己擁有的看板，或按「匯入看板」選取備份另建副本。

單板存入 MyPad/Pad，以看板名稱-YYYYMMDD-1 命名。臺灣日期，同日序號遞增。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 文字雲 QR 碼自動縮放

開啟「文字雲」並選擇活動，按「QR 碼／分享」。畫面會自動移到完整的 QR 碼，班級代碼及操作按鈕另行排列。

瀏覽器縮放、調整視窗或旋轉手機後，QR 碼會依可用寬高重新置中，保留四周白邊。

學生掃碼進入同一活動。按「下載 QR 碼圖片」可保存原解析度 PNG，顯示縮放不影響圖片或活動網址。

## 活動捷徑、試教補欄與看板備份

在齒輪的功能開關分別啟用文字雲和老師抽籤，即可從上方直接開啟。學生只能使用文字雲。

測試學生自動分組時勾選「補齊各組專屬欄位」，教師看板會補欄並限制各組投稿。測試身分不加入正式名冊。

看板擁有者從齒輪的「看板資料」選「備份看板」或「匯入看板」。匯入為獨立看板，保留原板。MyPad 下分「Server」及「Pad」，單板按看板名稱、臺灣日期及序號保存。本機先保存 ZIP，已連接 Google Drive 時同步上傳。完整教室請從啟動程式備份或還原。

## 共作白板六款圖章按鈕

開啟可書寫的共作白板，按「蓋章」。工具列會直接顯示好寶寶、冠軍、皇冠、太棒了、加油、創意六款圖章。

點選圖案，綠框會標出目前選擇。點畫布即可蓋印，連續點按可重複使用。要換章，直接點另一款。

切回畫筆會收起圖章。原有作品和小組權限保留，唯讀時隱藏繪圖工具。

## 自動停板與版本更新說明

在「軟體更新」檢視各版更新說明。檢查、下載及取消安裝時仍可繼續上課。

下課後先備份。確認安裝後，啟動程式會自動停止看板及學生連線，無須另外按停止。

可離線查閱自 v1.0.30 起的修正紀錄。

## 清空回收桶

在「我的看板」選「已刪除看板」，清除搜尋條件後按「清空回收桶」。只會刪除您擁有的已刪除看板，包含其中所有人的作品與教材。

只想清理貼文時，進入該看板，從「整理與回收」開啟「我的回收區」，按「清空回收桶」。這裡只處理您在這個看板的已刪除貼文。

請先備份並核對數量。按「取消」可保留內容，按「永久刪除」後無法還原。尚在共用的檔案、原始 Drive 教材與既有備份會保留。

## iPad 掃碼與校內專屬網址

在「教學空間 → 教室網卡」選校內實體網卡，按「啟動並開啟我的看板」，初次使用請按「啟動並登入」。系統透過 dynv6 配發 mypad.dns.army 子網域，公開隨機名稱與所選 IP。教材保留在本機。

驗證通過後，老師先以新北市教育帳號建立教學空間，再讓學生用 Safari 掃本次班級 QR 碼。Let’s Encrypt 憑證自動續期，無須在 iPad 安裝。重開請重掃，換網卡或 IP 後請重新啟用。

跨網段須允許內網路由、DNS 及 TCP 43120。若出現警告請停止，核對校內網路並按「重新檢查」。只使用已驗證的 Let’s Encrypt 專屬網址。

### MyPad 登入資料流向圖

紫色箭頭表示 DNS 查詢，綠色表示校內傳輸與本機儲存，藍色表示外網服務。

[![MyPad 登入資料流向圖。學生掃班級 QR 碼後，Safari 查詢 DNS、核對教師主機憑證，經新北市教育帳號驗證後回到校內看板。教材與作品保存在教師電腦。](docs/installation/assets/login-flow.png)](docs/installation/assets/login-flow.png)

圖中的 QR 碼僅供示意。上課請掃老師當次展示的班級 QR 碼，密碼只在新北市教育帳號官方頁面輸入。

[開啟完整圖檔](docs/installation/assets/login-flow.png) · [霧藍版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#6) · [墨綠版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#6)

## iPhone Safari 登入與班級碼重試

用 iPhone 相機掃描老師投影的班級 QR 碼，在 Safari 依畫面提供的帳號選項登入。首次加入請輸入該看板的六位數班級代碼。

若輸入錯誤，提示會出現在表單內。核對代碼後直接再按「加入班級」，不必等提示消失或重新掃碼。

小螢幕也能看見便利貼張數。橫向使用時可滑動工具列選色。請勿公開班級連結或代碼。

### 發布前固定驗收 · iPhone Safari

安裝相依套件及對應版本的 Playwright WebKit，執行 `npm run build`，再執行 `npm run test:iphone`。每次正式發布前均須通過，缺少引擎、漏跑或失敗時暫停發布。

- 使用 iPhone SE、13 Mini、15、15 Pro Max 直向及 15 橫向的 WebKit 設定，從乾淨工作階段開啟解碼後的看板網址。
- 本版以隔離資料模擬新北市教育帳號登入。檢查取消與重試、回到指定看板、錯碼不加入、正確碼加入及課堂操作。
- 保留每種設定的通過與失敗數。實機相機掃碼、第三方正式授權及真人跨裝置驗證需另外註明結果。

## 共作白板底圖與單張便利貼刪除

授課教師在「功能開關」的「教學活動」開啟「共作白板」，按「畫筆」再選「共作白板」。按「上傳底圖」，選擇 100 MB 以內的 JPG、PNG、WebP、GIF 或 PDF。多頁 PDF 可預覽選頁，按「使用此頁」後只會上傳該頁的圖片。

滑桿可從 10% 調至 500%。按「移動底圖」拖曳，再按一次切回畫筆。「重設底圖」會置中並回到 100%。只有授課教師能設定底圖，更換或移除底圖會保留筆跡。按「收回並發文」後，組員依權限續畫。關閉共作仍可放大唯讀。

在貼文或便利貼白板按「刪除單張便利貼」，選取並核對內容，再按「確認刪除」。教師可以管理全部，學生只能刪除自己的便利貼。刪除最後一張仍保留原貼文、附件與留言。如需收起空白區，請編輯貼文並按「移除空白便利貼區」。

## 隱藏貼文與解除隱藏

備課時，按解答貼文上方的眼睛按鈕。授課教師與協同教師會看到霧化的卡片和「已隱藏」標示。

學生端同步後，整篇貼文會消失，原作者也看不到。已開啟的閱讀畫面會關閉，原附件連結暫時無法使用。

討論後，再按一次同一個按鈕。貼文會在原位恢復，保留留言、附件和便利貼。原有的審核與顯示時間仍然有效。

## 布景、貼文與便利貼的鮮豔配色

開啟「看板外觀」，在「純色」或「漸層」的鮮豔配色中各有 6 款可選。試試「南島晴空」漸層，讓作品在投影時更醒目。

編輯貼文時在顏色選單選擇「鮮豔配色」。便利貼也能選向日黃、莓果紅、亮海藍、鮮翠綠、電光紫和蜜橙橘。可用向日黃標示提問、亮海藍標示解法，並加上文字標籤。

原有布景和淡色仍可使用，更新不會改動舊作品。儲存後可重新整理核對顏色。搬移課程時，請在新電腦上先更新 MyPad，再匯入 ZIP。

## 共作白板關閉後仍可放大唯讀檢視

授課教師可在「功能與設定 → 功能開關 → 教學活動」切換「共作白板」，每個看板預設關閉。關閉後，原本看得到白板貼文的師生仍可點縮圖或「開啟白板 · 唯讀」放大檢視，按「關閉」返回。

關閉時，已開啟的作品也會轉為唯讀。師生都不能新增白板或修改筆跡，畫筆、橡皮擦、復原、清空及共作範圍等工具會隱藏。原有作品與貼文可見範圍不變。牆面畫筆仍可獨立使用。

要繼續共作，請由授課教師重新開啟功能。按「畫筆 → 共作白板」，選欄位及共作範圍，按「收回並發文」。指定小組的白板只讓該組和有權限的教師書寫，學生仍須符合投稿權限及活動時間。等「已儲存」再匯出課程 ZIP，匯入後核對作品並重新指定共作範圍。

## 單列工具列與全頁畫布

看板上方的功能按鈕排成一列。姓名在上、帳號在下。信箱太長時，將滑鼠停在帳號上或開啟功能選單，就能查看完整內容。窄螢幕會收起帳號，部分按鈕移到「⋯」選單。

按右上角「畫筆」，從頁首、標題到頁尾留白都能畫記。先在標題下畫線，再從標題旁拖曳箭頭指向貼文。按「移動」可捲動看板，按「完成」可收起工具列。

頁首和留白的筆跡跟著頁面捲動，貼文標記跟著貼文。等「已儲存」再離開。跨裝置接續教學或匯入含全頁筆跡的課程 ZIP 前，請先更新接收端。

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

MyPad 板橋國小版｜供板橋國小使用的 Windows 共學牆，支援新北市教育帳號登入、分組共作與課堂互動。

[本次發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json) · [註解發布後核對](docs/maintenance/handoff-20261217.json)

[專案](https://github.com/coollinyoung/pcps-mypad-standalone) · [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.86) · [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [安裝檔校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/SHA256SUMS.txt) · [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.zip) · [部署包校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.sha256.txt) · [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) · [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/) · [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) · [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Workshop-v1.0.86-docs-r1.zip) · [簡報校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Workshop-v1.0.86-docs-r1.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) · [共貼教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STICKY-SHARING.md) · [公開驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

[搜尋板橋國小版程式註解](https://coollinyoung.github.io/pcps-mypad-standalone/MyPad-source-index.html?edition=P) · [四版維護導讀](docs/MyPad-maintenance.md) · [1,577 項測試紀錄](docs/maintenance/annotations-20261217.json)

[背景照片與插畫商用授權查核報告](https://coollinyoung.github.io/pcps-mypad-standalone/MyPad-background-licenses.html) · [HTML 原檔](docs/MyPad-background-licenses.html) · [授權紀錄與新增範本](docs/BACKGROUND-LICENSES.md)

新增或替換內建背景圖片前，須逐張確認可供商用及隨軟體散布，並保存來源與授權證明。

## 便利貼多人共貼與分組權限

老師在「功能表 → 功能開關 → 教學活動」開啟「多人共貼便利貼」。新增或打開一篇便利貼白板，確認「這篇開放多人共貼」已勾選。請同組學生各自打開同一篇白板，輸入想法並按「保存便利貼」。

指定組別的欄位只讓該組參與。共用欄位中，教師發的白板可供全班共貼，分組學生發的白板限本人和同組同學。已分組的看板上，未分組學生發的白板只限本人及教師操作。學生只能修改、移動、縮放或刪除自己的便利貼，教師可管理全部。

關閉單篇共貼後，僅教師和仍有投稿權的原作者可貼。關閉看板的「多人共貼便利貼」會套用到所有貼文。兩項預設開啟，仍受便利貼白板總開關、活動時間、欄位與投稿權限限制。

## 使用與更新

使用板橋國小版原本的「軟體更新」，保留原專用資料目錄、HTTPS 與 Drive 授權。請核對安裝檔名含 PCPS。安裝前先備份，覆蓋更新後檢查原班級、作品及附件。

[PDF](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.pdf) · [HTML](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.html) · [TXT](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.txt) · [ZIP](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.zip) · [四版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

[本版驗收範圍](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86.md) · [前一版原文](https://github.com/coollinyoung/pcps-mypad-standalone/blob/7e1dc508a999df598e9d3dc640aa7e8c4fc5cd1a/README.md)

## MyPad 板橋國小版 v1.0.86 教師研習 · 文件修訂 1

[研習首頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/) · [播放霧藍版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [播放墨綠版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) · [程式下載區](https://coollinyoung.github.io/pcps-mypad-standalone/installation/#download) · [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe)

兩色各 51 頁。封面可直接下載本版的 Windows x64 安裝程式。按「開始研習」進入目錄，按「安裝教學」跳到第 4 頁。在板橋國小的教師電腦開啟看板，用新北市教育帳號登入，帶全班分組討論和分享作品。

| 教材 | 下載 | 校驗 |
|---|---|---|
| 單檔 HTML | [霧藍版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/blue.html) · [墨綠版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/forest.html) | [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json) |
| 雙配色簡報 | [簡報 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Workshop-v1.0.86-docs-r1.zip) | [SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Workshop-v1.0.86-docs-r1.zip.sha256) |
| 完整離線部署包 | [離線 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) | [SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) |
| 教師部署包 | [教師 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.zip) | [SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.sha256.txt) |

**投影與分享**　點封面 QR 碼放大，掃描後開啟研習首頁。按「程式下載碼」或簡報工具列的「下載」，可複製安裝檔連結，或放大下載區的 QR 碼並另存 PNG。按 Esc 返回。學生用瀏覽器加入課程，只有教師電腦需要安裝程式。上課用的班級 QR 碼由教師主機另行產生。

**離線使用**　下載任一 HTML 即可播放，圖片與 QR 碼都隨檔保存。完整離線包解壓後開啟 index.html 或 installation/index.html。需要安裝程式時另下載 EXE 或使用含安裝程式的教師部署包。對外下載與帳號登入需要網路。

便利貼共貼與分組權限繼續適用。保留舊附件、原有網址與資料。[公開下載與 QR 碼驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json) 獨立保存於離線包之外。

**板橋國小版 v1.0.86 · 文件修訂 1**

**[四版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)**　[PDF 列印版](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.pdf) · [HTML 網頁版](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.html) · [TXT 純文字版](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.txt) · [ZIP 三檔合集](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.zip)

[離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) · [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.zip) · [部署包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.sha256.txt)

板橋國小 MyPad v1.0.86 · 文件修訂 1

## 測試學生獨立分組與移除、還原學生

按「測試學生」再選「測試學生分組」，或從「功能表」的「班級與資料」開啟「學生分組與欄位投稿權限」。選擇正式或測試名單。12 位測試學生可依序、亂數或手動分組，按「選擇測試學生」即可依組別試用，按「返回授課教師」結束。

在學生總表按姓名旁的「移除」，核對後再確認。移除正式學生會取消此看板資格及組別，保留帳號、作品與其他看板。在「已移除的學生」按「還原」後，請重新指定組別。測試名單的分組、欄位及移除只影響目前分頁。重新整理、清除練習或正式看板更新後再次進入即重設。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) · [四版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md) · [雙配色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/)

## 板橋國小 MyPad v1.0.86

板橋國小專用，沿用校方 Google Drive 設定。請選用 PCPS 安裝程式或派送包。 解壓縮後開啟 index.html。雙配色簡報各 51 頁。

- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe)
- [部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-IT-Deployment-1.0.86.docs.1.zip)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip)
- [獨立 SHA-256 校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [藍色簡報下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/blue.html)
- [綠色簡報下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/forest.html)
- [分組及移除學生教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md)
- [AI 助教](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md)
- [API 串接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md#%E6%88%91%E8%A6%81%E8%AE%93%E5%A4%96%E9%83%A8%E5%B7%A5%E5%85%B7%E7%9B%B4%E6%8E%A5%E9%80%81%E7%A8%BF)
- [教師刪除操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md)
- [Safari](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md)


- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [發布後公開下載核對紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

## 自動分組、學生總表與欄位投稿權限

在「功能表」的「班級與資料」中開啟「學生分組與欄位投稿權限」。等學生登入並加入看板，輸入組數，選「順序分組」或「亂數分組」，按「自動分組」。

36 人分 6 組時，每組 6 人。順序分組依首次加入看板的先後排列。學生總表在姓名旁顯示組別，可手動調整。預設補齊各組專屬欄位。學生只能在自己組和全班共用欄位新增貼文，其他組看不到「＋」。教師仍可在各組投稿。

## 看板工具的圖示與文字對齊

開啟「功能表」→「看板工具」。九個選項使用等寬圖示欄，同一欄的圖示和文字起點一致。窄畫面自動排成單欄。

「指定同儕互評」切換為「我的互評與回饋」，或「欄位顯示設定」更新隱藏數量時，圖示仍保留。長文字換行從文字起點接續。按鈕依原權限顯示。

[Safari 上課說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md) · [安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.86.md) · [四版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

## iPad 與 MacBook 的 Safari 上課支援

學生使用 iPad 或 MacBook 的 Safari，免安裝 Windows 程式。老師在 Windows 主機開啟教學空間。學生用 iPad 掃描班級 QR 碼或在 MacBook 開啟校園網址，以 Safari 登入新北市教育帳號。第一次加入時輸入老師的六位數代碼。請資訊組先確認網路可連到主機並核對 HTTPS 憑證。

輸入貼文後點一次「發布」即可送出。若無法預覽鏡頭，可用裝置相機或選取照片。裝置能讀取的 HEIC／HEIF 相片會先轉成 JPG，讀取失敗可重選 JPG 或 PNG。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[Safari 上課說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md) · [安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.86.md) · [四版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

WebKit 測試使用模擬身分。未用實體 iPad 或 MacBook 驗收真人登入、相機和原生 HEIC 解碼。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

## 教師刪除學生貼文、留言與回覆

授課教師與協同教師可按學生貼文上方的垃圾桶，或展開留言，按姓名旁的「刪除留言」或「刪除回覆」。請先核對作者和內容，再按確認視窗中的刪除按鈕。

貼文移到原作者的回收區，只有原作者能還原，附件和討論會保留。刪除單則留言會保留下方的回覆。老師與原留言者可在「已刪留言」還原，仍須符合活動時間設定。

學生只能刪除自己的內容。老師不能代改學生的文字，也不能刪除另一位老師的貼文。學生檢視維持唯讀。

[刪除與還原說明](docs/TEACHER-DELETION.md) · [本版交付清單](docs/FINAL-DELIVERY-v1.0.86.md)

[Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [程式發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

請在「軟體更新」檢查並下載，下課後再按「結束授課並更新」。不支援線上更新的舊版，請用同一個 Windows 帳號覆蓋安裝，保留課程、附件、登入設定與 HTTPS 憑證。請勿重設或先解除安裝。

## 留言網址與縮圖

更新時請沿用原 Windows 帳號，無須解除安裝。

在留言或回覆貼上以 https://、http:// 或 www. 開頭的網址。送出後，點網址或下方的預覽卡即可另開分頁。舊留言重新載入就會套用，無須重新張貼。

展開留言並捲到連結時，系統才讀取公開網頁的封面、圖片或 YouTube 縮圖。同一則留言的相同目的網址只顯示一張卡片，最多顯示 8 張，其餘網址仍能點擊。網站未提供圖片、需要登入或讀取失敗時，保留網址與可用的網站資訊。

[操作方式與隱私說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COMMENT-LINKS.md)

## 貼文一鍵置頂與移動

有管理權限的老師可按貼文右上角的圖釘置頂，再按一次即可解除。學生可看到置頂標記。

在「欄位」版面拖曳貼文左上角的把手，可調整同一區內的順序或跨欄移動。也能聚焦把手後按上下鍵排序、左右鍵換欄，或在「⋯」選「移動貼文…」。移到另一欄時仍會置頂。若要排進一般貼文，請先解除置頂。

欄位和表格各欄置頂，電子牆將各欄的置頂貼文集中排在前面。時間軸各欄先列出置頂貼文，其餘依建立時間排列。地圖調整清單順序，保留地點座標。置頂不會改變隱藏、排程或審核規則。

[操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-PINNING.md) · [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)

## v1.0.86 功能｜貼文置頂與 AI 助教

在「設定」→「看板工具」→「AI 助教」選「欄位與貼文」，輸入欄位數、貼文總篇數及教學需求。也可選「只建欄位」或「只寫貼文」。

免金鑰練習可選「匯入」→「欄位與貼文範例」→「預覽貼文」。先改欄名、調整貼文歸屬，再按「確認發布」或「確認建立」。

同名可見欄位會沿用，隱藏欄位受保護。每批最多 20 篇，每個看板合計最多 50 欄。復原時貼文移至回收桶，只封存本批新建且未被修改、沒有其他貼文的欄位。

[AI 助教操作與 API 串接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [藍色示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [綠色示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#45)

### Google Drive 桌面授權與 ZIP 備份

**[最終交付清單](docs/FINAL-DELIVERY-v1.0.86.md)** · [下載 Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.86)

在 Windows 管理視窗開啟「資料與備份」，按「授權 Google Drive」。完成後核對信箱，可直接匯出或匯入完整備份 ZIP。桌面與「我的看板」共用有效授權。

備份存入「我的雲端硬碟 → MyPad」，依臺灣日期從 MyPad-20261214-1.zip、MyPad-20261214-2.zip 依序新增，每天從 -1 開始。請等大小與 SHA-256 核對完成。

匯入時可從清單選擇，或按「在 Google Drive 選取其他 ZIP」。檢查通過後仍須確認。還原會取代全部看板，原資料另存保留，取消則維持原狀。還原後請重新登入及授權 Drive。

[Google Drive 操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md) · [霧藍版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#28) · [墨綠版第 28–29 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#28)

授課電腦的管理教師可從「軟體更新」檢查並下載新版，下課後按「結束授課並更新」。更新前會建立並檢查還原點，沿用原網址、登入設定、課程、權限、附件與 HTTPS 憑證。若舊版無法啟動安裝，請完全關閉程式，用原 Windows 帳號覆蓋安裝同一產品。請勿解除安裝或選擇「重設」。

## AI 助教與批次發文

在「設定」→「看板工具」→「AI 助教」選「欄位與貼文」，輸入欄位數、貼文總篇數及教學需求。也可選「只建欄位」或「只寫貼文」。免金鑰練習可選「匯入」→「欄位與貼文範例」→「預覽貼文」。先改欄名、調整貼文歸屬，再按「確認發布」或「確認建立」。

使用 ChatGPT 或 Gemini 網頁可先複製提示詞，再匯入 JSON。直接生成需自備模型 API 金鑰，可能產生費用。請勿輸入學生個資。外部串接預設先送審，看板金鑰限七天，可隨時撤銷，請勿貼入 AI 對話。

[AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [藍色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [綠色版第 45 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#45)

在「看板外觀」的「版面配置」選「地圖」。左側清單依欄位顯示貼文與縮圖。點清單會移到對應圖釘，點圖釘也會選取貼文。手機可從左下角展開清單。未設定地點的貼文集中在下方「未定位」區。

放大看路名、學校與地標。點空白處或拖放彩色圖釘選地點，選名稱會保留原落點。請用公共場所練習，避免分享住家位置。「街道」會連線載入圖資，按「查附近門牌」才會把約略座標送到 Photon。關閉「街道」仍可用內建地圖及自訂名稱。

[地圖貼文教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/MAP.md) · [霧藍版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#44) · [墨綠版第 44 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#44)

變更設定、發布貼文、留言或按讚時，看板上方不再出現白色長條，貼文位置也不會被往下推。一般結果仍可用螢幕閱讀器聽取。操作失敗或需要手動處理時，請查看左下角的提示。按「×」即可關閉。

[五種版面教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md) · [簡報示範](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#43)

按右上角齒輪，選「看板外觀」→「版面配置」。點選版面即可預覽，等「已保存」出現，全班就會套用同一種版面。

「欄位」可拖曳整理貼文。「電子牆」把各欄貼文排在一起，卡片會標示欄名。「表格」依欄位分組，每篇貼文一列。「時間軸」依欄位展開，各欄按建立時間從左向右排列。「地圖」依地點呈現貼文，未設定座標的貼文保留在「未定位」區。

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

[欄位顯示設定](docs/SECTION-VISIBILITY.md) · [簡報第 39 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#39)

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

## 安裝、教學與維護

- [安裝說明](docs/INSTALL.md)／[線上更新與復原](docs/ONLINE-UPDATE.md)
- [安裝教學與雙配色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)／[完整離線說明包（文件修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.zip) · [SHA-256 清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) · [原始發布校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Guide-1.0.86.docs.1.sha256.txt) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.86-docs-r1-publication.json)
- [學生首頁與加入課程](docs/STUDENT-HOME.md)／[HTTPS 信任](docs/HTTPS.md)
- [資訊組派送](docs/SCHOOL-DEPLOYMENT.md)／[課程 ZIP 轉移](docs/TEACHER-COURSE-TRANSFER.md)
- [教師 Drive](docs/TEACHER-GOOGLE-DRIVE.md)／[課程簡報與課後下載](docs/COURSE-PRESENTATIONS.md)
- [本版驗證](docs/releases/v1.0.86-validation.json)／[歷史驗收與限制](docs/VALIDATION.md)
- ／

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId `tw.pcps.mypad.standalone`；產品 `PCPS MyPad`；資料 `%APPDATA%/PCPS MyPad/data`；HTTPS 43120。兩個 Windows 版本各自保存 Google Drive 用戶端與更新公鑰，不混用。

新北教育帳號負責登入，Google Drive 只供教師自選教材、備份與課後分享。從主入口登入可在「我的看板」選課，掃班級 QR 碼登入會直接回到該課程。首次加入請輸入該看板的六位數代碼。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次更新沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。雲端版不要改動，ilovecoollin 測試維持停止。舊版 Release 與文件修訂保留歷史快照，不覆寫。

開發：Node.js／Electron、JavaScript、HTML／CSS、SQLite；`npm run build` 建置，`npm test` 驗證，發布程序見操作指引。

校方 Google 專案 `pcps-mypad`，維護帳號 `mypad@pcps.ntpc.edu.tw`；維持原新北登入資格，不另加校籍白名單。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
