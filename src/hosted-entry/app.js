/**
 * 【繁體中文註解版】HTTPS 看板外殼啟動
 * 建立 credentialless iframe 並連接受限訊息與儲存協定，讓登入回跳不依賴一般 Chrome 的 Google 帳號排列。
 * 外殼不持有 Drive 存取金鑰，資料讀寫仍經 Apps Script session；功能受瀏覽器支援程度影響。
 * 共用規則與本機服務的分工見 docs/ARCHITECTURE.md。
 */
import { frameURL, createPersistence, attachHost } from './core.js?v=0.2.65';
import * as config from './config.js';
const frame = document.getElementById('app'),
  status = document.getElementById('status');
try {
  const { deploymentURL, installation } = config.entryConfig
    ? config.entryConfig(location.href)
    : config;
  // 每次開啟都建立新的訊息識別值，同時交給內嵌頁和外層監聽器。重新載入後不沿用前一次連線。
  const nonce = [...crypto.getRandomValues(new Uint8Array(32))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  const src = frameURL(deploymentURL, location.href, nonce),
    clean = new URL(location.href);
  clean.hash = '';
  history.replaceState({}, '', clean.pathname + clean.search);
  let persistence;
  try {
    persistence = createPersistence(sessionStorage, localStorage, installation);
  } catch {
    throw Error('無法保存登入狀態。請在 Safari 的一般分頁開啟老師提供的網址，並允許此網站儲存資料。');
  }
  attachHost(window, nonce, persistence, () => {
    status.hidden = true;
  });
  // 支援時仍隔離多帳號。在 Safari 使用瀏覽器的內嵌政策，保留來源及登入驗證。
  if ('credentialless' in frame) frame.credentialless = true;
  frame.referrerPolicy = 'no-referrer';
  frame.src = src;
  setTimeout(() => {
    if (!status.hidden) status.textContent = '看板載入較久，請稍候；若持續未開啟，請重新整理。';
  }, 20000);
} catch (e) {
  status.textContent = e.message;
  frame.hidden = true;
}
