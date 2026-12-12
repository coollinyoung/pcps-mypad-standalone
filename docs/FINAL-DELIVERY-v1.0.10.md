# 板橋國小 MyPad v1.0.10｜最終交付清單

2026-12-12 正式版。在「看板外觀」點選背景時，設定視窗不再用遮罩或陰影壓暗看板。視窗旁看到的顏色和亮度，關閉後保持一致。

開啟看板右上角的齒輪，選「看板外觀」，往下捲到「背景設定」。先選分類，再點縮圖。勾號表示目前選用的背景，等「已保存」出現後即可關閉。

內建 42 個純色、18 個漸層、18 個紋理、20 張照片與 12 幅插畫。照片包含留白較多的海面、雲朵與霧山。舊看板會沿用原背景。

切換分類只會瀏覽，點選縮圖才會套用並自動儲存，全班同步。滑鼠停留可看名稱。也可在「純色」自訂顏色、在「自訂」上傳圖片，或按「恢復預設背景」。

老師新增或編輯自己的貼文時，展開主題下方的「顯示時間」，依臺北時間設定「開始顯示」和「停止顯示」。開始留白就立即顯示，停止留白就持續顯示。

設定未來的開始時間後按「排程發布」。貼文到期會自動隱藏，原文、留言與附件都會保留。在原欄展開「排程與已到期」，按「編輯貼文」修改或清除時間，再按「儲存變更」。

在「看板外觀」點選佈景、字型或貼文寬度，畫面立即套用並自動儲存。可選黑體、明體、楷體或預設字型。標準欄寬為 230 像素，寬版為 340 像素。舊看板未設定時保留寬版。

在欄位標題旁按「⋯」→「隱藏欄位」，即可暫時收起整欄。要逐欄開放或一次調整多欄，請選齒輪 →「看板工具」→「欄位顯示設定」，勾選要顯示的欄位，再按「套用設定」。

教師投影與學生看板同步顯示已開放的欄位。隱藏會保留原來的貼文、留言、投票與附件。全部隱藏時，教師可從看板中央的「欄位顯示設定」重新開放，學生暫時無法投稿。

## 下載與教學

- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [正式發布](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.10)
- [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/MyPad-PCPS-Setup-1.0.10-x64.exe)
- [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/MyPad-PCPS-IT-Deployment-1.0.10.zip)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [110 款背景圖庫教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/BACKGROUND-GALLERY.md)
- [貼文排程與看板外觀](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/POST-TIME.md)
- [欄位顯示教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#42)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#42)
- [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/MyPad-PCPS-Guide-1.0.10.zip)
- [藍色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/MyPad-PCPS-Install-Slides-Blue-1.0.10.zip)
- [綠色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/MyPad-PCPS-Install-Slides-Forest-1.0.10.zip)
- [下載校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.10/SHA256SUMS.txt)
- [AI 接手提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md)
- [工作交接手冊](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md)
- [公開下載驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.10-publication.json)
- [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.10-validation.json)

雙配色簡報共 43 頁，第 39 頁說明隱藏欄位，第 40–41 頁介紹貼文排程與看板外觀，第 42 頁示範背景圖庫。請先完整解壓縮離線包，再開啟 index.html。登入及外部下載仍需網路。

## 已經在使用 MyPad 的老師

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

請認明「板橋國小 MyPad」，兩套 Windows 產品的安裝程式、資料與更新來源各自獨立。

## 本次確認範圍

199 項自動測試通過。以隔離的模擬師生身分驗證 110 款背景的儲存、學生重新載入與同步，另核對舊照片及插畫識別碼。安裝包校驗比對 135 個來源檔。封裝程式使用獨立資料啟動兩次，課程、名單、附件、登入狀態與 HTTPS 憑證均保留。兩套 43 頁簡報通過桌面與窄螢幕檢查。未在使用中的授課電腦覆蓋安裝或重做真人登入。另以 Chrome 在隔離看板比對淺色、深色、漸層、紋理、照片和插畫。每種取樣 12,240 個像素，開關「看板外觀」前後均無色差。

學生真人跨裝置測試依要求略過。ilovecoollin 測試維持停止。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
