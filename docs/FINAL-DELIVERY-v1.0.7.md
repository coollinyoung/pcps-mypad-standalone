# 板橋國小 MyPad v1.0.7｜最終交付清單

2026-12-12 正式版。在欄位標題旁按「⋯」→「隱藏欄位」，即可暫時收起整欄。要逐欄開放或一次調整多欄，請選齒輪 →「看板工具」→「欄位顯示設定」，勾選要顯示的欄位，再按「套用設定」。

教師投影與學生看板同步顯示已開放的欄位。隱藏會保留原來的貼文、留言、投票與附件。全部隱藏時，教師可從看板中央的「欄位顯示設定」重新開放，學生暫時無法投稿。

## 下載與教學

- [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone)
- [正式發布](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.7)
- [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Setup-1.0.7-x64.exe)
- [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-IT-Deployment-1.0.7.zip)
- [安裝教學](https://coollinyoung.github.io/pcps-mypad-standalone/)
- [欄位顯示教學](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/SECTION-VISIBILITY.md)
- [藍色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html#39)
- [綠色簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html#39)
- [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Guide-1.0.7.zip)
- [藍色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Install-Slides-Blue-1.0.7.zip)
- [綠色離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/MyPad-PCPS-Install-Slides-Forest-1.0.7.zip)
- [下載校驗碼](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.7/SHA256SUMS.txt)
- [AI 接手提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md)
- [工作交接手冊](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md)
- [本版驗收](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.7-validation.json)

雙配色簡報共 40 頁，欄位教學在第 39 頁。請先完整解壓縮離線包，再開啟 index.html。登入及外部下載仍需網路。

## 已經在使用 MyPad 的老師

授課電腦的管理教師可在「軟體更新」檢查並下載，待下課後按「結束授課並更新」。安裝前會自動建立並檢查還原點，更新保留課程、附件、登入設定與 HTTPS 憑證。若舊版無法啟動更新，請完全關閉程式，以相同帳號覆蓋安裝同一產品的新版。切勿先解除安裝或選擇重設，這兩項會清除本機資料與內部備份。

請認明「板橋國小 MyPad」，兩套 Windows 產品的安裝程式、資料與更新來源各自獨立。

## 本次確認範圍

186 項自動測試通過。以隔離的教師、學生模擬身分在瀏覽器驗證隱藏、同步、重整、再顯示及附件存取。安裝包校驗比對 132 個程式來源檔。封裝程式以獨立資料啟動兩次，課程、名單、附件位元組、登入狀態與 HTTPS 憑證均保留。兩套 40 頁簡報已檢查桌面與窄螢幕。未在使用中的授課電腦覆蓋安裝或重做真人登入。

學生真人跨裝置測試依要求略過。ilovecoollin 測試維持停止。

MyPad由板橋國小 楊凱文製作<br>
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
