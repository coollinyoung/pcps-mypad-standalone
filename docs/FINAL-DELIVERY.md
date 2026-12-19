# MyPad 板橋國小版 v1.0.37 · 文件修訂 1

## 電子白板畫筆

教師在看板功能表旁按「畫筆」，從下方選擇畫筆、螢光筆、步驟、箭頭或圖章。點一下放一個編號，拖曳可畫箭頭。六款圖章可重複蓋印。

iPad 可用 Apple Pencil。開啟「只用觸控筆書寫」後用手指捲動。授課教師可設定協同教師畫記與學生顯示。學生只能觀看，前景看板通常數秒內更新。

等候顯示「已儲存」再換頁。完整備份與課程 ZIP 都包含筆跡。暫時隱藏不會刪除，舊備份沒有筆跡仍可匯入。

### 課堂示範

1. 在功能表旁按「畫筆」。下方可選畫筆、螢光筆、顏色、粗細或橡皮擦。用「移動」捲動，按「完成」收起工具列。
2. 選「步驟」，每點一下自動加 1。需要重新編號時可從 1 開始。「箭頭」可單點或從起點拖至目標。選「蓋章」後點選好寶寶、冠軍、皇冠、太棒了、加油或創意，再點牆面。
3. iPad 使用 Safari。開啟畫筆設定的「只用觸控筆書寫」，用 Apple Pencil 畫記，手指移動。未開啟時可用手指或滑鼠。
4. 授課教師可在畫筆設定切換「允許協同教師畫記」及「學生端同步顯示」，兩項預設開啟。學生只有檢視權。每次放筆後自動儲存，學生端依看板重新整理頻率同步，前景通常約 3 秒，實際依網路而定。
5. 「此裝置顯示筆跡」只影響自己的畫面。可復原、重做，或確認後清除全部。每板上限 800 筆、24,000 個座標點及序列化資料 55 萬字元，先達者為準。
6. 等「已儲存」再切換看板或關閉。若提示未儲存，請連線後重試。兩位教師同時改動時，先寫入的內容保留，另一端會提示重新畫記。
7. 筆跡隨看板保存。課程 ZIP 可攜帶筆跡、編號與設定，匯入後會重新對應欄位及貼文。隱藏筆跡也會進入教師匯出檔，分享前請先核對內容。舊版備份可正常開啟。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

296 項自動測試通過。在隔離看板用 Chrome 測試畫筆、連續步驟、跨欄箭頭、六款圖章、復原重做、保存重載及模擬觸控筆和手指分流。權限測試含拒絕學生寫入、撤銷協同教師、隱藏筆跡與舊版號衝突。課程 ZIP 測試包含新舊格式、編號與貼文重新定位。未使用實體 iPad、真人學生或正式教室。另用獨立師生工作階段測試顯示、隱藏及再次顯示，並實際匯出與還原含筆跡和權限的本機 ZIP。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.37)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Setup-1.0.37-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Offline-v1.0.37.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Offline-v1.0.37.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-IT-Deployment-1.0.37.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-IT-Deployment-1.0.37.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Guide-1.0.37.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Guide-1.0.37.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Workshop-v1.0.37-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.37/MyPad-PCPS-Workshop-v1.0.37-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.37-docs-r1-publication.json)
