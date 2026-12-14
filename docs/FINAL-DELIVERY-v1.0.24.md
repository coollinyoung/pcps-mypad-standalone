# 板橋國小 MyPad v1.0.24 · 文件修訂 1｜最終交付清單

開啟「功能表」→「看板工具」。九個選項使用等寬圖示欄，同一欄的圖示和文字起點一致。窄畫面自動排成單欄。

「指定同儕互評」切換為「我的互評與回饋」，或「欄位顯示設定」更新隱藏數量時，圖示仍保留。長文字換行從文字起點接續。按鈕依原權限顯示。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[Safari 上課說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.24-publication.json)

更新請選同一版本的「軟體更新」或覆蓋安裝，保留資料。請勿解除安裝或重設。完整解壓縮說明包後，請開啟 `index.html`。

| 類別 | 下載與教學 |
| --- | --- |
| 安裝與部署 | [Windows 安裝程式（EXE）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.24/MyPad-PCPS-Setup-1.0.24-x64.exe) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [資訊組派送包（ZIP）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.24/MyPad-PCPS-IT-Deployment-1.0.24.zip) |
| 教學與簡報 | [完整離線說明包（修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.24/MyPad-PCPS-Guide-1.0.24.zip) · [霧藍簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| AI 助教與串接 | [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [AI 助教示範（第 45 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [MCP 轉接器原始碼](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/tools/mypad-mcp.mjs) |
| 交接與維護 | [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.24.md) · [GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 校驗與驗收 | [完整離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.24/SHA256SUMS.txt) · [安裝程式校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.24/SHA256SUMS.txt) · [程式驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.24-validation.json) · [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.24-publication.json) |

[教師刪除與還原](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [三版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

## 驗收

已從安裝檔解出封裝程式，比對 155 個來源檔案。隔離環境以測試資料從 v1.0.23 切換至 v1.0.24，沒有在教師電腦執行安裝或改寫正式資料。

看板自動測試 258 項通過。以 Chromium 與 WebKit 進行 12 組版面檢查，涵蓋 320 至 1440 像素、150% 及 200% 字級。九個按鈕同欄對齊、無溢出，隱藏按鈕不佔位。角色與隱藏欄數變動後仍保留圖示。

瀏覽器尺寸測試不代表實體 iPad 或 Mac 驗收。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

Windows 安裝檔 SHA-256

38f1e28bc9381f4a0ef2e30ace9b0c4d27bfa48ba31d16e5b72cb8d0e398d498

更新清單有簽章。安裝檔未加 Authenticode 簽章。
