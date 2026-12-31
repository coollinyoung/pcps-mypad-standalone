# MyPad 四版本最終交付清單

## MyPad 板橋國小版 v1.0.86

[安裝檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Setup-1.0.86-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.86/MyPad-PCPS-Offline-v1.0.86.zip.sha256)

教師可在「課堂教學」追蹤進度、設定作品公開時機、分組討論、切換教學階段、退回重交、同步倒數及收集離堂回饋。

下課後先備份，使用原版別的軟體更新，保留原網址、帳號與教學資料。

## 歷次交付

## MyPad 板橋國小版 v1.0.85

[安裝檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.85/MyPad-PCPS-Setup-1.0.85-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.85/MyPad-PCPS-Offline-v1.0.85.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.85/MyPad-PCPS-Offline-v1.0.85.zip.sha256)

上課前可檢查連線、預演備份還原和測試 AI 模型。教師可收藏常用工具、合併共作筆畫並各自復原。

下課後先備份，使用原版別的軟體更新，保留原網址、帳號與教學資料。

## 歷次交付

## MyPad 板橋國小版 v1.0.84

[安裝檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.84/MyPad-PCPS-Setup-1.0.84-x64.exe) · [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.84/MyPad-PCPS-Offline-v1.0.84.zip) · [校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.84/MyPad-PCPS-Offline-v1.0.84.zip.sha256)

便利貼和 AI 助教可保留草稿，評量區分繳交狀態、保護覆核與引導設定，貼文標題和內文一起檢查。大型課程可匯出 ZIP，複製看板可清除、沿用或平移時間。

下課後先備份，使用原版別的軟體更新，保留原網址、帳號與教學資料。

## 歷次交付

## 換網卡首次連線提示與 DNS 更新重試

換卡按下啟動就顯示完整提示。DNS 位址更新暫時失敗時倒數 10 秒再試，含首次最多 3 次，成功即停，可按「取消等待」。首次連線即顯示「換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...」下方另列次數或倒數。例如第 25 秒遇到暫時失敗，約第 35 秒進行第 2 次。若網卡變動、限流、遭拒或結果不明，請依診斷處理。更新確認後等待 DNS 解析通常最多 75 秒，仍查到舊位址時可延至 120 秒。

同一台教師電腦、同一瀏覽器成功載入新版入口後，支援 Service Worker 的瀏覽器可在原分頁重試入口連線，含首次最多 3 次，每次失敗後等 10 秒。已交給瀏覽器時可停止載入或關閉分頁。若仍遭拒，請先核對網卡再按「開啟我的看板」。不必刪除教室，遇到憑證警告請停止登入。

保留原專屬網址、教師帳號、教材、附件及備份。真實 IP、虛擬 IP 均使用 Let’s Encrypt 公開憑證。學生請重掃當次新碼。

## 換網卡後約 8 秒就顯示「DNS 位址更新未通過」

先前共用登入站已修正 DNS 位址更新逾時。本次的拒絕連線重試功能需更新教師主機程式。

先前登入站向 DNS 業者查詢或寫入時，每次請求最多等 8 秒。業者即使已寫入，回覆較慢也可能顯示失敗。現在整段位址更新共用 25 秒上限，成功就往下進行。寫入結果不明時只讀回核對，不重送寫入。服務拒絕或限流仍可能提早結束。

四版相關自動測試 189 項全部通過（共用服務及 Windows 免啟用碼版 129、本機版 21、板橋國小版 21、macOS 版 18）。原登入站 8 項線上檢查在部署後兩輪均符合預期。校內實機、正式 DNS 寫入與同步、真人登入及受管 iPad 另列補測。

## 換網卡後重新連線與 DNS 等待改善

請選學生可連到的實體網卡。若專屬網址更新未確認，請先看啟動診斷，確認網路已連線。若換卡後已確認更新但仍查到舊位址，會從 75 秒延長至最多 120 秒，只重查 DNS，可取消。

私有 IP 更新若尚未建立連線，可在核對原網卡後重連一次。送出結果不明、拒絕或限流時不自動重送。等滿仍未解析成功時，保持程式開啟，約一分鐘後再按啟動。原教室及相同私有網卡兩分鐘內首次手動重試可只重查 DNS。若仍失敗，請資訊組核對校內 DNS，並請維護人員比對權威 DNS。

保留原專屬網址、教師帳號、教材及備份。真實 IP 和虛擬 IP 均核對 DNS、公開憑證及 HTTPS。學生請掃當次新碼。不要略過安全警告。

