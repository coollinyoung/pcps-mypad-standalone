/**
 * 【繁體中文註解版】登入者姓名與 Email 顯示
 * 把目前 session 的身分放入頁首，方便教師分辨同名的 Gmail 與學校帳號。
 * 以文字節點輸出，不把姓名或信箱當成 HTML；未登入時清空 Email，避免殘留上個使用者的身分。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Show only the current signed-in user's identity; never a board owner's email.
export function showAccountIdentity(nameElement, emailElement, identity, placeholder = '尚未登入') {
  const profile = identity?.loginProfile || identity;
  nameElement.textContent = identity?.displayName || profile?.name || identity?.name || identity?.email || placeholder;
  nameElement.title = nameElement.textContent;
  if (emailElement) {
    const google = identity?.googleDriveAccount;
    // 保留新北登入來源。Google 是選用的教材帳號，不以同名或信箱合併兩個 MyPad 身分。
    emailElement.textContent = google?.email
      ? 'Google Drive：' + google.email + (profile?.email ? ' · 新北：' + profile.email : ' · 新北帳號登入')
      : profile?.email || (identity?.authProvider === 'ntpc' ? '新北教育帳號登入' : '');
    emailElement.title = emailElement.textContent;
    emailElement.hidden = !emailElement.textContent;
  }
}

// 兩個入口共用同一個表單。登入身分一旦切換，就丟棄尚未完成的回應。
export function setupDisplayName({ document, context, api, apply, handle }) {
  const byId = id => document.getElementById(id);
  const dialog = byId('displayNameDialog'), input = byId('displayNameInput');
  const form = byId('displayNameForm'), error = byId('displayNameError');
  const save = byId('displayNameSave'), reset = byId('displayNameReset');
  let owner = null, saving = false;
  function problem(message) {
    error.textContent = message;
    error.hidden = !message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
  function open() {
    const { token, identity } = context();
    if (!token || !identity || dialog.open) return;
    owner = { token, sub: identity.sub };
    const original = identity.loginProfile?.name || identity.name || '';
    byId('registeredName').textContent = original;
    input.value = identity.displayName || original;
    reset.disabled = !identity.displayName;
    problem('');
    dialog.showModal();
    input.focus();
    input.select();
  }
  function busy(value) {
    saving = input.disabled = save.disabled = value;
    reset.disabled = value || !context().identity?.displayName;
    save.textContent = value ? '儲存中…' : '儲存';
  }
  function close() {
    owner = null;
    busy(false);
    if (dialog.open) dialog.close();
    input.value = byId('registeredName').textContent = '';
    problem('');
  }
  async function submit(value) {
    // 自訂名稱只影響畫面。完成非同步儲存後要確認仍是原帳號，登入與分組繼續使用穩定識別碼。
    const current = owner;
    const active = () => current && owner === current && current.token === context().token &&
      current.sub === context().identity?.sub;
    if (saving || !active()) return;
    if (value !== null && (!value.trim() || Array.from(value.normalize('NFC').trim().replace(/\s+/g, ' ')).length > 20)) {
      problem('請輸入 1 至 20 個字，或選擇「恢復原名」。');
      input.focus();
      return;
    }
    problem('');
    busy(true);
    try {
      const result = await api('setDisplayName', current.token, value);
      if (!active()) return;
      if (typeof result?.displayName !== 'string') throw Error('未取得更新結果，請重試。');
      close();
      apply(result.displayName);
    } catch (e) {
      if (!active()) return;
      busy(false);
      if (e.code === 'LOGIN_REQUIRED') { close(); handle(e); return; }
      problem(e.message || '儲存失敗，請重試。');
      input.focus();
    }
  }
  byId('homeDisplayName').onclick = byId('drawerDisplayName').onclick = open;
  form.onsubmit = event => { event.preventDefault(); submit(input.value); };
  reset.onclick = () => submit(null);
  byId('displayNameCancel').onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  input.oninput = () => problem('');
  return { close };
}
