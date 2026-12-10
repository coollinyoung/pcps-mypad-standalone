/**
 * 【繁體中文註解版】OAuth 回跳外殼啟動
 * 把 Google 回傳的 code／state 送往正確部署的 callback，完成後導回原看板。
 * 不得把登入交接資訊放進一般分享連結；網址檢查交由 core.js。
 * 閱讀索引：README.md、docs/READING-GUIDE.md；本版保留 v0.2.66 的應用程式行為。
 */
import { callbackURL } from './core.js';
import * as config from './config.js';
const original = location.href;
history.replaceState({}, '', location.pathname);
const frame = document.getElementById('callback'),
  status = document.getElementById('status');
try {
  const { deploymentURL, appURL } = config.entryConfig ? config.entryConfig(original) : config;
  if (appURL) document.querySelector('#return a').href = appURL;
  if (!('credentialless' in HTMLIFrameElement.prototype))
    throw Error('請使用新版 Chrome 或 Edge 完成登入。');
  frame.credentialless = true;
  frame.referrerPolicy = 'no-referrer';
  frame.src = callbackURL(deploymentURL, original);
  status.hidden = true;
} catch (e) {
  status.textContent = e.message;
  frame.hidden = true;
  document.getElementById('return').hidden = false;
}