[本版 v1.0.83 下載與驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.83.md)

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

## 歷次交付紀錄（保留當時版本）

[本版 v1.0.74 下載與驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.74.md)

## 學生參與統計

教師開啟「功能與設定」→「看板工具」→「學生參與統計」，即可查看全班的貼文、便利貼、按讚、留言及收到的讚與留言。零參與的學生也會列出。

停在數字上預覽明細，點選可定位原貼文、回覆或便利貼。觸控裝置先點數字，再選「查看原文」。可依姓名、組別或次數排序，依欄位、活動、指定貼文和表情篩選。

按「匯出 Excel」下載統計、明細與範圍。投影前先開啟「匿名投影」，只顯示代號與數字，匯出也會隱藏姓名、組別和原文。報表限授課與協同教師查閱，按「重新整理」可更新資料。

## 歷次交付紀錄（保留當時版本）

2026 年 12 月 17 日 · Windows x64　｜　ZIP 內含 PDF、HTML 與 TXT 清單。安裝程式、部署包及簡報請用清單中的連結下載。

[PDF 列印版](https://coollinyoung.github.io/mypad-standalone/delivery/MyPad-20261216.pdf) · [HTML 網頁版](https://coollinyoung.github.io/mypad-standalone/delivery/MyPad-20261216.html) · [TXT 純文字版](https://coollinyoung.github.io/mypad-standalone/delivery/MyPad-20261216.txt) · [ZIP 三檔合集](https://coollinyoung.github.io/mypad-standalone/delivery/MyPad-20261216.zip)

## 便利貼多人共貼與分組權限

老師在「功能表 → 功能開關 → 教學活動」開啟「多人共貼便利貼」。新增或打開一篇便利貼白板，確認「這篇開放多人共貼」已勾選。請同組學生各自打開同一篇白板，輸入想法並按「保存便利貼」。

指定組別的欄位只讓該組參與。共用欄位中，教師發的白板可供全班共貼，分組學生發的白板限本人和同組同學。已分組的看板上，未分組學生發的白板只限本人及教師操作。學生只能修改、移動、縮放或刪除自己的便利貼，教師可管理全部。

關閉單篇共貼後，僅教師和仍有投稿權的原作者可貼。關閉看板的「多人共貼便利貼」會套用到所有貼文。兩項預設開啟，仍受便利貼白板總開關、活動時間、欄位與投稿權限限制。

## 測試學生分組、移除與還原學生

1. 分組　按「測試學生」→「測試學生分組」，輸入 3 組，選順序或亂數，再按「自動分組」。順序分組時，01–04、05–08、09–12 各成一組。
2. 切換身分　按「選擇測試學生」，保留「依分組名單」。學生只能在自己組或共用欄位投稿。體驗完按「返回授課教師」。
3. 移除　到「功能表」→「班級與資料」→「學生分組與欄位投稿權限」。先核對名單，再按學生姓名旁的「移除」→「確認移除」。
4. 還原　展開「已移除的學生」或「已移除的測試學生」，按「還原」並確認。還原後為未分組，請重新指定組別。

測試學生的練習只保留在目前分頁。移除正式學生會取消該生在本看板的資格與組別，且無法用原班級代碼重加。原帳號、作品及其他看板都會保留。 若雲端版的學生尚未加入看板，只移除 Classroom 匯入項目時，請用重新匯入的方式恢復。

## MyPad 免啟用碼版 · v1.0.10 · 文件修訂 3

[便利貼共貼與分組操作說明](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/STICKY-SHARING.md)

[研習首頁](https://coollinyoung.github.io/cloudlogin-mypad/START-HERE.html) · [程式下載區](https://coollinyoung.github.io/cloudlogin-mypad/START-HERE.html#download) · [霧藍版](https://coollinyoung.github.io/cloudlogin-mypad/MyPad-Workshop.html) · [墨綠版](https://coollinyoung.github.io/cloudlogin-mypad/MyPad-Workshop-forest.html) · [雙色 ZIP](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-School-Login-Workshop-v1.0.10-docs-r1.zip) · [簡報校驗](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-School-Login-Workshop-v1.0.10-docs-r1.zip.sha256) · [本次驗收](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/releases/v1.0.10-docs-r3-publication.json)

跨校研習、在家備課，或讓師生用 Google 與新北市教育帳號登入。 教師選好網卡後即可啟動，免輸入啟用碼。課程與作品保留在 Windows 教師主機。 解壓後的完整離線包入口為 START-HERE.html。

- **版本與安裝**　[GitHub 專案](https://github.com/coollinyoung/cloudlogin-mypad) · [正式發布 v1.0.10](https://github.com/coollinyoung/cloudlogin-mypad/releases/tag/v1.0.10) · [研習教學](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/WORKSHOP.md) · [主機設定](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/WINDOWS-PILOT.md)
- **Windows 與完整部署包**　[Windows 安裝程式 EXE](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-School-Login-Setup-1.0.10-x64.exe) · [Windows 安裝程式 校驗檔](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/SHA256.txt) · [教師部署包與完整離線部署包 ZIP](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-School-Login-1.0.10-docs-r3.zip) · [教師部署包與完整離線部署包 校驗檔](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-School-Login-1.0.10-docs-r3.sha256.txt)
- **教學簡報**　[墨綠 HTML（53 頁）](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-Workshop-forest-docs-r1.html) · [霧藍 HTML（53 頁）](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-Workshop-blue-docs-r1.html) · [快速導覽 PowerPoint（15 頁）](https://github.com/coollinyoung/cloudlogin-mypad/releases/download/v1.0.10/MyPad-Workshop-1.0.10.pptx)
- **學生操作**　[完整操作說明](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/TEST-STUDENTS.md) · [測試學生分組](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/TEST-STUDENTS.md#%E5%B0%87-12-%E4%BD%8D%E6%B8%AC%E8%A9%A6%E5%AD%B8%E7%94%9F%E5%88%86%E6%88%90-3-%E7%B5%84) · [移除與還原學生](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/TEST-STUDENTS.md#%E7%A7%BB%E9%99%A4%E6%88%96%E9%82%84%E5%8E%9F%E5%AD%B8%E7%94%9F)
- **教學與驗收**　[測試學生操作](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/ACCEPTANCE.md) · [文件修訂驗收](https://github.com/coollinyoung/cloudlogin-mypad/blob/main/docs/releases/v1.0.10-docs-r3-publication.json)

## MyPad 雲端版 · v0.2.100 · 工具 0.1.32 · 文件修訂 3

[便利貼共貼與分組操作說明](https://github.com/coollinyoung/mypad/blob/main/docs/STICKY-SHARING.md)

[研習首頁](https://coollinyoung.github.io/mypad/) · [藍白版](https://coollinyoung.github.io/mypad/workshop/MyPad-workshop-blue.html) · [墨綠版](https://coollinyoung.github.io/mypad/workshop/MyPad-workshop-green.html) · [安裝說明](https://coollinyoung.github.io/mypad/cloud-installer/)

[Windows 安裝程式](https://github.com/coollinyoung/mypad/releases/download/cloud-installer-v0.1.32/MyPad-Cloud-Installer-0.1.32-x64.exe) · [下載藍白 HTML](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-workshop-blue.html) · [下載墨綠 HTML](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-workshop-green.html) · [完整離線部署包](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-Workshop-v0.2.100-docs-r3.zip) · [SHA-256](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-Workshop-v0.2.100-docs-r3.zip.sha256)

教師用自己的 Google 帳號部署，課程與作品保存在 Google Drive。 一般教師使用 Windows 雲端工具。熟悉 Google Apps Script 的教師也可手動部署。 解壓後的完整離線包入口為 START.html。

- **版本與安裝**　[GitHub 專案](https://github.com/coollinyoung/mypad) · [正式發布 v0.2.100](https://github.com/coollinyoung/mypad/releases/tag/v0.2.100) · [Windows 雲端工具 0.1.32 發布頁](https://github.com/coollinyoung/mypad/releases/tag/cloud-installer-v0.1.32) · [安裝教學](https://coollinyoung.github.io/mypad/cloud-installer/)
- **Windows 雲端工具**　[Windows 雲端工具 0.1.32 EXE](https://github.com/coollinyoung/mypad/releases/download/cloud-installer-v0.1.32/MyPad-Cloud-Installer-0.1.32-x64.exe) · [Windows 雲端工具 0.1.32 校驗檔](https://github.com/coollinyoung/mypad/releases/download/cloud-installer-v0.1.32/SHA256SUMS.txt)
- **教師手動部署**　[教師手動部署包 ZIP](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-v0.2.100.zip) · [教師手動部署包 校驗檔](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-v0.2.100.zip.sha256)
- **完整離線部署包**　[完整離線部署包 ZIP](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-Workshop-v0.2.100-docs-r3.zip) · [完整離線部署包 校驗檔](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-Workshop-v0.2.100-docs-r3.zip.sha256)
- **教學簡報**　[藍色簡報 線上版](https://coollinyoung.github.io/mypad/workshop/MyPad-workshop-blue.html) · [藍色簡報 離線下載](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-workshop-blue.html) · [綠色簡報 線上版](https://coollinyoung.github.io/mypad/workshop/MyPad-workshop-green.html) · [綠色簡報 離線下載](https://github.com/coollinyoung/mypad/releases/download/v0.2.100/MyPad-workshop-green.html)
- **學生操作**　[完整操作說明](https://github.com/coollinyoung/mypad/blob/main/docs/TEST-STUDENTS.md) · [測試學生分組](https://github.com/coollinyoung/mypad/blob/main/docs/TEST-STUDENTS.md#%E5%B0%87-12-%E4%BD%8D%E6%B8%AC%E8%A9%A6%E5%AD%B8%E7%94%9F%E5%88%86%E6%88%90-3-%E7%B5%84) · [移除與還原學生](https://github.com/coollinyoung/mypad/blob/main/docs/TEST-STUDENTS.md#%E7%A7%BB%E9%99%A4%E6%88%96%E9%82%84%E5%8E%9F%E5%AD%B8%E7%94%9F)
- **教學與驗收**　[測試學生操作](https://github.com/coollinyoung/mypad/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/mypad/blob/main/docs/VALIDATION.md) · [正式發布驗收](https://github.com/coollinyoung/mypad/blob/main/docs/releases/v0.2.100-docs-r1-publication.json) · [文件修訂驗收](https://github.com/coollinyoung/mypad/blob/main/docs/releases/v0.2.100-docs-r3-publication.json)
- **功能說明**　[分組與欄位投稿權限](https://github.com/coollinyoung/mypad/blob/main/docs/STUDENT-GROUPS.md) · [AI 助教與 API 教學](https://github.com/coollinyoung/mypad/blob/main/docs/AI-ASSISTANT.md)
- **延伸閱讀**　[API 串接](https://github.com/coollinyoung/mypad/blob/main/docs/AI-ASSISTANT.md#%E6%88%91%E8%A6%81%E8%AE%93%E5%A4%96%E9%83%A8%E5%B7%A5%E5%85%B7%E7%9B%B4%E6%8E%A5%E9%80%81%E7%A8%BF) · [教師刪除操作](https://github.com/coollinyoung/mypad/blob/main/docs/TEACHER-DELETION.md) · [Safari](https://github.com/coollinyoung/mypad/blob/main/docs/SAFARI.md)

## MyPad 本機版 · v1.0.48 · 文件修訂 3

[便利貼共貼與分組操作說明](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/STICKY-SHARING.md)

[研習首頁](https://coollinyoung.github.io/mypad-standalone/installation/) · [程式下載區](https://coollinyoung.github.io/mypad-standalone/installation/#download) · [霧藍版](https://coollinyoung.github.io/mypad-standalone/installation/blue.html) · [墨綠版](https://coollinyoung.github.io/mypad-standalone/installation/forest.html) · [雙色 ZIP](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-NTPC-Workshop-v1.0.48-docs-r1.zip) · [簡報校驗](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-NTPC-Workshop-v1.0.48-docs-r1.zip.sha256) · [本次驗收](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/releases/v1.0.48-docs-r3-publication.json)

使用新北市教育帳號授課，課程與作品保存在教師電腦。 一般教師下載 Standalone 安裝程式。多台電腦統一安裝可選 NTPC 教師部署包。 解壓後的完整離線包入口為 index.html。

- **版本與安裝**　[GitHub 專案](https://github.com/coollinyoung/mypad-standalone) · [正式發布 v1.0.48](https://github.com/coollinyoung/mypad-standalone/releases/tag/v1.0.48) · [安裝教學](https://coollinyoung.github.io/mypad-standalone/)
- **Windows 安裝程式**　[Windows 安裝程式 EXE](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-Standalone-Setup-1.0.48-x64.exe) · [Windows 安裝程式 校驗檔](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/SHA256SUMS.txt)
- **教師部署包**　[教師部署包 ZIP](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-NTPC-IT-Deployment-1.0.48.docs.3.zip) · [教師部署包 校驗檔](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-NTPC-IT-Deployment-1.0.48.docs.3.sha256.txt)
- **完整離線部署包**　[完整離線部署包 ZIP](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-Standalone-Guide-1.0.48.docs.3.zip) · [完整離線部署包 校驗檔](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/MyPad-Standalone-Guide-1.0.48.docs.3.sha256.txt)
- **教學簡報**　[藍色簡報 線上版](https://coollinyoung.github.io/mypad-standalone/installation/blue.html) · [藍色簡報 離線下載](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/blue.html) · [綠色簡報 線上版](https://coollinyoung.github.io/mypad-standalone/installation/forest.html) · [綠色簡報 離線下載](https://github.com/coollinyoung/mypad-standalone/releases/download/v1.0.48/forest.html)
- **學生操作**　[完整操作說明](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [測試學生分組](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/TEST-STUDENTS.md#%E5%B0%87-12-%E4%BD%8D%E6%B8%AC%E8%A9%A6%E5%AD%B8%E7%94%9F%E5%88%86%E6%88%90-3-%E7%B5%84) · [移除與還原學生](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/TEST-STUDENTS.md#%E7%A7%BB%E9%99%A4%E6%88%96%E9%82%84%E5%8E%9F%E5%AD%B8%E7%94%9F)
- **教學與驗收**　[測試學生操作](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/VALIDATION.md) · [正式發布驗收](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/releases/v1.0.48-docs-r1-publication.json) · [文件修訂驗收](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/releases/v1.0.48-docs-r3-publication.json)
- **功能說明**　[分組與欄位投稿權限](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/STUDENT-GROUPS.md) · [AI 助教與 API 教學](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/AI-ASSISTANT.md)
- **延伸閱讀**　[API 串接](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/AI-ASSISTANT.md#%E6%88%91%E8%A6%81%E8%AE%93%E5%A4%96%E9%83%A8%E5%B7%A5%E5%85%B7%E7%9B%B4%E6%8E%A5%E9%80%81%E7%A8%BF) · [教師刪除操作](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [Safari](https://github.com/coollinyoung/mypad-standalone/blob/main/docs/SAFARI.md)

## MyPad 板橋國小版 · v1.0.30 · 文件修訂 3

[便利貼共貼與分組操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STICKY-SHARING.md)

[研習首頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/) · [程式下載區](https://coollinyoung.github.io/pcps-mypad-standalone/installation/#download) · [霧藍版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) · [雙色 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Workshop-v1.0.30-docs-r1.zip) · [簡報校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Workshop-v1.0.30-docs-r1.zip.sha256) · [本次驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.30-docs-r3-publication.json)

板橋國小專用，使用新北市教育帳號及校方專屬的備份設定。 請認明檔名中的 PCPS。這個版本有獨立的資料目錄與 Google Drive 授權設定。 解壓後的完整離線包入口為 index.html。

- **版本與安裝**　[GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) · [正式發布 v1.0.30](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.30) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- **Windows 安裝程式**　[Windows 安裝程式 EXE](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Setup-1.0.30-x64.exe) · [Windows 安裝程式 校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/SHA256SUMS.txt)
- **教師部署包**　[教師部署包 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-IT-Deployment-1.0.30.docs.3.zip) · [教師部署包 校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-IT-Deployment-1.0.30.docs.3.sha256.txt)
- **完整離線部署包**　[完整離線部署包 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Guide-1.0.30.docs.3.zip) · [完整離線部署包 校驗檔](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Guide-1.0.30.docs.3.sha256.txt)
- **教學簡報**　[藍色簡報 線上版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [藍色簡報 離線下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/blue.html) · [綠色簡報 線上版](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) · [綠色簡報 離線下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/forest.html)
- **學生操作**　[完整操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [測試學生分組](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md#%E5%B0%87-12-%E4%BD%8D%E6%B8%AC%E8%A9%A6%E5%AD%B8%E7%94%9F%E5%88%86%E6%88%90-3-%E7%B5%84) · [移除與還原學生](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md#%E7%A7%BB%E9%99%A4%E6%88%96%E9%82%84%E5%8E%9F%E5%AD%B8%E7%94%9F)
- **教學與驗收**　[測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [正式發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.30-docs-r1-publication.json) · [文件修訂驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.30-docs-r3-publication.json)
- **功能說明**　[分組與欄位投稿權限](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-GROUPS.md) · [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md)
- **延伸閱讀**　[API 串接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md#%E6%88%91%E8%A6%81%E8%AE%93%E5%A4%96%E9%83%A8%E5%B7%A5%E5%85%B7%E7%9B%B4%E6%8E%A5%E9%80%81%E7%A8%BF) · [教師刪除操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [Safari](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md)

---

[歷史清單 · 三版本](https://coollinyoung.github.io/mypad/delivery/MyPad-20261214.html)

MyPad由板橋國小 楊凱文製作　[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
