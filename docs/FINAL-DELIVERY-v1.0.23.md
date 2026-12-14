# 板橋國小 MyPad v1.0.23 · 文件修訂 1｜最終交付清單

學生使用 iPad 或 MacBook 的 Safari，免安裝 Windows 程式。老師在 Windows 主機開啟教學空間。學生用 iPad 掃描班級 QR 碼或在 MacBook 開啟校園網址，以 Safari 登入新北市教育帳號。第一次加入時輸入老師的六位數代碼。請資訊組先確認網路可連到主機並核對 HTTPS 憑證。

輸入貼文後點一次「發布」即可送出。若無法預覽鏡頭，可用裝置相機或選取照片。裝置能讀取的 HEIC／HEIF 相片會先轉成 JPG，讀取失敗可重選 JPG 或 PNG。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[Safari 上課說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.23-publication.json)

更新請選同一版本的「軟體更新」或覆蓋安裝，保留資料。請勿解除安裝或重設。完整解壓縮說明包後，請開啟 `index.html`。

| 類別 | 下載與教學 |
| --- | --- |
| 安裝與部署 | [Windows 安裝程式（EXE）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.23/MyPad-PCPS-Setup-1.0.23-x64.exe) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [資訊組派送包（ZIP）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.23/MyPad-PCPS-IT-Deployment-1.0.23.zip) |
| 教學與簡報 | [完整離線說明包（修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.23/MyPad-PCPS-Guide-1.0.23.zip) · [霧藍簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| AI 助教與串接 | [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [AI 助教示範（第 45 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [MCP 轉接器原始碼](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/tools/mypad-mcp.mjs) |
| 交接與維護 | [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.23.md) · [GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 校驗與驗收 | [完整離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.23/SHA256SUMS.txt) · [安裝程式校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.23/SHA256SUMS.txt) · [程式驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.23-validation.json) · [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.23-publication.json) |

[教師刪除與還原](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [三版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

## 驗收

已從安裝檔解出封裝程式，比對 155 個來源檔案。隔離環境以測試資料從 v1.0.22 切換至 v1.0.23，沒有在教師電腦執行安裝或改寫正式資料。

看板自動測試 257 項通過。WebKit 以直向、橫向、窄畫面及桌面視窗檢查貼文、選圖、留言和回覆。另在隔離 HTTPS 主機驗證模擬新北登入、回到課程、重試和重新整理。

WebKit 測試使用模擬身分。未用實體 iPad 或 MacBook 驗收真人登入、相機和原生 HEIC 解碼。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

Windows 安裝檔 SHA-256

a1e2eaf185d712f1e4e992d1106492e40cc98da3f53d2fd25f60d80b8c1d731e

更新清單有簽章。安裝檔未加 Authenticode 簽章。
