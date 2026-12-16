# 板橋國小 MyPad v1.0.27 · 文件修訂 2｜最終交付清單

文件修訂 2 核對了簡報總頁數和分組教學所在位置。雲端版兩款簡報各 106 頁，第 104 頁示範分組。本機版和板橋國小版兩款簡報各 47 頁，第 46 頁示範分組。程式、安裝檔、更新通道和資料格式不變。文件修訂 2 的公開驗收紀錄見 https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.27-docs-2-publication.json 。

雲端版、本機版與板橋國小版的分組功能共通過 1,434 項自動測試（801、103、263、267 項，含雲端工具）。正式發布後核對 129 項公開網頁與檔案，下載 33 個 Release 附件，大小和 SHA-256 全數相符。舊版可下載新版並核對快取，新版可正確辨識版本。更新測試使用隔離環境，未在授課主機執行覆蓋安裝。保留原網址與資料。海山國小版等待校方補齊權限，學生真人跨裝置測試略過，ilovecoollin 測試維持停止。

在「功能表」的「班級與資料」中開啟「學生分組與欄位投稿權限」。等學生登入並加入看板，輸入組數，選「順序分組」或「亂數分組」，按「自動分組」。

36 人分 6 組時，每組 6 人。順序分組依首次加入看板的先後排列。學生總表在姓名旁顯示組別，可手動調整。預設補齊各組專屬欄位。學生只能在自己組和全班共用欄位新增貼文，其他組看不到「＋」。教師仍可在各組投稿。

用「軟體更新」檢查並下載，下課後按「結束授課並更新」。舊版可用同一 Windows 帳號覆蓋安裝。保留課程、附件、登入設定與 HTTPS 憑證，不要先解除安裝或重設。

[三版本最終交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md) · [安裝與教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Setup-1.0.27-x64.exe) · [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Guide-1.0.27.docs.2.zip) · [SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Guide-1.0.27.docs.2.sha256.txt) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.27.md) · [發布後公開驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.27-publication.json)

[PDF、HTML、TXT、ZIP 交付清單](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/)

更新請選同一版本的「軟體更新」或覆蓋安裝，保留資料。請勿解除安裝或重設。完整解壓縮說明包後，請開啟 `index.html`。

| 類別 | 下載與教學 |
| --- | --- |
| 安裝與部署 | [Windows 安裝程式（EXE）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Setup-1.0.27-x64.exe) · [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/) · [資訊組派送包（ZIP）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-IT-Deployment-1.0.27.zip) |
| 教學與簡報 | [完整離線說明包（修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Guide-1.0.27.docs.2.zip) · [霧藍簡報（47 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [墨綠簡報（47 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| 另存簡報 | [霧藍簡報 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Install-Slides-Blue-1.0.27.zip) · [墨綠簡報 ZIP](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Install-Slides-Forest-1.0.27.zip) |
| 教師刪除與還原 | [教師刪除學生貼文、留言與回覆](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEACHER-DELETION.md) · [刪除示範（第 20 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#20) |
| AI 助教與串接 | [AI 助教與 API 教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md) · [API 串接步驟](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-ASSISTANT.md#%E6%88%91%E8%A6%81%E8%AE%93%E5%A4%96%E9%83%A8%E5%B7%A5%E5%85%B7%E7%9B%B4%E6%8E%A5%E9%80%81%E7%A8%BF) · [AI 助教示範（第 45 頁）](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#45) · [MCP 轉接器原始碼](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/tools/mypad-mcp.mjs) |
| 交接與維護 | [完整 測試學生操作](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/TEST-STUDENTS.md) · [操作驗收紀錄](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/VALIDATION.md) · [本版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-v1.0.27.md) · [GitHub 專案](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 校驗與驗收 | [完整離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/MyPad-PCPS-Guide-1.0.27.docs.2.sha256.txt) · [安裝程式校驗清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.27/SHA256SUMS.txt) · [程式驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.27-validation.json) · [程式發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.27-publication.json) |

## 驗收

看板自動測試 267 項通過。分組測試涵蓋首次加入順序、亂數分配、總表標記及跨組投稿限制。

從 Windows 安裝檔解出封裝程式，核對 155 個來源檔案。隔離資料從 v1.0.26 更新至 v1.0.27，未在教師電腦執行安裝或改寫正式資料。

瀏覽器尺寸測試不代表實體 iPad 或 Mac 驗收。學生真人跨裝置測試維持略過，ilovecoollin 測試維持停止。

Windows 安裝程式 SHA-256

ebbacb55be505c3d88a347eb0b187edf01e8a256c6e3571423cfcbc48e2258a7

更新清單已簽章。安裝程式未加 Windows Authenticode 簽章。
