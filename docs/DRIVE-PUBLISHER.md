# 板橋國小 Google 專案與發布者設定

維護帳號：**mypad@pcps.ntpc.edu.tw**。本頁供校方維護者使用，一般教師只需官方授權，不自行建立 Cloud 專案。

目前狀態：專案 **pcps-mypad（637761943043）** 已建立，學校帳號 IAM 擁有者與未連結帳單已核對；品牌與 Desktop 用戶端已建立、JSON 已匯入；Drive／Picker API 已啟用、drive.file 已儲存，外部 OAuth 已顯示「實際運作中」；使用者已確認儲存品牌網址；真人授權頁顯示「PCPS MyPad 板橋國小」，教材匯入與 Drive ZIP 備份還原已通過。[查核紀錄](GOOGLE-PROJECT-AUDIT.md)。不能沿用作者原專案 magnetic-alloy-517217-k7。

## 一次性 Google 設定

1. 以學校帳號建立獨立專案，本次使用「PCPS MyPad」。核對實際 IAM 管理權；支援信箱不是專案擁有權證明。
2. 保持未連結 Cloud 帳單，維持 Google Workspace API 免費 Standard Tier，不開啟付費試用或 Scaled Tier。記錄實際可見狀態與日期。
3. 啟用 Google Drive API 與 Google Picker API。Google Auth Platform 品牌與聯絡人使用學校維護帳號。
4. 目標對象須涵蓋實際授權的教師 Google 帳號。pcps.ntpc.edu.tw 與 apps.ntpc.edu.tw 不可只憑名稱認定同一 Workspace 組織；若需跨組織帳號，使用外部類型，測試期間加入實測帳號，發布時依 Google 要求處理正式環境與驗證。
5. 唯一資料範圍：`https://www.googleapis.com/auth/drive.file`。不加全 Drive、Gmail、Classroom 或 Apps Script 權限。
6. 建立 **電腦版應用程式（Desktop）**，名稱「PCPS MyPad Drive」。下載 JSON；不用登錄 GitHub 回跳網址。程式使用 PKCE 與短期本機 127.0.0.1 回跳。

## 匯入建置環境

JSON 放在 `resources/drive-desktop.json`（被 Git 忽略）。公開 `resources/school-google-project.json` 只記錄 projectId、clientId 與維護帳號。程式與打包工具必須一致比對，不符即拒絕。兩個識別碼可公開，client secret／權杖不應貼入文件或聊天。安裝包只內建 Desktop 識別設定，不含任何教師權杖。

新專案需重新取得教師 Drive 授權。原新北身分、課程與附件不靠 Google clientId 識別；不得更改其擁有者或合併帳號。舊版建立的 Drive 檔案仍在原教師帳號中，新 client 的 drive.file 不能自動取得原 client 的檔案權限；教師須重新選取授權，或先下載 ZIP 再匯入。原版既有公開分享應從原版停止，不能承諾新 client 可直接撤銷。

## 費用與限制

費用依 **Cloud 專案、帳單與用量層級**，不是依聯絡信箱決定。[Google Standard Tier 說明](https://developers.google.com/workspace/guides/quota-usage-tiers) 說明免費層不需連結帳單；超額可能受限，不能保證無限制使用。教師個人的 Drive 儲存容量另計，備份不放在維護帳號的 Drive。未來更改帳單／層級／API 前須重新評估。

Production 狀態不等於品牌驗證通過。學校管理員仍可能限制第三方應用程式。實際驗收與缺項見 [VALIDATION](VALIDATION.md)。

## 公開品牌連結

- 首頁：https://coollinyoung.github.io/pcps-mypad-standalone/
- 隱私權：https://coollinyoung.github.io/pcps-mypad-standalone/privacy.html
- 使用條款：https://coollinyoung.github.io/pcps-mypad-standalone/terms.html
- 對應授權網域：coollinyoung.github.io（不含通訊協定與路徑）。

這些頁面提供應用程式介紹與政策，不參與本機 OAuth 回跳。不可用倉庫首頁代替隱私權或條款頁。若 Google 要求網域或品牌驗證，依 Console 實際要求處理；不能把「實際運作中」當作品牌已驗證。
