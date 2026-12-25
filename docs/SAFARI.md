# MyPad 板橋國小版｜用 iPad 或 MacBook 的 Safari 上課

v1.0.69 起，在「教學空間 → 教室網卡」選擇學生能連到的實體網卡，按「啟動並開啟我的看板」。首次使用按「啟動並登入」。網卡下方會顯示進度和已等待秒數。驗證成功後，iPad 用 Safari 掃本次班級 QR 碼，以新北市教育帳號登入，免安裝憑證。重開後請重掃。詳見[校內 HTTPS 操作指南](HTTPS.md)。

[查看 MyPad 登入資料流向圖](installation/assets/login-flow.png) · [霧藍版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#6) · [墨綠版第 6 頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#6)

學生使用 Safari 開啟課程，不用安裝 Windows 程式。共用平板時，先確認畫面上的帳號是自己，下課後從 MyPad 登出，並依學校規定登出新北市教育帳號。

## 課前準備

老師在 Windows 主機開啟 MyPad，授課期間保持主機和教學空間運作。請展示課程的班級 QR 碼和 6 位數代碼。學生也可以使用老師提供的校園網路網址，不能使用指向學生裝置本身的 localhost 或 127.0.0.1。

資訊組請先確認學生 Wi-Fi 允許連到這台 Windows 主機的教學服務，也能開啟新北市教育帳號登入頁。只連上同一個 Wi-Fi 仍可能受到裝置隔離限制。

若學校使用 MyPad 自建 HTTPS 憑證，請由資訊組從主機「HTTPS 連線」匯出公開憑證，核對來源與 SHA-256 指紋，再透過學校管理系統部署到指定裝置。Windows 主機上的信任設定不會自動帶到 iPad。看到憑證警告就先停止，請資訊組核對網址、憑證及信任設定。參閱 [MyPad HTTPS 操作指南](HTTPS.md)與 [Apple 的學校裝置憑證說明](https://support.apple.com/zh-tw/102390)。

## 進入課程

1. 在 iPad 用相機掃描老師的班級 QR 碼，或在 MacBook 開啟老師提供的連結。若連結開在通訊軟體內，請改用 Safari 的一般分頁。
2. 點「使用新北市教育帳號登入」。如果選錯帳號，可回到上一頁，再點一次登入。
3. 進入「我的看板」後選擇課程。第一次參加時，依提示輸入老師提供的 6 位數班級代碼。

## 分享作品

- 點「貼文」，輸入主題和內容，點一次「發布」。送出前先確認目前欄位及班級。
- 點相機可拍攝照片。若無法預覽，可點「裝置相機／選取照片」，或改用上傳功能選取已拍好的照片。
- Safari 能解碼的 HEIC／HEIF 照片會在裝置上轉為 JPG 再上傳。若讀取失敗，請改選 JPG 或 PNG，文字草稿可以保留。[WebKit 的 HEIC 格式說明](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/#heic)
- 展開貼文下方的留言區即可留言或回覆。貼文、附件和留言仍依老師的權限與審核設定開放。

## 上線前核對

WebKit 自動化已用合成資料檢查平板直向、橫向、窄畫面與桌面操作。另以獨立測試主機驗證 HTTPS、模擬新北登入、返回重試及重整後的貼文。 尚未在學校實機驗收 Apple 鍵盤、相機、原生 HEIC 解碼、校園網路及真實帳號登入。
