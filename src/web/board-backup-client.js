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
    if (!enabled || busy) return;
    const run = ++serial, { token, board } = context(), operation = id();
    const valid = () => serial === run && token === context().token && enabled;
    const scope = host ? 'host' : 'board', folder = host ? '主機備份' : '看板備份';
    const select = $('vaultFiles'), start = $('vaultStart');
    $('functionDrawer').close();
    $('vaultTitle').textContent = load ? host ? '匯入完整備份' : '匯入看板備份' : host ? '完整備份' : '備份看板';
    $('vaultHint').textContent = load
      ? (host ? '匯入全部看板為獨立副本。現有部署與看板均保留。' : '匯入為獨立看板，原看板和其他班級不變。') +
        (cloud ? ' 請選擇 Drive 的備份。' : ' 可直接選本機紀錄，或選擇已下載的看板 ZIP。')
      : (host ? '保存這個部署的全部看板與附件。' : '只保存「' + board.title + '」的看板、成員、作品與附件。') +
        (cloud ? ' 存至部署者的 Google Drive。' : ' 先存教師主機，已授權時同步至 Google Drive。') + ' 位置為 MyPad／' + folder + '。';
    $('vaultLink').hidden = true;
    $('vaultPick').hidden = !load || cloud;
    select.hidden = true;
    select.replaceChildren();
    start.hidden = load;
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
    start.onclick = () => task(async () => {
      msg(load ? '正在讀取及核對備份…' : '正在建立備份，請保持視窗開啟…');
      const item = files[select.selectedIndex];
      if (load && !item) return;
      if (load && !cloud) {
        const chunks = [];
        for (let offset = 0; offset < item.size;) {
          const data = await rpc('read', { id: item.id, offset });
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
        result = await rpc(load ? 'restore' : 'save', load ? { source: item.id } : {});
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
      for (const f of files) select.add(new Option(f.name, f.id));
      select.hidden = start.hidden = !files.length;
      msg(files.length ? '' : '尚無可選的備份。');
    });
  }
  for (const key of ['saveBoardBackup', 'loadBoardBackup', 'saveHostBackup', 'loadHostBackup']) {
    if ($(key)) $(key).onclick = () => open(key.startsWith('load'), key.includes('Host'));
  }
  return {
    sync(ok) {
      enabled = !!ok;
      $('saveBoardBackup').hidden = $('loadBoardBackup').hidden = !enabled;
      if (cloud) $('saveHostBackup').hidden = $('loadHostBackup').hidden = !enabled || !context().board?.canBackupHost;
      if (!enabled && dialog.open) close();
    },
  };
}
