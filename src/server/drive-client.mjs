/** 由維護者在打包時提供桌面 OAuth 設定；教師不需要建立專案或匯入 JSON。
 * 這是 installed-app 設定，不是網頁伺服器憑證，不含任何教師的授權權杖。
 * 僅供 Windows loopback + PKCE 使用，絕不搭配 GitHub 中繼。 */
import fs from "node:fs";
import path from "node:path";
/** 校方公開設定只記錄專案／用戶端識別碼；不含 secret、權杖或教師資料。
 * 比對實際 JSON，防止打包時誤放原作者或其他 Cloud 專案的用戶端。
 * 維護帳號欄位是管理紀錄，不代表此函式可證明 Google IAM 所有權或帳單狀態。
 */
export function validateSchoolClient(config, policy) {
  if (policy?.schema !== 1 || policy.edition !== 'pcps-mypad-standalone' ||
      policy.maintainer !== 'mypad@pcps.ntpc.edu.tw' || !policy.projectId || !policy.clientId ||
      policy.projectId === 'magnetic-alloy-517217-k7' ||
      config.installed.project_id !== policy.projectId || config.installed.client_id !== policy.clientId)
    throw Error('Google 設定尚未核對為板橋國小專用專案，請洽學校維護者。');
}
/** 發布者把桌面用戶端設定隨安裝包提供；網頁用戶端 JSON 絕不可分送。 */
export function loadDriveClient(resourceRoot) {
  // 板橋國小的用戶端有自己的專案限制。檢查開發與封裝後的路徑時，須確認兩者都使用校版設定。
  const file = path.join(resourceRoot, "drive-desktop.json");
  if (!fs.existsSync(file)) return { clientId: "" };
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  if (
    !config.installed ||
    config.web ||
    !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(
      config.installed.client_id || "",
    )
  )
    throw Error("Drive 安裝設定必須是維護者的桌面應用程式用戶端。");
  const allowed = new Set([
    "client_id",
    "client_secret",
    "project_id",
    "auth_uri",
    "token_uri",
    "auth_provider_x509_cert_url",
    "redirect_uris",
  ]);
  if (
    Object.keys(config).some((k) => k !== "installed") ||
    Object.keys(config.installed).some((k) => !allowed.has(k))
  )
    throw Error("Drive 安裝設定不可包含個人資料或登入權杖。");
  const policyFile = path.join(resourceRoot, 'school-google-project.json');
  const policy = fs.existsSync(policyFile) ? JSON.parse(fs.readFileSync(policyFile, 'utf8')) : null;
  validateSchoolClient(config, policy);
  return {
    clientId: config.installed.client_id,
    clientSecret: String(config.installed.client_secret || ""),
  };
}
