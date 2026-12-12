# 板橋國小 MyPad v1.0.12｜AI 接手提示詞

複製以下整段到新對話，並填入本次需求。

```text
請使用繁體中文接手 板橋國小 MyPad v1.0.12，基準日 2026-12-13。本次只處理 pcps-mypad-standalone 倉庫，其他版本須有使用者明確要求才可修改。學生真人跨裝置測試依要求略過。ilovecoollin 測試維持停止。

【倉庫與版本】
GitHub　https://github.com/coollinyoung/pcps-mypad-standalone
正式發布　https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.12
Windows x64 安裝程式　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-Setup-1.0.12-x64.exe
資訊組派送包　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-IT-Deployment-1.0.12.zip
安裝教學　https://coollinyoung.github.io/pcps-mypad-standalone/
四種版面教學　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-LAYOUTS.md
背景圖庫教學　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md
排程與外觀教學　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md
欄位顯示教學　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md
藍色簡報　https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#43
綠色簡報　https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#43
完整離線說明包　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-Guide-1.0.12.zip
藍色離線簡報　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-Install-Slides-Blue-1.0.12.zip
綠色離線簡報　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/MyPad-PCPS-Install-Slides-Forest-1.0.12.zip
下載校驗碼　https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.12/SHA256SUMS.txt
AI 接手提示詞　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md
工作交接手冊　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md
本版驗收　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.12-validation.json
公開下載驗收　https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.12-publication.json
工作目錄　C:\Users\user\Desktop\Mypad\pcps-mypad-standalone
先確認 git status、origin、main 及 Release。保護工作區原有修改，勿將私密資料或憑證提交。

【必讀文件】
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.12.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BOARD-HEADER-BACKGROUND.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md
https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md

【本版教學與權限】
按右上角齒輪，選「看板外觀」→「版面配置」。點選版面即可預覽，等「已保存」出現，全班就會套用同一種版面。

「欄位」可拖曳整理貼文。「電子牆」把各欄貼文排在一起，卡片會標示欄名。「表格」依欄位分組，每篇貼文一列。「時間軸」依欄位展開，各欄按建立時間從左向右排列。

「班級 QR 碼」維持單行。電腦上的設定面板固定在右側，手機小螢幕改用全螢幕，可左右滑動上方分類。

原有看板預設沿用欄位版面。切換版面不會改寫貼文順序，也不會公開隱藏欄位或未到發布時間的貼文。

在「看板外觀」點選背景時，設定視窗不再用遮罩或陰影壓暗看板。視窗旁看到的顏色和亮度，關閉後保持一致。

開啟看板右上角的齒輪，選「看板外觀」，往下捲到「背景設定」。先選分類，再點縮圖。勾號表示目前選用的背景，等「已保存」出現後即可關閉。

內建 42 個純色、18 個漸層、18 個紋理、20 張照片與 12 幅插畫。照片包含留白較多的海面、雲朵與霧山。舊看板會沿用原背景。

切換分類只會瀏覽，點選縮圖才會套用並自動儲存，全班同步。滑鼠停留可看名稱。也可在「純色」自訂顏色、在「自訂」上傳圖片，或按「恢復預設背景」。

「看板外觀」開啟時，.function-drawer 的 ::backdrop 須透明，視窗外側不得投影。保留其他設定頁的遮罩、原有關閉操作、背景識別碼及自動儲存。請用開關視窗前後同一區域的像素比對預覽效果。

程式從 src/web/board-layout.js 產生各版面。boardLayout 僅接受 columns、wall、table、timeline，舊看板未指定時用 columns。時間軸以每欄建立時間排序顯示，缺少時間的貼文排在末尾。保留欄位、附件、排程與學生權限限制，並核對課程複製、ZIP 匯入與舊客戶端保存。

保留舊背景識別碼、自訂圖片、權限及自動儲存。內建照片和插畫隨程式提供，僅儲存預設選項識別碼。修改圖庫時核對 test/background-gallery.test.mjs、背景縮圖和照片來源標示。

老師新增或編輯自己的貼文時，展開主題下方的「顯示時間」，依臺北時間設定「開始顯示」和「停止顯示」。開始留白就立即顯示，停止留白就持續顯示。

設定未來的開始時間後按「排程發布」。貼文到期會自動隱藏，原文、留言與附件都會保留。在原欄展開「排程與已到期」，按「編輯貼文」修改或清除時間，再按「儲存變更」。

在「看板外觀」點選佈景、字型或貼文寬度，畫面立即套用並自動儲存。可選黑體、明體、楷體或預設字型。標準欄寬為 230 像素，寬版為 340 像素。舊看板未設定時保留寬版。

伺服器必須檢查教師身分，學生在顯示時段外不能讀取貼文、留言或附件。只允許作者編輯自己的貼文。到期只撤下，不能刪除內容。測試涵蓋新舊貼文、跨時段同步、學生活動及複製轉移。保留舊看板寬度和外觀自動儲存行為。

在欄位標題旁按「⋯」→「隱藏欄位」，即可暫時收起整欄。要逐欄開放或一次調整多欄，請選齒輪 →「看板工具」→「欄位顯示設定」，勾選要顯示的欄位，再按「套用設定」。
教師投影與學生看板同步顯示已開放的欄位。隱藏會保留原來的貼文、留言、投票與附件。全部隱藏時，教師可從看板中央的「欄位顯示設定」重新開放，學生暫時無法投稿。
現有看板預設顯示所有尚未設定的欄位。先前已下載、另存或分享的檔案不會被收回。
看板擁有者及協同教師可設定，伺服器須檢查權限與版本。學生端不可取得隱藏內容或繞過限制直接操作。測試請使用獨立資料，涵蓋全部隱藏、恢復、同步、重整、附件權限和保留原順序。兩套簡報各 44 頁，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫，第 43 頁介紹四種版面。

【本版看板提示】
變更設定、發布貼文、留言或按讚時，看板上方不再出現白色長條，貼文位置也不會被往下推。一般結果仍可用螢幕閱讀器聽取。操作失敗或需要手動處理時，請查看左下角的提示。按「×」即可關閉。
請勿恢復原本的整列訊息或兩秒後消失的長條。重新驗證時同時檢查成功、失敗與手動複製流程。

【更新、備份與驗收】
授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。
確認捷徑及執行檔指向正式安裝目錄。不得誤開 Footer Lab 測試程式、將 .disabled 測試檔重新啟用或把測試資料當成正式資料。保留新北帳號登入、每位老師的獨立權限、既有網址及授權設定。不得混用另一產品的 OAuth、更新簽章、下載來源或資料目錄。
204 項自動測試通過。Chrome 模擬桌面與手機，確認切換設定、發文後沒有白色長條，貼文位置不變，重新整理仍看得到新貼文。模擬剪貼簿失敗時可關閉提示。封裝檔已比對 137 個來源檔。以隔離資料啟動封裝程式兩次，課程、名單、附件、登入狀態與 HTTPS 憑證均保留。兩套 44 頁簡報均檢查桌面與窄螢幕。未在授課電腦覆蓋安裝或重做真人登入。
學生真人跨裝置測試依要求略過。ilovecoollin 測試維持停止。

【產品與安全邊界】
appId：tw.pcps.mypad.standalone
productName：PCPS MyPad
資料：%APPDATA%\PCPS MyPad\data
HTTPS：43120
校方 Google 專案 pcps-mypad，維護帳號 mypad@pcps.ntpc.edu.tw；維持原新北登入資格，不另加校籍白名單。
兩產品的資料、埠、appId、Google 設定與更新簽章各自分離，不跨產品覆蓋安裝。
維持新北教育帳號登入；學生登入先到「我的看板」加入或選擇課程。Google 只供教師教材、備份及課後分享，親師生平台登入不等於 Drive 授權。
禁止用姓名或 Email 合併身分或直接授權；保留官方簽章、state、nonce、return_to、Cookie、穩定 sub 及每個看板的權限。
resources/drive-desktop.json、resources/update-signing-private.pem、真實資料庫、附件、session、TLS 私鑰、OAuth 權杖不得提交 Git 或放入離線說明包。既有電腦版 OAuth 設定僅由既定打包流程放入應用程式；不要輸出其內容。更新私鑰不可進任何交付包，不任意更換公鑰。


使用者先前要求刪除的以下 11 項簡報內容，不可再加回：
1. 舊 v1.0.12 驗收前言與 INSTALLATION GUIDE / v1.0.12。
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
保留版權：MyPad由板橋國小 楊凱文製作；Email:coollinyoung@gmail.com，Email 需為 mailto 連結。
後續發布同步安裝程式、簽章更新清單、資訊組派送包、README、安裝教學首頁、雙配色簡報、完整離線包、交付清單、AI 提示詞及工作交接。
使用既有建置、打包與發布工具；tools/publish.mjs 使用既有 Git credential helper，不輸出憑證。歷史 Release、標籤及已公開資產不得覆寫。純文件修訂使用新檔名與獨立校驗碼，不重新發布安裝程式。

【交付】
涉及發布時，同步更新安裝說明、雙配色 HTML、完整離線包、交接手冊、提示詞與交付清單，區分自動測試、真人實測與略過項目。核對 GitHub 公開檔案雜湊後再公告。

【本次需求】
請在此貼上本次要處理的事項。
```
