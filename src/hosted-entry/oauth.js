/**
 * 【繁體中文註解版】OAuth 回跳外殼啟動
 * 把 Google 回傳的 code／state 送往正確部署的 callback，完成後導回原看板。
 * 不得把登入交接資訊放進一般分享連結；網址檢查交由 core.js。
 * 共用規則與本機服務的分工見 docs/ARCHITECTURE.md。
 */
import { callbackURL } from './core.js';
import * as config from './config.js';
// 解析回跳參數前保留本次網址，隨即用不含參數的路徑取代目前的歷史紀錄，減少重整時重送授權碼的機會。
const original = location.href;
history.replaceState({}, '', location.pathname);
const frame = document.getElementById('callback'),
  status = document.getElementById('status');
try {
  const { deploymentURL, appURL } = config.entryConfig ? config.entryConfig(original) : config;
  if (appURL) document.querySelector('#return a').href = appURL;
  // 支援時仍隔離多帳號。在 Safari 使用瀏覽器的內嵌政策，保留來源及登入驗證。
  if ('credentialless' in frame) frame.credentialless = true;
  frame.referrerPolicy = 'no-referrer';
  frame.src = callbackURL(deploymentURL, original);
  status.hidden = true;
} catch (e) {
  status.textContent = e.message;
  frame.hidden = true;
  document.getElementById('return').hidden = false;
}
