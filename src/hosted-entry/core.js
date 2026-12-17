/**
 * 【繁體中文註解版】多帳號入口的訊息協定與儲存規則
 * 外殼頁與 Apps Script iframe 經 postMessage 溝通；驗證 origin、source、nonce 後才接受訊息。
 * 持久化資料依部署隔離，且只允許 session、草稿及限時 pending-login 等鍵，不能接受任意儲存要求。
 * 共用規則與本機服務的分工見 docs/ARCHITECTURE.md。
 */
export const protocol = 'mypad-entry-v1';
const hex = /^[a-f0-9]{64}$/;
/**
 * googleLoginURL — 只接受 Google 指定授權端點且含選帳號與 state 的網址，避免把 postMessage 變成任意網址跳轉。
 */
export function googleLoginURL(value) {
  if (typeof value !== 'string' || value.length > 12000)
    throw Error('Google 登入網址不正確，請重新登入。');
  const u = new URL(value);
  if (
    u.origin !== 'https://accounts.google.com' ||
    u.pathname !== '/o/oauth2/v2/auth' ||
    u.username ||
    u.password ||
    u.hash ||
    u.searchParams.get('prompt') !== 'select_account' ||
    !u.searchParams.get('state')
  )
    throw Error('Google 登入網址不正確，請重新登入。');
  return u.href;
}
/**
 * frameURL：建立 Apps Script 內嵌網址並保留指定看板或活動路由。
 */
export function frameURL(deployment, location, nonce) {
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(deployment) ||
    !hex.test(nonce)
  )
    throw Error('看板入口設定不正確。');
  const src = new URL(deployment),
    input = new URL(location);
  src.searchParams.set('entry', '1');
  src.searchParams.set('entryNonce', nonce);
  for (const name of ['board', 'wordcloud'])
    if (hex.test(input.searchParams.get(name) || ''))
      src.searchParams.set(name, input.searchParams.get(name));
  if (['home', 'board'].includes(input.searchParams.get('view')))
    src.searchParams.set('view', input.searchParams.get('view'));
  if (['board', 'preview', 'slides'].includes(input.searchParams.get('embed'))) {
    src.searchParams.set('embed', input.searchParams.get('embed'));
    if (input.searchParams.get('autoplay') === '1') src.searchParams.set('autoplay', '1');
  }
  const hash = new URLSearchParams(input.hash.slice(1)),
    login = hash.get('login');
  if (hex.test(login || '')) src.hash = 'login=' + login;
  return src.href;
}
/**
 * callbackURL — 檢查 Google callback 的 state、code／error 數量及長度，再組出指定部署的服務端回跳 URL。
 */
export function callbackURL(deployment, location) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(deployment))
    throw Error('看板入口設定不正確。');
  const q = new URL(location).searchParams,
    state = q.get('state'),
    code = q.get('code'),
    error = q.get('error');
  if (
    !hex.test(state || '') ||
    q.getAll('state').length !== 1 ||
    (code && error) ||
    (!code && !error) ||
    q.getAll('code').length > 1 ||
    q.getAll('error').length > 1 ||
    code?.length > 4000 ||
    error?.length > 100
  )
    throw Error('登入連結已使用或不完整，請回到看板重新登入。');
  const out = new URL(deployment);
  out.searchParams.set('entryCallback', '1');
  out.searchParams.set('state', state);
  out.searchParams.set(code ? 'code' : 'error', code || error);
  return out.href;
}
/**
 * validWrite — 檢查儲存區、鍵名、值長度與 pending-login 時效，避免受嵌入頁要求寫入任意 localStorage。
 */
