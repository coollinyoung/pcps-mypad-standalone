# MyPad 板橋國小版 v1.0.30 · 文件修訂 3｜便利貼多人共貼與分組權限

[專案](https://github.com/coollinyoung/pcps-mypad-standalone) · [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.30) · [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Setup-1.0.30-x64.exe) · [安裝檔校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/SHA256SUMS.txt) · [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-IT-Deployment-1.0.30.docs.3.zip) · [部署包校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-IT-Deployment-1.0.30.docs.3.sha256.txt) · [完整離線包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Guide-1.0.30.docs.3.zip) · [獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Guide-1.0.30.docs.3.sha256.txt) · [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/) · [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) · [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) · [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Workshop-v1.0.30-docs-r1.zip) · [簡報校驗](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.30/MyPad-PCPS-Workshop-v1.0.30-docs-r1.zip.sha256) · [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) · [共貼教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/STICKY-SHARING.md) · [公開驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.30-docs-r1-publication.json)

## 便利貼多人共貼與分組權限

老師在「功能表 → 功能開關 → 教學活動」開啟「多人共貼便利貼」。新增或打開一篇便利貼白板，確認「這篇開放多人共貼」已勾選。請同組學生各自打開同一篇白板，輸入想法並按「保存便利貼」。

指定組別的欄位只讓該組參與。共用欄位中，教師發的白板可供全班共貼，分組學生發的白板限本人和同組同學。已分組的看板上，未分組學生發的白板只限本人及教師操作。學生只能修改、移動、縮放或刪除自己的便利貼，教師可管理全部。

關閉單篇共貼後，僅教師和仍有投稿權的原作者可貼。關閉看板的「多人共貼便利貼」會套用到所有貼文。兩項預設開啟，仍受便利貼白板總開關、活動時間、欄位與投稿權限限制。

## 使用與更新

使用板橋國小版原本的「軟體更新」，保留原專用資料目錄、HTTPS 與 Drive 授權。請核對安裝檔名含 PCPS。安裝前先備份，覆蓋更新後檢查原班級、作品及附件。

[PDF](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.pdf) · [HTML](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.html) · [TXT](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.txt) · [ZIP](https://coollinyoung.github.io/pcps-mypad-standalone/delivery/MyPad-20261216.zip) · [四版交付清單](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/FINAL-DELIVERY-ALL.md)

## 課堂練習

1. 在「班級與資料」設定兩組學生，為第一組指定一個可投稿欄位。在這一欄新增便利貼白板並發布。
2. 請兩位同組成員從同一篇貼文打開白板，各自新增一張便利貼。兩人都保存後，兩張都應保留。貼在同一位置時，系統會尋找附近的空位。
3. 換成第二組查看。即使能瀏覽該篇，也不能在第一組的白板貼便利貼。回到第一組，學生只能編修自己的便利貼。
4. 教師取消「這篇開放多人共貼」。請同組再試，教師發的白板此時只有教師可編修。可重新勾選恢復共貼。

## 權限怎麼決定

| 情境 | 可以新增便利貼的人 |
|---|---|
| 教師在共用欄位開放共貼 | 教師及有投稿權限的全班學生 |
| 指定組別欄位開放共貼 | 教師及該欄位允許的組員 |
| 已分組學生在共用欄位開放共貼 | 教師、作者與作者目前的同組成員 |
| 看板已分組，作者尚未分組 | 教師與仍可投稿的作者 |
| 單篇或看板停止共貼 | 教師與仍可投稿的作者 |

權限以操作當下為準。活動到期、名單或組別變更後，即使舊分頁還開著也會重新檢查。當白板顯示唯讀時，請先請教師檢查功能開關、活動時間、分組與欄位權限。只有測試學生的分組練習會隨分頁重設，請勿用真人帳號做示範。

學生不可刪改同學的便利貼。要保留討論但暫停新增，請教師關閉共貼。若學生是原貼文作者，關閉共貼後仍可依其投稿權限編輯自己的內容。
