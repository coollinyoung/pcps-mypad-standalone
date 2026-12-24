# MyPad 板橋國小版 v1.0.63 · 文件修訂 1

## 畫筆與共作白板九種工具統一紫色指標

在畫筆或共作白板上，畫筆、螢光筆、步驟、直線、箭頭、圖形、蓋章、橡皮擦和框選擦除都使用紫色箭頭。

用箭頭尖端對準要畫、蓋章或擦除的位置。移動畫面時顯示手型，移動底圖時保留移動指標，切回繪圖工具就恢復紫色箭頭。

網頁只備份單板 MyPad/Pad。整機由啟動程式或雲端工具操作，保留 MyPad/Server、612-MyPad-YYYYMMDD-1 及舊備份。本機 ZIP 與已授權的 Drive 同結構，換機請匯入整機 ZIP。

## 安裝與更新

請先備份，在原 Windows 帳號選「軟體更新」，結束授課後安裝。保留資料目錄、原新北身分、憑證與 Drive 授權，不必先移除程式。

下載後請先比對 SHA-256。離線包可在無網路時解壓與安裝，登入及使用 Google 服務需要網路。Windows 更新清單有數位簽章，安裝程式未加上 Authenticode 簽章。

## 發布前驗收

360 項自動測試通過。兩面畫布九種工具的紫色箭頭在 Chrome 與 WebKit 通過切換、點選中心、拖曳起點、手型切換、唯讀與平移後 10%、100%、600% 座標驗證。登入帳號與 Google Drive 上下對齊，長信箱、切換身分與登出通過隔離驗證。直線拖曳、框選擦除及共作同步通過。畫筆及共作白板 12 種幾何、7 種文具圖形，點放、拖曳、同步與還原通過隔離驗證。Chrome 與 WebKit 隔離測試通過。長欄滾輪、右緣整頁捲動、二至三指換指橫移與底部滑桿同步。共作白板支援雙指與三指平移、滾輪以游標為中心縮放 10%～600%，各人視角獨立。未使用實體大屏。延伸筆跡可同步、收回發文及以課程 ZIP 還原。隔離驗證整機自訂檔名前綴、612 和 613 分別編號、留空沿用舊名及拒絕無效輸入。Drive 採模擬測試。隔離驗證教師選板、匯入備份、帳號權限與 Server、Pad 分流及序號。以 Playwright WebKit 模擬五種 iPhone 直橫向設定，驗證看板 QR 解碼、模擬身分回傳、錯碼後直接重試及貼文操作。未使用實體 iPhone、相機或真實帳號授權。 本次未安排真人學生跨裝置測試。

## 下載與教學

- [正式版](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.63)
- [Windows 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Setup-1.0.63-x64.exe)
- [完整離線部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Offline-v1.0.63.zip)
- [離線包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Offline-v1.0.63.zip.sha256)
- [教師部署包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-IT-Deployment-1.0.63.docs.1.zip)
- [教師包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-IT-Deployment-1.0.63.docs.1.sha256.txt)
- [離線教學包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Guide-1.0.63.docs.1.zip)
- [教學包 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Guide-1.0.63.docs.1.sha256.txt)
- [研習網站](https://coollinyoung.github.io/pcps-mypad-standalone/installation/)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html)
- [雙配色 HTML 下載](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Workshop-v1.0.63-docs-r1.zip)
- [簡報 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.63/MyPad-PCPS-Workshop-v1.0.63-docs-r1.zip.sha256)
- [操作說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md)
- [協同教師與授權](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/CO-TEACHING-DRIVE.md)
- [發布驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.63-docs-r1-publication.json)
