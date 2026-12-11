# 板橋國小 MyPad AI 接手提示詞

更新：2026-12-11，v1.0.3 正式版。完整複製下列區塊。

```markdown
請接手 板橋國小 MyPad，先核對 GitHub main、Release、package.json 與 git status，保留未提交異動。

本次維護目標為 pcps-mypad-standalone v1.0.3。兩個 Windows 版本已同步更新下載修正，但後續不可混用資料、Google 設定、安裝識別、埠與更新金鑰。雲端版 mypad／github-workshop-publish 不要改動；ilovecoollin 雲端測試維持刪除／停止。學生真人跨裝置測試仍略過。

一、版本與下載

- GitHub：https://github.com/coollinyoung/pcps-mypad-standalone
- Release：https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.3
- Windows 安裝程式：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.3/MyPad-PCPS-Setup-1.0.3-x64.exe
- 完整離線包：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.3/MyPad-PCPS-Guide-1.0.3.zip
- SHA-256：https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.3/SHA256SUMS.txt
- 雙配色簡報：https://coollinyoung.github.io/pcps-mypad-standalone/installation/
- 本機目錄：C:/Users/user/Desktop/Mypad/pcps-mypad-standalone
- 前版 v1.0.2 與「文件修訂 1」保留歷史快照，不覆寫；本版安裝包與完整離線包同步新版文件。

二、必讀文件

- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/README.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ONLINE-UPDATE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.3-validation.json
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.3.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STUDENT-HOME.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/HTTPS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL-LIFECYCLE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SCHOOL-DEPLOYMENT.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/ARCHITECTURE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/NTPC-LOGIN.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/LOGIN-DIAGNOSTICS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-GOOGLE-DRIVE.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/DRIVE-PUBLISHER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-COURSE-TRANSFER.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/COURSE-PRESENTATIONS.md
- https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/PRIVACY.md

三、本次更新修正與驗收

修正下載已校驗後，底部仍停在 98%／99% 的顯示。更新改用獨立狀態與進度列：下載中 → 校驗中 → 完成 100%；延遲的舊進度不會蓋掉完成狀態。下載連線連續 60 秒沒有新資料會停止等待，提供「重試下載」，只有大小與 SHA-256 校驗通過才可安裝。

截圖同時顯示「下載已校驗」與底部 98%，原因是舊版百分比每 400ms 節流，結束時未清除備份共用提示列；不能把這張圖當作真正未下載完成。舊版出現更新按鈕可下課後更新；無法完成者下載新 EXE，結束 MyPad 後覆蓋安裝，不先移除、不勾重設。

新版使用 update-progress 獨立 IPC，顯示 downloading、verifying、ready/error 狀態與單調序號，過期事件不能覆蓋完成。只有大小、雜湊驗證通過後顯示 100% 並開放安裝。網路連續 60 秒沒有新資料會停止並提供重試；整次安裝檔傳輸仍有 30 分鐘期限。失敗刪除該次半成品，不清理課程與備份；重試完整重新下載，不是續傳。

回歸涵蓋最後一塊不滿 400ms、HTTP 在 98%／99% 停傳、逾時後重試、錯誤雜湊、完成後延遲事件、取消安裝繼續授課。測試數量、公開完整下載及封裝保存結果以 docs/releases/v1.0.3-validation.json 為準，不把測試替身當真人或實際 NSIS 升級。原安裝器與更新前備份規則未修改。

四、真人驗收來源及限制

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次下載修正沒有重做這些真人驗收。
來源：https://github.com/coollinyoung/pcps-mypad-standalone/blob/efee7a6f50df32d9c4824c81adacf8b360f342d6/docs/releases/v1.0.2-first-setup.md

該次 PCPS 正式資料為 1 看板、0 附件，另一份隔離資料為 9 看板、13 附件；不可移植為本版資料或當作附件保存驗收。只有 service-start 與 ownerReady=false 表示尚未完成教師建立，不足以證明失敗。

學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。教師驗收、合成學生與手機 Drive 下載不能替代學生真人測試。只在獨立測試環境寫入，正式教師資料與憑證不動。

五、資料與產品界線

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

appId tw.pcps.mypad.standalone；產品 PCPS MyPad；資料 %APPDATA%/PCPS MyPad/data；HTTPS 43120。新北為登入方式，Google 僅供教師教材、備份與課後分享；親師生平台登入不等於 Drive 授權。禁止用姓名／Email 合併身分或授權；保留官方簽章、state、nonce、return_to、Cookie、穩定 sub 及各看板權限。

resources/drive-desktop.json、resources/update-signing-private.pem、教師資料庫、附件、session、TLS 私鑰與 OAuth 權杖不得進 Git 或離線包。不得更換既有更新公鑰或遺失私鑰；各產品只接受自身固定倉庫及簽章。公開安裝包只帶既有桌面應用程式設定，不帶使用者資料。

學校 Drive 專案為 pcps-mypad，由 mypad@pcps.ntpc.edu.tw 管理；不能回退作者原用戶端。維持原新北登入資格，不另加校籍白名單。保留「MyPad由板橋國小 楊凱文製作」與可點擊的 Email:coollinyoung@gmail.com。

六、簡報與交付

兩色共用 docs/installation/content.js，維持 39 頁；更新頁說明下載、校驗、完成及逾時重試。README、安裝教學首頁、Release、安裝包、派送包、完整指南與 AI 文件均應指向 v1.0.3，舊公開資產不覆寫。

先前簡報刪除內容不可再加回：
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
末頁只提供安裝程式、完整離線指南與教學 QR。技術文件仍須如實記錄限制。
七、發布方法

先 build 與必要測試，再以 electron-builder 產生 Windows x64 NSIS。使用 tools/verify-package.mjs、tools/sign-update.mjs、tools/package-it.mjs、tools/package-guide.mjs、tools/verify-release-content.mjs 與離線／封裝檢查。保留安裝前備份與下課後手動確認，不能自動強制重啟。

tools/publish.mjs 使用既有 Git credential helper，先草稿上傳、完整下載核對，再公開；不要輸出憑證。發布前核對 main 與提交一致，發布後用固定產品公鑰驗證公開更新清單、下載 EXE 與 SHA-256。純文件修訂使用新的檔名與獨立校驗碼，不覆寫已公開的程式或 ZIP。
```
