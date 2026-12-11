# 板橋國小 MyPad v1.0.5 最終交付清單

文件修訂 2：[完整離線說明包（文件修訂 2）](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip)／[獨立 SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.sha256.txt)。逐字保存指定的完整「文件修訂 1」AI 提示詞，並同步工作交接與離線文件；安裝程式及更新清單維持原版，既有公開資產不覆寫。

2026-12-11。修正按「結束授課並更新」後未啟動安裝：更新輔助程序改由 Windows 獨立啟動，舊程式退出後仍會備份、安裝並重新開啟 MyPad。新增「開啟下載資料夾」，重新檢查更新時可校驗並沿用已下載完成的安裝檔。

本次須先完全關閉 MyPad，下載同產品新版 EXE 覆蓋安裝一次，不先解除安裝、不勾選重設。舊版的啟動錯誤無法由尚未執行的新安裝檔修正；本次覆蓋後，後續更新才會使用修正後的自動接續流程。

| 項目 | 網址 |
| --- | --- |
| GitHub | [GitHub](https://github.com/coollinyoung/pcps-mypad-standalone) |
| 正式 Release | [正式 Release](https://github.com/coollinyoung/pcps-mypad-standalone/releases/tag/v1.0.5) |
| Windows x64 安裝程式 | [Windows x64 安裝程式](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Setup-1.0.5-x64.exe) |
| 資訊組派送包 | [資訊組派送包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-IT-Deployment-1.0.5.zip) |
| 完整離線說明包 | [完整離線說明包](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Guide-1.0.5.docs.2.zip) |
| SHA-256 | [SHA-256](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/SHA256SUMS.txt) |
| 簽章更新清單 | [簽章更新清單](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-Update.json) |
| 安裝說明 | [安裝說明](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/INSTALL.md) |
| 安裝教學首頁 | [安裝教學首頁](https://coollinyoung.github.io/pcps-mypad-standalone/installation/) |
| 霧藍光白簡報 | [霧藍光白簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/blue.html) |
| 墨綠米金簡報 | [墨綠米金簡報](https://coollinyoung.github.io/pcps-mypad-standalone/installation/forest.html) |
| 霧藍離線簡報 | [霧藍離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Install-Slides-Blue-1.0.5.zip) |
| 墨綠離線簡報 | [墨綠離線簡報](https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.5/MyPad-PCPS-Install-Slides-Forest-1.0.5.zip) |
| AI 工作交接 | [AI 工作交接](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF.md) |
| AI 接手提示詞 | [AI 接手提示詞](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/AI-HANDOFF-PROMPT.md) |
| 修正與驗證 | [修正與驗證](https://github.com/coollinyoung/pcps-mypad-standalone/blob/main/docs/releases/v1.0.5-validation.json) |

一般安裝、同版重裝與更新保留課程、附件、登入設定及 HTTPS 憑證；更新前自動備份，備份失敗停止更新，不在上課中強制重啟。只有明確重設或解除安裝才清除本產品內部資料；外部 ZIP／Drive 備份不刪除。

歷史真人首次設定、教師登入、Windows HTTPS 信任與首頁重整，實際在板橋國小版 v1.0.2 完成；本次更新接續修正沒有重做這些真人驗收。學生真人跨裝置登入測試仍維持略過。本次未重做新北／Google 真人授權、手機信任、第二台實體 Windows、全校派送或 250 人負載；沒有在正式教師資料上執行安裝器、重設或移除。雲端版不改動。
MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)
