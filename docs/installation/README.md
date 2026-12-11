# 板橋國小 MyPad 雙配色 HTML 簡報

學校版 v1.0.2／文件修訂 1；兩色共用 content.js，均為 39 頁。包括學生登入後先到「我的看板」、班級代碼加入課程、HTTPS、登入、教師獨立看板、協同、ZIP 轉移、Drive 教材、課後簡報分享與保留資料更新。發布狀態與實測見 [VALIDATION](../VALIDATION.md)。

- [霧藍光白](blue.html)
- [墨綠米金](forest.html)
- [教學首頁](index.html)

保留使用者先前刪除要求，不恢復「下載派送包」及 AI／技術文件末頁連結；完整禁止恢復清單在 [AI 交接](../AI-HANDOFF.md)。末頁僅提供安裝程式、完整離線包與教學 QR。

截圖沿用上游操作示意，不代表學校 OAuth 真人驗收；實際名稱與版本以程式為準。方向鍵換頁、F 全螢幕、Esc 返回。離線解壓後開啟 HTML；登入、下載及 Drive 操作仍需網路。

修改後執行 node tools/build-guides.mjs 重建兩色 HTML 及學校新網址 QR。打包後 verify-release-content 核對同版文件、連結及雜湊；靜態校驗不能冒充瀏覽器離線或手機真人實測。

## 版權宣告

MyPad由板橋國小 楊凱文製作  
[Email:coollinyoung@gmail.com](mailto:coollinyoung@gmail.com)

文件修訂 1 補記教師首次設定真人驗收，並把線上簡報的完整指南下載指向新版完整包；未新增驗收投影片或恢復先前刪除內容。原個別簡報 ZIP 保留發布時快照，最新入口及 AI 文件請使用文件修訂 1 完整包。
