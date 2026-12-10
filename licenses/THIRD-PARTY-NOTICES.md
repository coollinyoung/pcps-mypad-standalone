# 第三方元件

MyPad UI 與教學規則來自 coollinyoung/mypad。新 Windows 後端使用下列元件；實際版本以 package-lock.json 為準。

- Electron／Chromium／Node.js：桌面與 JavaScript 執行環境；授權隨安裝執行環境提供。
- Express：HTTP 路由（MIT）。
- jose：Google JWT／JWK 驗證（MIT）。
- PDF.js：PDF 閱讀（Apache-2.0）；完整文字見 pdfjs-dist.txt。
- node-forge：瀏覽器雜湊相容支援（BSD／GPL 雙授權），見 node-forge.txt。
- fflate：課程及資源壓縮（MIT），見 fflate.txt。
- qrcode：QR 編碼（MIT），見 qrcode.txt。
- yazl／yauzl：完整備份 ZIP／ZIP64 串流壓縮與讀取（MIT），見 yazl.txt、yauzl.txt。

各 npm 套件及其遞迴相依的 LICENSE 保留於安裝包內。建置工具與測試工具不作為一般教師執行時的開發環境提供。
