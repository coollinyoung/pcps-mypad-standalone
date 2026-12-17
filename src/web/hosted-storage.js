/**
 * 【繁體中文註解版】iframe 與入口外殼之間的儲存橋接
 * Apps Script 沙盒內不一定能可靠保留跨導向的瀏覽器儲存，因此透過 postMessage 委託受信任的外層頁保存。
 * 訊息要核對來源、nonce 與要求編號；flush 的確認用來避免尚未保存登入 verifier 就離開頁面。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Only the configured top-level shell can provide persistence to the ephemeral iframe.
export function createHostedStorage(win, origin, nonce) {
  if (!origin) return null;
  if (
    !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
    !/^[a-f0-9]{64}$/.test(nonce || '') ||
    win.top === win
  )
    throw Error('請從老師提供的看板入口開啟。');
  let host = win.top;
  const ancestors = Array.from(win.location?.ancestorOrigins || []),
    index = ancestors.indexOf(origin);
  if (index >= 0) {
    host = win;
    for (let i = 0; i <= index; i++) host = host.parent;
  }
  const memory = { session: {}, local: {} },
    waiting = new Map();
  let serial = 0,
    ready = false,
    loginNavigation = false,
    resolveReady,
    rejectReady;
  const send = (message) =>
    host.postMessage({ ...message, channel: 'mypad-entry-v1', nonce }, origin);
  const promise = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const onMessage = (e) => {
    // 外層頁面代管儲存時，訊息必須與原視窗及來源相符。不要將任意分頁送來的值當成本機登入狀態。
    const d = e.data;
    if (
      e.source !== host ||
      e.origin !== origin ||
      d?.channel !== 'mypad-entry-v1' ||
      d.nonce !== nonce
    )
      return;
    if (d.type === 'init' && !ready) {
      for (const area of ['session', 'local'])
        if (d[area] && typeof d[area] === 'object') memory[area] = d[area];
      loginNavigation = d.loginNavigation === true;
      ready = true;
      win.clearInterval(retry);
      win.clearTimeout(deadline);
      resolveReady();
    }
    if (d.type === 'ack' && waiting.has(d.id)) {
      const w = waiting.get(d.id);
      waiting.delete(d.id);
      win.clearTimeout(w.timer);
      d.ok
        ? w.resolve()
        : w.reject(Error(w.error || '瀏覽器無法保存登入狀態，請允許此網站儲存資料後再試。'));
    }
  };
  win.addEventListener('message', onMessage);
  const retry = win.setInterval(() => send({ type: 'ready' }), 400),
    deadline = win.setTimeout(() => {
      win.clearInterval(retry);
      rejectReady(Error('看板入口連線逾時，請重新整理。'));
    }, 15000);
  send({ type: 'ready' });
  return {
    ready: promise,
    get canNavigateLogin() {
      return loginNavigation;
    },
    navigateLogin(url) {
      return new Promise((resolve, reject) => {
        if (!loginNavigation) return reject(Error('請更新看板入口後再登入。'));
        const id = ++serial,
          error = '無法前往 Google 登入，請重新整理後再試。',
          timer = win.setTimeout(() => {
            waiting.delete(id);
            reject(Error(error));
          }, 5000);
        waiting.set(id, { resolve, reject, timer, error });
        send({ type: 'login', id, url });
      });
    },
    get(area, key) {
      return memory[area]?.[key] ?? null;
    },
    set(area, key, value) {
      if (value === null) delete memory[area][key];
      else memory[area][key] = String(value);
      send({ type: 'write', area, key, value });
    },
    flush() {
      return new Promise((resolve, reject) => {
        const id = ++serial,
          timer = win.setTimeout(() => {
            waiting.delete(id);
            reject(Error('尚未確認保存登入狀態，請重試。'));
          }, 5000);
        waiting.set(id, { resolve, reject, timer });
        send({ type: 'flush', id });
      });
    },
    dispose() {
      win.removeEventListener('message', onMessage);
      win.clearInterval(retry);
      win.clearTimeout(deadline);
    },
  };
}
