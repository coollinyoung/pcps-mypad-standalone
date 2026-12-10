# 學校 Google 專案查核

2026-12-10；Google Cloud Console 人工畫面查核。此紀錄不含憑證或權杖。

| 項目 | 實際查核結果 |
| --- | --- |
| 登入管理帳號 | mypad@pcps.ntpc.edu.tw |
| 專案名稱／ID | PCPS MyPad／pcps-mypad |
| 專案編號 | 637761943043 |
| 組織 | pcps.ntpc.edu.tw |
| IAM | 學校帳號顯示擁有者（舊版） |
| 帳單 | 顯示「這項專案沒有帳單帳戶」「這項專案未連結至帳單帳戶」 |
| 免費試用／信用卡 | 本次未啟用或新增 |
| Workspace API 用量層級 | 依 Google 文件，未連結帳單使用免費 Standard Tier；尚未取得獨立層級設定頁的畫面確認 |
| Drive／Picker API、Desktop OAuth | Desktop JSON 已匯入並比對 pcps-mypad；Drive 與 Picker API 已在 Console 確認啟用；drive.file 已在非機密範圍中保存；外部 OAuth 為「實際運作中」；使用者確認品牌已儲存；真實 Google 同意頁顯示「PCPS MyPad 板橋國小」，教師授權及實際 Drive 存取已通過 |

新專案已有 23 項 Google 預設 API，包含 BigQuery、Cloud Storage、Logging、Monitoring 等。API 被啟用不等於已建立付費資源或已有帳單；本次未建立這些資源。不能將此紀錄寫成「只啟用 Drive／Picker」或保證未來所有服務永遠免費。

此為查核當時狀態，之後連結帳單、變更用量層級或新增服務須重新評估。教師自己的 Google Drive 儲存配額另計，備份不存到維護帳號的 Drive。

依據：[Workspace API 用量層級](https://developers.google.com/workspace/guides/quota-usage-tiers)、[Drive API 配額](https://developers.google.com/workspace/drive/api/guides/quotas)、[發布者維護](DRIVE-PUBLISHER.md)。

品牌發布檢查：2026-12-10，Console 顯示「發布應用程式」停用，要求完成品牌設定；已核對名稱與信箱，首頁、隱私政策及條款連結原為空白。使用者補入連結後已成功切為「實際運作中」。學校版介紹、隱私權及使用條款頁已於新倉庫 Pages 上線；使用者已確認品牌儲存，隨後以校方 Desktop 用戶端完成真人 Google 同意、Drive 教材及備份驗收。此次沒有取得儲存後品牌三欄與授權網域的獨立重讀畫面，不宣稱已取得 Google 品牌驗證標章。
