/**
 * 【繁體中文註解版】HTTPS 看板外殼啟動
 * 建立 credentialless iframe 並連接受限訊息與儲存協定，讓登入回跳不依賴一般 Chrome 的 Google 帳號排列。
 * 外殼不持有 Drive 存取金鑰，資料讀寫仍經 Apps Script session；功能受瀏覽器支援程度影響。
 * 閱讀索引：README.md、docs/READING-GUIDE.md；本版保留 v0.2.66 的應用程式行為。
 */
import { frameURL, createPersistence, attachHost } from './core.js?v=0.2.65';
import * as config from './config.js';
const frame = document.getElementById('app'),
  status = document.getElementById('status');
try {
  const { deploymentURL, installation } = config.entryConfig
    ? config.entryConfig(location.href)
    : config;
  if (!('credentialless' in HTMLIFrameElement.prototype))
    throw Error('請使用新版 Chrome 或 Edge 開啟此看板。');
  const nonce = [...crypto.getRandomValues(new Uint8Array(32))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  const src = frameURL(deploymentURL, location.href, nonce),
    clean = new URL(location.href);
  clean.hash = '';
  history.replaceState({}, '', clean.pathname + clean.search);
  const persistence = createPersistence(sessionStorage, localStorage, installation);
  attachHost(window, nonce, persistence, () => {
    status.hidden = true;
  });
  frame.credentialless = true;
  frame.referrerPolicy = 'no-referrer';
  frame.src = src;
  setTimeout(() => {
    if (!status.hidden) status.textContent = '看板載入較久，請稍候；若持續未開啟，請重新整理。';
  }, 20000);
} catch (e) {
  status.textContent = e.message;
  frame.hidden = true;
}
