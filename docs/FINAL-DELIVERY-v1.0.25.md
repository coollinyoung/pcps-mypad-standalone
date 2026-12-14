# 板橋國小 MyPad v1.0.25 · 文件修訂 1｜最終交付清單

在「我的看板」或「功能表」→「我的帳號」選「更改顯示名稱」，輸入 1 至 20 個字後按「儲存」。選「恢復原名」可改回登入姓名。

名稱跟著登入帳號保存在這個 MyPad 站台。所有看板的新舊貼文、留言和回覆會使用新名稱。登入姓名、教師名冊、作品歸屬與權限維持原樣。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[Safari 上課說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SAFARI.md) · [公開下載與更新驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.25-publication.json)

更新請選同一版本的「軟體更新」或覆蓋安裝，保留資料。請勿解除安裝或重設。完整解壓縮說明包後，請開啟 `index.html`。

| 類別 | 下載與教學 |
| --- | --- |
| 安裝與部署 | [Windows 安裝程式（EXE）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.25/MyPad-PCPS-Setup-1.0.25-x64.exe) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [資訊組派送包（ZIP）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.25/MyPad-PCPS-IT-Deployment-1.0.25.zip) |
| 教學與簡報 | [完整離線說明包（修訂 1）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.25/MyPad-PCPS-Guide-1.0.25.zip) · [霧藍簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| AI 助教與串接 | [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [AI 助教示範（第 45 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [MCP 轉接器原始碼](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/tools/mypad-mcp.mjs) |
| 交接與維護 | [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.25.md) · [GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 校驗與驗收 | [完整離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.25/SHA256SUMS.txt) · [安裝程式校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.25/SHA256SUMS.txt) · [程式驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.25-validation.json) · [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.25-publication.json) |

[教師刪除與還原](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [三版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

## 驗收

已從安裝檔解出封裝程式，比對 155 個來源檔案。隔離環境以測試資料從 v1.0.24 切換至 v1.0.25，沒有在教師電腦執行安裝或改寫正式資料。

看板自動測試 261 項通過。以虛構學生帳號在 Chrome 桌面與 WebKit 窄螢幕驗證首頁及功能表，涵蓋空白攔截、改名、重新整理、取消和恢復原名。桌面版使用隔離的 SQLite 資料。

瀏覽器尺寸測試不代表實體 iPad 或 Mac 驗收。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

Windows 安裝檔 SHA-256

5ef7e2cc1b9c875f3a585bed5ae42db44483f59eadb0d0fbfd80fdad4619ccfc

更新清單有簽章。安裝檔未加 Authenticode 簽章。
