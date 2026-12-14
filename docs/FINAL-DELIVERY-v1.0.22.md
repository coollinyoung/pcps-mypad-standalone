# 板橋國小 MyPad v1.0.22 · 文件修訂 2｜最終交付清單

授課教師與協同教師可按學生貼文上方的垃圾桶，或展開留言，按姓名旁的「刪除留言」或「刪除回覆」。請先核對作者和內容，再按確認視窗中的刪除按鈕。

貼文移到原作者的回收區，只有原作者能還原，附件和討論會保留。刪除單則留言會保留下方的回覆。老師與原留言者可在「已刪留言」還原，仍須符合活動時間設定。

學生只能刪除自己的內容。老師不能代改學生的文字，也不能刪除另一位老師的貼文。學生檢視維持唯讀。

更新請選同一版本的「軟體更新」或覆蓋安裝，保留資料。請勿解除安裝或重設。完整解壓縮說明包後，請開啟 `index.html`。

| 類別 | 下載與教學 |
| --- | --- |
| 安裝與部署 | [Windows 安裝程式（EXE）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-Setup-1.0.22-x64.exe) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [資訊組派送包（ZIP）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-IT-Deployment-1.0.22.zip) |
| 教學與簡報 | [完整離線說明包（修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-Guide-1.0.22.docs.2.zip) · [霧藍簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠簡報（46 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| AI 助教與串接 | [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [AI 助教示範（第 45 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [MCP 轉接器原始碼](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/tools/mypad-mcp.mjs) |
| 交接與維護 | [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.22.md) · [GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 校驗與驗收 | [完整離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-Guide-1.0.22.docs.2.sha256.txt) · [安裝程式校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/SHA256SUMS.txt) · [程式驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-validation.json) · [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-publication.json) |

[教師刪除與還原](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [三版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

## 安裝與更新

請在「軟體更新」檢查並下載，下課後再按「結束授課並更新」。不支援線上更新的舊版，請用同一個 Windows 帳號覆蓋安裝，保留課程、附件、登入設定與 HTTPS 憑證。請勿重設或先解除安裝。

## 驗收

256 項自動測試通過。已解開安裝檔，核對 155 個封裝檔案，並以合成帳號從 v1.0.21 升級至 v1.0.22。重新開啟後，原有兩門測試課程、成員、附件內容、登入狀態和 HTTPS 連線均正常。 在欄位、電子牆、表格、時間軸與地圖驗證貼文、留言及回覆的刪除入口、取消與操作結果。

保留原有資料與連線設定。版號、releaseLabel 與更新清單須一致。

已核對 Windows 安裝檔和封裝程式，未在教師日用電腦執行覆蓋安裝。更新清單已簽章，Windows 安裝檔未做 Authenticode 簽章。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

正式發布後，請用下列公開下載驗收紀錄核對安裝程式、部署包、雙配色簡報、離線包與線上更新。紀錄另外保存在 GitHub，避免把離線包自己的雜湊寫回包內。 [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-publication.json)

MyPad由板橋國小 楊凱文製作　Email:coollinyoung@gmail.com

### 正式發布後驗收與文件修訂 2

已公開下載並比對 7 件附件，大小與 SHA-256 均相符。另回讀 22 個網站與原始檔。以隔離環境執行 v1.0.21 封裝程式，確認可更新至 v1.0.22。下載達 100% 且校驗通過，安裝按鈕可用。重開舊版能讀回已下載的檔案，新版顯示已是最新版。教師刪除操作見雙配色簡報第 20 頁。

文件修訂 1 的完整離線包包含 181 個項目。已公開下載並核對 2 件文件附件，另完成 20 項公開回讀。[查看文件修訂 1 驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-docs-1-publication.json)。

文件修訂 2 補齊教師刪除與還原規則、完整 測試學生操作及前次公開下載驗收結果。程式、安裝檔及更新通道不變，已更新程式的老師無須重新安裝。

[程式公開驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-publication.json) · [完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-Guide-1.0.22.docs.2.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.22/MyPad-PCPS-Guide-1.0.22.docs.2.sha256.txt) · [文件回讀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.22-docs-2-publication.json)
