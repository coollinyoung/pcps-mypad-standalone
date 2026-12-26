# 新北教育帳號專用登入

## v1.0.70　取消等待

開板前若在等待 DNS 更新，按「取消等待」可停止本次啟動。一小時後或重開程式都不會自行重試。要繼續時，請核對網卡並按「啟動並開啟我的看板」，首次使用請按「啟動並登入」。

已送出的 DNS 更新不會撤回。網路暫時失敗仍會自動重試。若看板已在運作，取消檢查會保留課堂連線、邀請與憑證續期。若畫面提示無法儲存停止設定，請先檢查磁碟空間及寫入權限，重開程式可能會再試。

## 專屬網址登入

v1.0.69 起，在「教學空間 → 教室網卡」選擇學生能連到的實體網卡，按「啟動並開啟我的看板」。首次使用按「啟動並登入」。網卡下方會顯示進度和已等待秒數。驗證成功後，iPad 用 Safari 掃本次班級 QR 碼，以新北市教育帳號登入，免安裝憑證。重開後請重掃。詳見[校內 HTTPS 操作指南](HTTPS.md)。

[查看 MyPad 登入資料流向圖](installation/assets/login-flow.png) · [霧藍版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#6) · [墨綠版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#6)

## 既有模式與歷史驗收

本學校版僅使用新北 OpenID 2.0 登入，教師免建用戶端、免填密鑰。Google/Firebase 登入與 Classroom 不提供；教師可另行授權 Google Drive 教材與備份，不變更 MyPad 登入身分。

[安裝與轉換](INSTALL.md) · [資訊組派送](SCHOOL-DEPLOYMENT.md) · [驗證紀錄](NTPC-ONLY-VALIDATION.md)

官方來源：[新北 OpenID](https://openid.ntpc.edu.tw/)及[教育局介接服務](https://mis.ntpc.edu.tw/p/412-1001-337.php)。目前使用校端 OpenID 2.0，不將局端 SSO、OIDC 或 OAuth 混為同一協定。

服務端核對官方 endpoint、claimed-ID discovery、簽章、return_to、nonce、單次 state、瀏覽器持有證明（新版 HttpOnly Cookie），通過後建立 session。Email 為顯示資料，不自動承接舊邀請；教師職稱只用於初始認領及可邀請教師資格，不授予所有看板管理權。

舊主體 ID 保持不變，保留作者、組別、課程與附件權限。已有綁定直接沿用，未綁定者需要短期單次連結、本人新北驗證、本機管理員核對及備份。禁止同名／Email 自動合併；已有課程的新北身分不能直接併入另一身分。

舊帳號轉換是本機管理員資料復原能力，不代表重新驗證舊 Google 身分。原資料管理人須核實本人。應保護原 Windows 帳號及磁碟；轉換管理能力不暴露網路 API。

## 首次登入返回後出現「登入交接已過期」

上游歷史：家中 rc.2 診斷確認官方驗證通過、交接存在且看板一致，持有證明不符（NTPC-H03）；使用者未再次操作。本學校版沿用上游引入的 HttpOnly Cookie 及每次請求專用綁定，JS 不再保存／計算登入持有證明。保留簽章、state、nonce、return_to、看板及一次性使用檢查；舊 verifier API 不可兌換新 Cookie 交接。獨立合成登入通過，2026-12-11 另在本台正式安裝版完成教師真人 HTTPS 首次建立與重整保存；家中另一台電腦及學生真人跨裝置未在本次驗收，不能擴張為所有裝置已通過。[首次設定結果](releases/v1.0.2-first-setup.md)。

先確認使用目前學校版，並依 [HTTPS 指南](HTTPS.md) 完成裝置信任。新版登入由服務端 HttpOnly Cookie 以每次請求獨立綁定，不依賴前端跨頁儲存證明。

1. 關閉先前失敗的 MyPad 與新北登入分頁。
2. 回到桌面 MyPad，重新按「使用新北帳號建立教學空間」，在新開的同一分頁完成官方驗證。
3. 不要複製帶有 `#` 登入資料的網址到其他分頁；不要在登入中途把區網 IP 改成 localhost 或改換連接埠。
4. 若停留超過 10 分鐘，從桌面重新開始；若提示無法保存登入資料，檢查瀏覽器是否允許此 MyPad 網址儲存網站資料。

家中與校內都使用桌面程式顯示的 `https://主機IP:43120/`，不需要網域或修改新北平台。本學校版一般安裝、同版重裝及更新保留課程、附件、登入設定與 HTTPS 憑證；更新前自動備份。只有明確重設或解除安裝才清除本機資料及內部備份，外部 ZIP／Drive 備份不刪除。

## 登入交接與分頁隔離

登入入口使用服務端 HttpOnly Cookie，開始時固定每次請求專用 Cookie，成功後清除；HTTPS 下加 Secure，JS 不能讀取或由 RPC 本文替代持有證明。分頁儲存只留活動目的地；清除 JS 儲存不等於清除 Cookie。Cookie 缺失會回報 NTPC-B01，需允許此站網站資料後重新開始。

舊 `login-storage.js` verifier 介面保留相容驗證，不得用來兌換新的 Cookie 交接。保留官方簽章、claimed-ID、state、nonce、return_to、看板及一次性交接檢查，不跨分頁搬移登入密鑰。