export function validWrite(area, key, value, now = Date.now()) {
  if (typeof key !== 'string' || (typeof value !== 'string' && value !== null)) return false;
  if (area === 'session')
    return (
      (key === 'mypad:session' || /^mypad:draft:[A-Za-z0-9:_-]{1,250}$/.test(key)) &&
      (value === null || value.length <= 1500000)
    );
  if (area !== 'local' || !/^mypad:pending-login(?::board:[a-f0-9]{64})?$/.test(key)) return false;
  if (value === null) return true;
  if (value.length > 500) return false;
  try {
    const p = JSON.parse(value);
    return (
      hex.test(p.verifier || '') &&
      Number.isFinite(p.at) &&
      p.at <= now + 30000 &&
      now - p.at <= 600000 &&
      (!p.wordcloud || hex.test(p.wordcloud)) &&
      Object.keys(p).every((k) => ['verifier', 'at', 'wordcloud'].includes(k))
    );
  } catch {
    return false;
  }
}
/**
 * createPersistence — 以部署識別加前綴隔離各老師入口的瀏覽器資料；資料寫入仍需 validWrite 白名單檢查。
 */
export function createPersistence(session, local, installation) {
  // 同一個網站可能承載多個部署。儲存鍵先按 installation 分隔，讀回時再核對允許傳給內嵌頁面的鍵與值。
  const prefix = 'mypad-entry:' + installation + ':';
  let failed = false;
  function snapshot(area) {
    const store = area === 'session' ? session : local,
      result = {};
    try {
      for (let i = store.length - 1; i >= 0; i--) {
        const full = store.key(i);
        if (!full?.startsWith(prefix)) continue;
        const key = full.slice(prefix.length),
          value = store.getItem(full);
        if (validWrite(area, key, value)) result[key] = value;
        else store.removeItem(full);
      }
    } catch {
      failed = true;
    }
    return result;
  }
  return {
    snapshot,
    write(area, key, value) {
      if (!validWrite(area, key, value)) return false;
      try {
        const store = area === 'session' ? session : local;
        value === null ? store.removeItem(prefix + key) : store.setItem(prefix + key, value);
        return true;
      } catch {
        failed = true;
        return false;
      }
    },
    healthy() {
      return !failed;
    },
  };
}
/**
 * attachHost — 只接受符合協定、隨機 nonce、Google iframe origin 與實際來源視窗的訊息，再處理受限儲存及 Google 登入導向。
 */
// 訊息通道同時核對此次載入的隨機值、來源網域與視窗關係，避免同一瀏覽器中另一個看板的訊息被誤收。
export function attachHost(win, nonce, persistence, onReady = () => {}) {
  let source, origin;
  const handler = (e) => {
    const d = e.data;
    if (
      d?.channel !== protocol ||
      d.nonce !== nonce ||
      !/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(e.origin)
    )
      return;
    try {
      if (!e.source || e.source === win) return;
      let parent = e.source,
        inside = false;
      for (let i = 0; i < 12; i++) {
        if (parent === win) {
          inside = true;
          break;
        }
        if (parent === parent.parent) break;
        parent = parent.parent;
      }
      if (!inside) return;
    } catch {
      return;
    }
    if (source && (source !== e.source || origin !== e.origin)) return;
    const reply = (data) => e.source.postMessage({ ...data, channel: protocol, nonce }, e.origin);
    if (d.type === 'ready') {
      source = e.source;
      origin = e.origin;
      reply({
        type: 'init',
        session: persistence.snapshot('session'),
        local: persistence.snapshot('local'),
        loginNavigation: true,
      });
      onReady();
    } else if (source && d.type === 'write') persistence.write(d.area, d.key, d.value);
    else if (source && d.type === 'flush' && Number.isSafeInteger(d.id))
      reply({ type: 'ack', id: d.id, ok: persistence.healthy() });
    else if (source && d.type === 'login' && Number.isSafeInteger(d.id)) {
      try {
        const url = googleLoginURL(d.url);
        if (!persistence.healthy()) throw Error('storage unavailable');
        // Navigate this top-level page, not Google's sandboxed child frame.
        // The caller already flushed the PKCE verifier before requesting navigation.
        win.location.assign(url);
        reply({ type: 'ack', id: d.id, ok: true });
      } catch {
        reply({ type: 'ack', id: d.id, ok: false });
      }
    }
  };
  win.addEventListener('message', handler);
  return () => win.removeEventListener('message', handler);
}
