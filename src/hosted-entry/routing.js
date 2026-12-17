/**
 * 【繁體中文註解版】根據部署網址推導 app 與 OAuth 入口
 * 預設使用共用 HTTPS 靜態入口，亦可換成教師自行代管的入口；部署 ID 是公開路由資訊，不是密鑰。
 * Google 用戶端的重新導向 URI 必須精確對應產生的 callback，包含需要的 deployment 查詢參數。
 * 共用規則與本機服務的分工見 docs/ARCHITECTURE.md。
 */
// Public routing information only. Never accept arbitrary callback destinations.
export const DEFAULT_ENTRY_BASE = 'https://coollinyoung.github.io/Google-padlet/mypad-entry/v1/';
/**
 * deploymentId：驗證 /exec 網址或部署識別碼，拒絕其他網域與格式。
 */
export function deploymentId(url) {
  const match = /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{1,200})\/exec$/.exec(
    url || '',
  );
  if (!match) throw Error('請使用正式 Google 部署的 /exec 網址。');
  return match[1];
}
/**
 * entryBase：驗證外殼入口基底，要求支援的 HTTPS 網址形式。
 */
export function entryBase(value = DEFAULT_ENTRY_BASE) {
  const base = String(value || '').trim();
  if (
    !/^https:\/\/[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*$/.test(
      base,
    ) ||
    base.includes('..')
  )
    throw Error('入口網站須為 HTTPS 資料夾網址，並以 / 結尾。');
  return base;
}
/**
 * entryURLs：由入口基底與部署識別碼成對推導 app 及 OAuth callback。
 */
export function entryURLs(deployment, base = DEFAULT_ENTRY_BASE) {
  base = entryBase(base);
  const id = deploymentId(deployment),
    query = '?deployment=' + id;
  return {
    app: base + 'app.html' + query,
    callback: base + 'oauth.html' + query,
    installation: 'deployment-' + id,
  };
}
/**
 * configuredEntry：整理已設定的入口，核對 app 與 callback 是否對應同一部署。
 */
export function configuredEntry(app, callback, deployment) {
  const match =
    typeof app === 'string' &&
    app.match(
      /^(https:\/\/[a-z0-9.-]+)(\/(?:[A-Za-z0-9_.-]+\/)*)app\.html(\?deployment=([A-Za-z0-9_-]{1,200}))?$/,
    );
  if (
    !match ||
    match[2].includes('..') ||
    callback !== match[1] + match[2] + 'oauth.html' + (match[3] || '')
  )
    throw Error('登入入口設定不完整，請老師檢查。');
  if (match[4] && match[4] !== deploymentId(deployment))
    throw Error('入口網址與這位老師的 Google 部署不相符。');
  return { app, callback, origin: match[1] };
}
/**
 * resolveEntry：解析入口參數與預設設定，避免分享網址誤用其他教師部署。
 */
export function resolveEntry(location) {
  // 入口僅接收一個部署識別碼，由程式組成固定的 Apps Script 網址，避免解析歧義或被導向任意網站。
  const u = new URL(location),
    ids = u.searchParams.getAll('deployment');
  if (ids.length !== 1 || !/^[A-Za-z0-9_-]{1,200}$/.test(ids[0]))
    throw Error('看板連結不完整，請開啟老師分享的完整網址。');
  const deploymentURL = 'https://script.google.com/macros/s/' + ids[0] + '/exec';
  return {
    deploymentURL,
    installation: 'deployment-' + ids[0],
    appURL: new URL('app.html?deployment=' + ids[0], u).href,
  };
}
