# 板橋國小 MyPad AI 接手提示詞

文件修訂 2（2026-12-11）：程式仍為 v1.0.5。[完整離線說明包（文件修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip)／[獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.sha256.txt)。本次僅同步文件，安裝程式、更新清單及既有公開資產不變，不需為文件修訂重新安裝。

下方文字區塊逐字保存使用者指定的上一則「文件修訂 1」完整提示詞。原文中的文件修訂 1 網址、9 項資產及驗收敘述是當時快照；本次最新完整包為上方文件修訂 2，Release 新增修訂 2 ZIP 與獨立校驗碼後共 11 項資產。原文未改寫；後續接手請連同本段修訂說明一起閱讀，使用上方最新離線包。

原文 SHA-256（UTF-8、LF、含末尾換行）：`13929e43c1bbfc10cd6994fc313ff786529a7ba2c215407051c66e6841265a34`。核對與範圍見 [文件修訂 2 紀錄](releases/v1.0.5-docs.2.md)；程式發布後下載驗收見 [既有證據](releases/v1.0.5-postrelease.json)。學生真人跨裝置登入仍略過，雲端版不要改動。

```text
請接手板橋國小 MyPad v1.0.5「文件修訂 1」。

先讀取下列必讀文件，核對 GitHub main、正式 Release、package.json 與 git status，保留既有未提交異動。先確認目前狀態，再執行我接下來交辦的工作。

一、版本、工作範圍與重要限制

- 維護產品：pcps-mypad-standalone。
- 目前正式發布版本：v1.0.5。
- 文件修訂：1，日期 2026-12-11。
- 程式發布提交：234e015c3dc2ee9604f88e5f8094a0d959ce59fa。
- 文件修訂不變更安裝程式及更新清單，已安裝 v1.0.5 者不需為文件修訂重新安裝。
- 雲端版 mypad／github-workshop-publish 不要改動。
- ilovecoollin 雲端測試維持刪除／停止，不恢復或重新測試。
- 學生真人跨裝置登入測試仍維持略過，不得寫成已通過。
- 原本機版 mypad-standalone 是另一個獨立產品；未另行要求時，不修改它。
- 不可混用兩版的 Google 用戶端、安裝識別、資料目錄、HTTPS 埠或更新簽章金鑰。
- 正式教師資料與憑證不得拿來做破壞性測試。

二、GitHub、下載與必讀文件

GitHub：
https://github.com/coollinyoung/pcps-mypad-standalone

正式 Release：
https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.5

Windows x64 安裝程式：
https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Setup-1.0.5-x64.exe

最新完整離線說明包（文件修訂 1）：
https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.1.zip

文件修訂 1 獨立 SHA-256 校驗碼：
https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.1.sha256.txt

原程式發布資產 SHA-256：
https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/SHA256SUMS.txt

安裝教學首頁：
https://coollinyoung.github.io/pcps-mypad-standalone/installation/

霧藍光白簡報：
https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html

墨綠米金簡報：
https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html

本機工作目錄：
C:/Users/user/Desktop/Mypad/pcps-mypad-standalone

必讀文件：

README：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md

安裝說明：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md

線上更新：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md

AI 工作交接手冊：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md

AI 接手提示詞：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md

驗收紀錄：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md

本版結構化驗收結果：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.5-validation.json

發布後公開下載驗收：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.5-postrelease.json

最終交付清單：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.5.md

安裝、更新與移除的資料政策：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md

HTTPS：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md

學生首頁：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md

新北登入：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md

登入診斷：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md

資訊組派送：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md

架構：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md

教師 Google Drive：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md

Drive 發布設定：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md

課程轉移：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md

課後簡報：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md

隱私說明：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md

三、此次更新安裝修正

使用者按「結束授課並更新」後，舊 MyPad 關閉，但新版安裝沒有啟動。

原因是舊版直接由 Node 啟動 PowerShell，再呼叫 unref，仍可能在桌面父程序退出時一起被終止。安裝檔其實已下載完成，但更新程序沒有存活到執行安裝。

v1.0.5 改為：
1. 用 Windows Start-Process 啟動獨立更新程序。
2. 收到相符的 PID 啟動回報後，桌面才結束授課並退出。
3. 獨立程序接續校驗安裝檔、執行備份與 NSIS 安裝。
4. 安裝完成後自動重新開啟 MyPad。

另新增：
- 「開啟下載資料夾」按鈕。
- 顯示實際更新資料夾。
- 重啟後重新檢查更新，可重驗並沿用完整下載檔。
- 安裝階段及結果紀錄，方便追查中斷位置。

預設下載位置：
%APPDATA%\PCPS MyPad\updates

每份安裝檔位於：
download-隨機字串\MyPad-Setup.exe

不是 Windows「下載」資料夾。

快取沿用前必須重新驗證簽章、版本、網址、大小及 SHA-256。半成品、遭修改或不符合最新清單的檔案不得安裝。

保留 60 秒停傳逾時與 30 分鐘下載上限；重新下載不是斷點續傳。

update-install-log.json 記錄階段，update-result.json 記錄結果，不記錄課程或權杖。

四、首次需覆蓋安裝

從受影響舊版升級到 v1.0.5，請先：
1. 從板橋國小版正式 Release 下載新版 EXE。
2. 完全關閉 PCPS MyPad。
3. 覆蓋安裝新版。
4. 不先解除安裝，不勾選重設。

舊版正在執行的啟動錯誤，無法只靠下載尚未執行的新安裝檔修正。完成這次覆蓋安裝後，後續更新才會使用修正後的接續流程。

不得使用原本機版安裝程式覆蓋板橋國小版。
不得宣稱尚未修正的舊版已能自行完成這次升級。
已安裝 v1.0.5 者，不需為「文件修訂 1」再次安裝。

五、驗收結果與證據界線

本版完成：
- 181 項自動測試通過，0 失敗。
- 正式封裝 132 個來源檔一致。
- 正式封裝兩次啟動與資料保存檢查通過。
- 雙配色各 39 頁，桌機、手機尺寸與離線操作檢查通過。

完整安裝接續驗收：
- 使用 tools/verify-update-handoff.mjs。
- 從修正版 v1.0.5 升級到隔離測試用的合成 v1.0.6。
- 合成 v1.0.6 未發布，不可當作正式版本。
- 從桌面按鈕完成下載 100%。
- 取消安裝後仍可授課。
- 確認更新後，舊 Electron 真正退出。
- 由桌面啟動的獨立程序自行完成真實 NSIS 安裝，exit 0。
- 自動重新開啟新版，HTTPS 請求及重整成功。
- 沒有單獨補跑 runner，也沒有編輯安裝範圍檔。
- 更新前備份逐檔校驗通過。
- 2 個看板、1 份附件、有效 session、加密設定及 HTTPS CA 均保留。

更正前版驗收解讀：
v1.0.4 當時在舊程式結束後另外執行 runner，只證明安裝器及資料保存，沒有證明桌面能完整交接更新工作。先前歸因於 Playwright 清理子程序並不充分；本次已用獨立 Node 父程序重現舊啟動方式失敗。不得再把分段測試寫成完整一鍵更新成功。

發布後另已確認：
- v1.0.5 是正式 Release。
- 原程式發布有 7 項資產，發布工具逐項下載並核對 SHA-256。
- 公開安裝檔以產品更新器完成下載，狀態 ready、100%，簽章及 SHA-256 通過。
- 公開下載測試沒有在正式教師資料上執行安裝器。
- GitHub Pages 首頁、安裝教學首頁與簡報內容符合來源。

文件修訂 1：
- 在同一 Release 另新增 docs.1.zip 與獨立校驗碼，共 9 項資產。
- 原 7 項公開資產及程式發布標籤保留不變。
- 修訂包已重新公開下載並核對 SHA-256。
- 完整離線包內的 AI 提示詞與交接文件，已與 GitHub 核對一致。
- README 與安裝教學首頁已連至本版最終交付清單。
- 最終交付清單與教學首頁已使用文件修訂 1 離線包。
- 舊提示詞區塊內的原始 ZIP 網址與「7 項資產」屬於程式發布歷史快照；最新交接應使用 docs.1.zip。

本機發布後證據：
artifacts/update-public-download.json
artifacts/update-publication-verified.json

文件修訂驗證紀錄：
artifacts/handoff-docs-1/published.json
artifacts/handoff-docs-1/pages-verified.json
artifacts/handoff-docs-1/verified.json

限制：
- 完整安裝接續使用獨立產品識別、虛構師生、本機傳輸及測試簽章。
- 完整流程在個人安裝範圍驗收；所有使用者安裝的 UAC 提升流程未重做完整端到端驗收。
- 學生真人跨裝置登入測試仍略過。
- 本次未重做新北／Google 真人授權、手機憑證信任、第二台實體 Windows、全校派送或 250 人負載。
- 桌機／手機尺寸檢查不能代替真人手機登入驗收。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成，不得改寫成 v1.0.5 重新完成真人驗收：
https://github.com/coollinyoung/pcps-mypad-standalone/blob/efee7a6f50df32d9c4824c81adacf8b360f342d6/docs/releases/v1.0.2-first-setup.md

該次正式資料為 1 看板、0 附件；另有隔離資料 9 看板、13 附件，不可混用或移植成此次驗收數量。

六、資料保留與學校版設定

一般安裝、同版重裝與更新都保留：
- 課程及貼文。
- 附件。
- 登入設定。
- HTTPS 憑證。

更新前自動備份；備份失敗停止更新。
不在上課中強制安裝或重啟。
只有使用者明確重設或解除安裝，才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

產品設定：
- appId：tw.pcps.mypad.standalone
- productName：PCPS MyPad
- 資料：%APPDATA%\PCPS MyPad\data
- HTTPS 埠：43120
- 學校 Google Drive 專案：pcps-mypad
- 專案管理帳號：mypad@pcps.ntpc.edu.tw

不得回退作者原 Google 用戶端。
維持原新北登入資格，不另加板橋國小校籍白名單。

維持新北教育帳號登入。
學生登入後先到「我的看板」，可加入或選擇自己的課程。
Google 僅用於教師教材、備份與課後分享；親師生平台登入不等於 Drive 授權。

禁止用姓名或 Email 合併身分或直接授權。保留官方簽章、state、nonce、return_to、Cookie、穩定 sub 及各看板權限。

resources/drive-desktop.json、resources/update-signing-private.pem、教師資料庫、附件、session、TLS 私鑰與 OAuth 權杖不得提交 Git 或放入離線包。
不得任意更換更新公鑰或遺失私鑰。

保留學校品牌與版權：
MyPad由板橋國小 楊凱文製作
Email:coollinyoung@gmail.com

Email 必須可點擊，以 mailto 開啟寄信。
啟動程式、MyPad 功能表、簡報、指引及 GitHub 的既有版權宣告應保留。

七、文件、簡報與發布要求

兩色簡報共用 docs/installation/content.js，目前各 39 頁。
更新說明須包含下載、校驗、完成、開啟下載資料夾及首次覆蓋安裝。

使用者先前要求刪除的以下 11 項簡報內容，不可再加回：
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

簡報末頁只提供安裝程式、完整離線指南與教學 QR。
上述刪除要求針對簡報呈現；技術文件仍須如實記錄限制。

後續若修改並發布，應同步：
Windows 安裝程式、簽章更新清單、資訊組派送包、README、安裝教學首頁、雙配色簡報、完整離線包、AI 提示詞、交接手冊、驗收及交付清單。

所有來源與下載連結應指向 pcps-mypad-standalone，不得誤連原本機版或雲端版。

使用現有建置、簽章、打包及發布工具。
完整更新接續必須跨越舊程序真正退出，不能以單獨執行 runner 代替。

tools/publish.mjs 使用既有 Git credential helper；不得輸出憑證。
先草稿上傳並完整核對，再公開。
發布後驗證公開下載、簽章、SHA-256、Pages 與離線文件一致性。

歷史 Release、標籤及公開資產不得覆寫。
純文件修訂應使用新的檔名及獨立校驗碼，不因文件修訂重新發布安裝程式。

本提示詞供後續接手；先確認狀態，依我下一項具體需求工作，不自行擴大維護範圍。雲端版不要改動。
```
