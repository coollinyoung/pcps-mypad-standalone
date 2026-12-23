/** 齒輪中的兩種備份分流。每次開啟重新取得清單，匯入一定另做確認。 */
export function setupBoardBackup({ context, api, id, handle }) {
  const $ = key => document.getElementById(key);
  const cloud = !!$('saveHostBackup');
  const dialog = document.createElement('dialog');
  dialog.id = 'boardVault';
  dialog.className = 'small-dialog';
  dialog.setAttribute('aria-labelledby', 'vaultTitle');
  dialog.innerHTML = '<div class="dialog-heading"><h2 id="vaultTitle"></h2><button id="vaultClose" type="button" class="secondary">關閉</button></div>' +
    '<p id="vaultHint"></p><select id="vaultFiles" aria-label="備份檔案" hidden></select>' +
    '<div class="vault-actions"><button id="vaultStart" type="button"></button>' +
    '<button id="vaultPick" class="secondary" type="button" hidden>選擇看板 ZIP</button></div>' +
    '<p id="vaultStatus" role="status"></p><a id="vaultLink" target="_blank" rel="noopener noreferrer" hidden>開啟備份資料夾 ↗</a>';
  document.body.append(dialog);
  // 啟動器只指定要開的面板。帳號、權限與看板清單由目前登入工作階段提供。
  const intentKey = 'mypad:backup-intent';
  let intent = document.body.dataset.vault || new URLSearchParams(document.location?.search).get('vault');
  try {
    if (['save','load','hostsave','hostload'].includes(intent))
      sessionStorage.setItem(intentKey, JSON.stringify({intent, until:Date.now()+600000}));
    else {
      const prior = JSON.parse(sessionStorage.getItem(intentKey) || 'null');
      if (prior?.until > Date.now()) intent = prior.intent;
    }
  } catch {}
  let home = null;
  const isHome = () => $('teacherHome')?.hidden === false && home?.token === context().token;
  const allowed = () => isHome() ? home.canCreate : enabled;
  const hostAllowed = () => cloud && (isHome() ? home.canBackupHost : context().board?.canBackupHost);
  let serial = 0, enabled = false, busy = false;
  const msg = s => { $('vaultStatus').textContent = s; };
  const controls = lock => {
    busy = lock;
    for (const el of dialog.querySelectorAll('button,select')) el.disabled = lock;
  };
  const close = () => { serial++; dialog.close(); controls(false); msg(''); $('vaultFiles').replaceChildren(); $('vaultLink').removeAttribute('href'); };
  $('vaultClose').onclick = close;
  dialog.oncancel = e => { e.preventDefault(); if (!busy) close(); };
  const toImport = file => {
    close();
    $('loadBoardBackup').dispatchEvent(new CustomEvent('board-file', { detail: file }));
  };
  $('vaultPick').onclick = () => toImport(null);
  async function open(load, host) {
    if (!allowed() || busy || (host && !hostAllowed())) return;
    const run = ++serial, { token, board } = context(), operation = id();
    const valid = () => serial === run && token === context().token && allowed();
    const scope = host ? 'host' : 'board', folder = host ? 'Server' : 'Pad';
    const select = $('vaultFiles'), start = $('vaultStart');
    $('functionDrawer').close();
    $(cloud ? 'padOptions' : 'teacherDriveDialog').close();
    $('vaultTitle').textContent = load ? host ? '匯入整機備份' : '匯入看板' : host ? '整機備份' : '備份看板';
    $('vaultHint').textContent = (load
      ? (host ? '匯入全部看板為獨立副本，保留現有部署。' : '匯入為新看板，保留原看板。') +
        (cloud ? '請選擇備份。' : '可選取本機或 Drive 紀錄，也可自行選取看板 ZIP。')
      : (host ? '保存全部看板與附件。' : '請選擇您擁有的看板。') +
        (cloud ? '存至部署者的 Google Drive。' : '存至教師主機，已授權時同步至 Google Drive。')) +
      ' 位置為 MyPad/' + folder + '。';
    select.setAttribute('aria-label', load ? '備份檔案' : '選擇看板');
    $('vaultLink').hidden = true;
    $('vaultPick').hidden = !load || cloud;
    select.hidden = true;
    select.replaceChildren();
    start.hidden = load || !host;
    start.textContent = load ? '確認匯入' : '開始備份';
    msg('');
    dialog.showModal();
    const rpc = (action, extra = {}) => api('boardBackup', token, { action, scope, id: operation, ...extra });
    async function task(fn) {
      if (busy || !valid()) return;
      controls(true);
      try { await fn(); }
      catch (e) {
        if (valid()) {
          msg(e.message || '操作未完成，請重試。');
          if (e.code === 'LOGIN_REQUIRED') handle(e);
        }
      } finally { if (valid()) controls(false); }
    }
    let files = [];
    if (!load && !host) await task(async () => {
      msg('正在核對可備份的看板…');
      const result = await api('listMyBoards', token);
      if (!valid()) return;
      files = result.boards.filter(b => b.isOwner && !b.deleted);
      const current = document.body.dataset.board || '';
      for (const f of files) {
        const duplicate = files.filter(b => b.title === f.title).length > 1;
        const label = (f.title || '未命名看板') + (duplicate ? ' · ' + (f.id ? f.id.slice(0,8) : '預設') : '');
        select.add(new Option(label, f.id, false, f.id === current));
      }
      select.hidden = start.hidden = !files.length;
      msg(files.length ? '' : '目前帳號沒有可備份的自有看板。');
    });
    if (!valid()) return;
    start.onclick = () => task(async () => {
      msg(load ? '正在讀取及核對備份…' : '正在建立備份，請保持視窗開啟…');
      const item = files[select.selectedIndex];
      if ((load || !host) && !item) return;
      if (load && !cloud) {
        const chunks = [];
        for (let offset = 0; offset < item.size;) {
          const data = await rpc('read', { id: item.id, offset, source: item.source, version: item.version });
          if (!valid()) return;
          const bytes = Uint8Array.from(atob(data.base64), c => c.charCodeAt(0));
          if (!bytes.length || offset + bytes.length > item.size) throw Error('看板 ZIP 不完整。');
          chunks.push(new Blob([bytes]));
          offset += bytes.length;
          msg('讀取中 ' + Math.floor(offset / item.size * 100) + '%');
        }
        toImport(new File(chunks, item.name, { type: 'application/zip' }));
        return;
      }
      let result;
      do {
        result = await rpc(load ? 'restore' : 'save', load ? { source: item.id } : host ? {} : { boardId: item.id });
        if (!valid()) return;
        if (result.more) msg('正在核對看板及附件… ' + result.done + ' / ' + result.total);
      } while (result.more);
      start.hidden = select.hidden = true;
      msg(load ? '已匯入 ' + result.boards + ' 個看板。請到「我的看板」重新整理。'
        : '已保存 ' + result.name + '\n' + (cloud ? 'Google Drive' : result.cloud ? '本機及 Google Drive' : '本機') +
          '／MyPad／' + folder + (result.warning ? '\n' + result.warning : ''));
      if (result.folder && /^[a-zA-Z0-9_-]+$/.test(result.folder)) {
        $('vaultLink').href = 'https://drive.google.com/drive/folders/' + result.folder;
        $('vaultLink').hidden = false;
      }
    });
    if (load) await task(async () => {
      msg('正在讀取備份清單…');
      const result = await rpc('list');
      if (!valid()) return;
      files = result.files;
      for (const f of files) select.add(new Option((cloud ? '' : f.source === 'drive' ? 'Drive · ' : '本機 · ') + f.name, f.id));
      select.hidden = start.hidden = !files.length;
      msg(result.warning || (files.length ? '' : '尚無可選的備份。'));
    });
  }
  for (const key of ['saveBoardBackup', 'loadBoardBackup', 'saveHostBackup', 'loadHostBackup']) {
    if ($(key)) $(key).onclick = () => open(key.startsWith('load'), key.includes('Host'));
  }
  function syncButtons() {
    $('saveBoardBackup').hidden = $('loadBoardBackup').hidden = !allowed();
    if (cloud) {
      $('padMenu').hidden = !enabled;
      $('homePadMenu').hidden = !isHome() || !home.canCreate;
      $('hostOptions').hidden = !hostAllowed();
    }
  }
  if (cloud) $('homePadMenu').onclick = $('padMenu').onclick = () => {
    if (!allowed()) return;
    $('functionDrawer').close();
    syncButtons();
    $('padOptions').showModal();
  };
  document.addEventListener('vault-home', e => {
    home = {token:context().token, canCreate:e.detail.canCreate, canBackupHost:e.detail.canBackupHost};
    syncButtons();
    const request = intent;
    intent = null;
    try { sessionStorage.removeItem(intentKey); } catch {}
    if (!['save','load','hostsave','hostload'].includes(request)) return;
    if (!home.canCreate || (request.startsWith('host') && !home.canBackupHost)) {
      $('homeStatus').textContent = '請改用有權限的教師帳號，整機操作限部署擁有者。';
      return;
    }
    void open(request.endsWith('load'), request.startsWith('host'));
  });
  return {
    sync(ok) {
      enabled = !!ok;
      syncButtons();
      if (!allowed() && dialog.open) close();
      if (!allowed() && cloud && $('padOptions').open) $('padOptions').close();
    },
  };
}
