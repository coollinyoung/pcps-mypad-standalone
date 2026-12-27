/**
 * 【繁體中文註解版】看板名稱、說明、貼文寬度、字型與背景的編輯介面
 * 即時套用外觀，合併連續修改後依序儲存；背景檔完成上傳後才提交引用。
 * 保存使用外觀專用版號，遇到其他教師同時修改會保留草稿並要求重新核對。更名後伺服器會更新 SQLite 看板索引。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { BOARD_LAYOUTS, normalizeBoardLayout, BOARD_FONTS, normalizeBoardFont, appearanceTheme, backgroundStyle, backgroundName, backgroundHeadingStyle } from './backgrounds.js';
import { setupBackgroundPicker } from './background-picker.js';
/**
 * setupAppearance — 即時套用外觀，合併連續修改後依序儲存；背景檔完成上傳後才提交引用。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupAppearance({
  context, api, id, store, apply, refresh, handle, tell = () => {}, photos = {}, refreshScroll = () => {}, refreshLayout = () => {},
}) {
  const $ = (name) => document.getElementById(name),
    form = $('appearanceForm');
  let sub = null,
    draft = null,
    timer = null,
    saving = false,
    busy = false,
    composing = false,
    generation = 0,
    backgroundId = null,
    backgroundURL = null,
    loading = false,
    retryAt = 0,
    loadGeneration = 0,
    message = '';
  const key = () => 'mypad:appearance:' + sub;
  const canEdit = () => context().board?.role === 'teacher' && !document.body.dataset.embed &&
    !!sub && context().identity?.sub === sub;
  const locked = () => busy || (!!draft?.pending && !saving) || !!draft?.conflict;
  function persist() {
    if (!draft?.dirty && !draft?.pending) return store.remove(key());
    // 圖片可能接近 1 MB，傳送中的圖片與下一筆草稿相同時只保存一次。
    const saved = draft.file && draft.sent?.file === draft.file
      ? { ...draft, sent: { input: draft.sent.input, sameFile: true } }
      : draft;
    store.set(key(), JSON.stringify(saved));
  }
  function fromBoard() {
    const b = context().board;
    return {
      title: b.title,
      description: b.description,
      backgroundId: b.appearance?.background?.id || null,
      backgroundTheme: appearanceTheme(b.appearance),
      postWidth: b.appearance?.postWidth || 'wide',
      boardFont: normalizeBoardFont(b.appearance?.boardFont) || 'default',
      boardLayout: normalizeBoardLayout(b.appearance?.boardLayout) || 'columns',
      baseRevision: b.appearance?.revision || 1,
      operationId: id(),
      dirty: false,
      pending: false,
      file: null,
    };
  }
  const draftTheme = () =>
    draft?.backgroundTheme || { type: draft?.backgroundId || draft?.file ? 'upload' : 'default' };
  const dataURL = (file) => 'data:' + file.mime + ';base64,' + file.base64;
  function fill() {
    if (!draft) return;
    $('appearanceName').value = draft.title;
    $('appearanceDescription').value = draft.description;
    const wide = (draft.postWidth || context().board?.appearance?.postWidth) !== 'standard';
    $('postWidthStandard').checked = !wide;
    $('postWidthWide').checked = wide;
    const font = draft.boardFont || context().board?.appearance?.boardFont || 'default';
    for (const value of BOARD_FONTS) $('boardFont-' + value).checked = value === font;
    const layout = normalizeBoardLayout(draft.boardLayout || context().board?.appearance?.boardLayout) || 'columns';
    for (const value of BOARD_LAYOUTS) $('boardLayout-' + value).checked = value === layout;
  }
  function preview() {
    // 選取後先呈現草稿，讓教師不用關閉設定就能比較外觀。這一步不表示遠端儲存已完成。
    const theme = draftTheme(),
      src = draft?.file ? dataURL(draft.file) : draft?.backgroundId === backgroundId ? backgroundURL : null;
    Object.assign($('backgroundPreviewSurface').style, backgroundStyle(theme, photos, src), {
      backgroundAttachment: 'scroll',
    });
    $('backgroundName').textContent =
      backgroundName(theme) + (draft?.file ? ' · ' + draft.file.name : '');
    picker.sync(theme);
  }
  function controls() {
    const disabled = locked() || !canEdit();
    for (const node of form.querySelectorAll('input,textarea,button')) node.disabled = disabled;
    $('chooseBackground').disabled = disabled || saving;
    const retry = !!(draft?.failed || (draft?.pending && !saving));
    $('saveAppearance').hidden = !retry || !!draft?.conflict;
    $('saveAppearance').disabled = busy || saving || !retry || !canEdit();
    $('saveAppearance').textContent = draft?.pending ? '確認／重試儲存' : '重試儲存';
    $('reloadAppearance').hidden = !retry && !draft?.conflict;
    $('reloadAppearance').disabled = busy || saving;
    $('appearanceStatus').textContent = message || '變更會自動儲存';
    $('appearanceStatus').classList.toggle('error', !!(retry || draft?.conflict));
  }
  function cancelTimer() {
    clearTimeout(timer);
    timer = null;
  }
  function schedule(delay) {
    // 連續切換顏色與輸入文字會反覆觸發。重新計時合併寫入，避免每次按鍵都發出一次請求。
    cancelTimer();
    if (composing || !canEdit() || !draft?.dirty || draft.conflict) return;
    timer = setTimeout(() => {
      timer = null;
      save();
    }, delay);
  }
  // 先在老師畫面套用，短時間內的連續選取只寫入最後一次。輸入法組字時不送出半個字。
  function changed(delay = 220) {
    if (!draft || !canEdit() || locked()) return;
    draft.title = $('appearanceName').value;
    draft.description = $('appearanceDescription').value;
    draft.backgroundTheme = draftTheme();
    draft.postWidth = $('postWidthWide').checked ? 'wide' : 'standard';
    draft.boardFont = BOARD_FONTS.find((v) => $('boardFont-' + v).checked) || 'default';
    draft.boardLayout = BOARD_LAYOUTS.find((v) => $('boardLayout-' + v).checked) || 'columns';
    draft.dirty = true;
    draft.auto = true;
    draft.failed = false;
    draft.operationId = id();
    message = draft.title.trim() ? '正在自動儲存…' : '請填寫看板名稱，才能自動儲存。';
    paintBoard();
    persist();
    controls();
    schedule(delay);
  }
  function clearBackground() {
    loadGeneration++;
    loading = false;
    backgroundId = null;
    retryAt = 0;
    if (backgroundURL?.startsWith('blob:')) URL.revokeObjectURL(backgroundURL);
    backgroundURL = null;
    Object.assign(document.body.style, backgroundStyle({ type: 'default' }));
    paintHeading({ type: 'default' });
    document.body.classList.remove('custom-background');
    $('backgroundLoadStatus').textContent = '';
    $('appearanceSample').style.backgroundImage = '';
  }
  function paintBoard() {
    const board = context().board;
    if (!board) return;
    const local = canEdit() && draft?.dirty && !draft.conflict;
    const theme = local ? draftTheme() : appearanceTheme(board.appearance);
    const src = local && draft.file ? dataURL(draft.file) : backgroundURL;
    const style = backgroundStyle(theme, photos, src);
    Object.assign(document.body.style, style);
    Object.assign($('appearanceSample').style, style, {
      backgroundColor: style.backgroundColor || '#f8dc99', backgroundAttachment: 'scroll',
    });
    document.body.classList.toggle('custom-background', theme.type !== 'default');
    paintHeading(theme);
    const width = (local && draft.postWidth) || board.appearance?.postWidth || 'wide';
    const font = normalizeBoardFont((local && draft.boardFont) || board.appearance?.boardFont) || 'default';
    const data = document.body.dataset;
    const layout = normalizeBoardLayout((local && draft.boardLayout) || board.appearance?.boardLayout) || 'columns';
    if (data.boardLayout !== layout) {
      data.boardLayout = layout;
      $('boardLayoutHint').textContent = {
        columns: '各欄獨立捲動，拖曳貼文即可調整順序。',
        wall: '把各欄的貼文排在同一面牆上，卡片會標示所屬欄位。',
        table: '每篇貼文占一列，依欄位分組，可左右捲動查看附件與留言。',
        map: '點選左側清單或圖釘閱讀貼文。拖曳圖釘可選擇地點，未定位貼文顯示在下方。',
        timeline: '各欄依序展開，貼文依建立時間由左至右排列（臺北時間）。',
      }[layout];
      $('postWidthHint').textContent = layout === 'table' ? '調整表格中主題、附件與內容的寬度。' : '字級不變，全班同步。';
      refreshLayout();
    }
    if (data.postWidth !== width || data.boardFont !== font) {
      data.postWidth = width;
      data.boardFont = font;
      refreshScroll();
    }
    $('boardTitle').textContent = local ? draft.title.trim() || board.title : board.title;
    $('description').textContent = local ? draft.description : board.description;
  }
  function paintHeading(theme) {
    // 只調整標題文字，不改背景資料；切換課程／重置時也一併更新，避免沿用上一面牆的配色。
    for (const [name, value] of Object.entries(backgroundHeadingStyle(theme)))
      document.body.style.setProperty(name, value);
  }
  async function loadBackground() {
    // 自訂圖片需要非同步載入。教師快速換圖時，較早下載完成的背景不能蓋掉後來的選擇。
    const { board, token } = context(),
      asset =
        appearanceTheme(board?.appearance).type === 'upload' ? board?.appearance?.background : null;
    if (!asset) {
      if (backgroundId || backgroundURL) clearBackground();
      paintBoard();
      preview();
      return;
    }
    if (asset.id !== backgroundId) {
      clearBackground();
      backgroundId = asset.id;
    }
    paintBoard();
    preview();
    if (backgroundURL || loading || Date.now() < retryAt) return;
    const expected = backgroundId,
      epoch = ++loadGeneration;
    loading = true;
    try {
      const r = await api('getBoardBackground', token, expected);
      if (
        epoch !== loadGeneration ||
        context().token !== token ||
        context().board?.appearance?.background?.id !== expected
      )
        return;
      if (!/^image\/(png|jpeg|webp)$/.test(r.mime)) throw Error('無法讀取背景圖片。');
      backgroundURL = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0))], { type: r.mime }),
      );
      paintBoard();
      preview();
    } catch (e) {
      if (epoch === loadGeneration) {
        retryAt = Date.now() + 30000;
        $('backgroundLoadStatus').textContent = '背景暫時無法載入，稍後會自動重試。';
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    } finally {
      if (epoch === loadGeneration) {
        loading = false;
        if (backgroundURL) $('backgroundLoadStatus').textContent = '';
      }
    }
  }
  function conflict() {
    cancelTimer();
    if (!draft.conflict && !$('functionDrawer').open) tell('外觀已由其他視窗修改，請開啟「看板外觀」確認。', true);
    draft.conflict = true;
    message = '其他視窗已修改外觀。草稿已保留，請先確認最新設定。';
    persist();
    paintBoard();
    controls();
  }
  function sync() {
    const { board, identity } = context();
    let restored = false;
    if (sub !== identity?.sub) {
      cancelTimer();
      generation++;
      saving = busy = composing = false;
      sub = identity?.sub;
      try {
        draft = canEdit() ? JSON.parse(store.get(key()) || 'null') : null;
        if (draft?.sent?.sameFile) draft.sent = { input: draft.sent.input, file: draft.file };
      } catch {
        draft = null;
      }
      restored = !!draft?.dirty;
      message = draft?.pending ? '上次儲存尚未確認。' : restored ? '已恢復外觀草稿。' : '';
      fill();
    }
    $('appearanceSection').hidden = !canEdit();
    if (!canEdit()) cancelTimer();
    if (board && (!draft || (!draft.dirty && !draft.pending && !saving && !busy))) {
      draft = fromBoard();
      fill();
    }
    if (draft?.dirty && canEdit() && !draft.pending && !saving &&
        (board.appearance?.revision || 1) !== draft.baseRevision) {
      conflict();
    } else if (restored && draft.conflict) {
      conflict();
    } else if (restored && draft.auto && !draft.failed) {
      schedule(0);
    } else if (restored && !draft.auto && !draft.pending) {
      // 舊版草稿未曾要求自動儲存，保留供老師確認。
      draft.failed = true;
      message = '有舊版未儲存的草稿，請確認後重試或載入最新設定。';
    }
    controls();
    loadBackground();
  }
  async function prepare(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024)
      throw Error('請選擇 10 MB 以內的 JPG、PNG 或 WebP 圖片。');
    const url = URL.createObjectURL(file),
      img = new Image();
    try {
      img.src = url;
      await img.decode();
      if (
        !img.naturalWidth ||
        !img.naturalHeight ||
        img.naturalWidth * img.naturalHeight > 50000000
      )
        throw Error('圖片尺寸過大，請先縮小後再選取。');
      const ratio = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)),
        canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let data;
      for (const quality of [0.82, 0.65, 0.45]) {
        data = canvas.toDataURL('image/jpeg', quality);
        if (data.length <= 900000) break;
      }
      if (data.length > 900000) throw Error('圖片壓縮後仍太大，請選擇較小的圖片。');
      return {
        id: id(),
        name: file.name.replace(/\.[^.]+$/, '').slice(0, 150) + '-背景.jpg',
        mime: 'image/jpeg',
        base64: data.split(',')[1],
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const picker = setupBackgroundPicker({
    photos,
    choose(theme) {
      if (!draft || !canEdit() || locked()) return;
      draft.backgroundTheme = theme;
      draft.backgroundId = null;
      draft.file = null;
      changed();
      preview();
    },
  });
  for (const value of BOARD_FONTS) $('boardFont-' + value).onchange = () => changed();
  for (const value of BOARD_LAYOUTS) $('boardLayout-' + value).onchange = () => changed();
  $('postWidthStandard').onchange = () => changed();
  $('postWidthWide').onchange = () => changed();
  for (const input of [$('appearanceName'), $('appearanceDescription')]) {
    input.oncompositionstart = () => {
      composing = true;
      cancelTimer();
    };
    input.oncompositionend = () => {
      composing = false;
      changed(750);
    };
    input.oninput = () => changed(750);
  }
  $('chooseBackground').onclick = () => $('backgroundInput').click();
  $('backgroundInput').onchange = async () => {
    const file = $('backgroundInput').files?.[0];
    if (!file || !canEdit() || locked() || saving) return;
    cancelTimer();
    const epoch = ++generation;
    busy = true;
    message = '正在縮小背景圖片…';
    controls();
    try {
      const prepared = await prepare(file);
      if (epoch !== generation || !canEdit()) return;
      draft.file = prepared;
      draft.backgroundId = null;
      draft.backgroundTheme = { type: 'upload' };
      busy = false;
      changed();
      preview();
    } catch (e) {
      if (epoch === generation) {
        message = e.message || '無法讀取這張圖片。';
        if (draft.auto && draft.dirty && !draft.failed) schedule(0);
      }
    } finally {
      if (epoch === generation) {
        busy = false;
        $('backgroundInput').value = '';
        controls();
      }
    }
  };
  $('removeBackground').onclick = () => {
    if (!draft || !canEdit() || locked()) return;
    draft.file = null;
    draft.backgroundId = null;
    draft.backgroundTheme = { type: 'default' };
    changed();
    preview();
  };
  $('reloadAppearance').onclick = async () => {
    if (busy || saving || !canEdit()) return;
    cancelTimer();
    const epoch = ++generation;
    busy = true;
    controls();
    try {
      const refreshed = await refresh();
      if (epoch !== generation || !canEdit()) return;
      if (!refreshed) throw Error('無法讀取最新設定，原草稿仍保留。');
      draft = fromBoard();
      persist();
      fill();
      loadBackground();
      message = '已載入最新設定。';
    } catch (e) {
      if (epoch === generation) message = e.message;
    } finally {
      if (epoch === generation) {
        busy = false;
        controls();
      }
    }
  };
  // 傳送中的內容與最新選擇分開。斷線重試沿用完全相同的要求，不能把新值套到舊操作識別碼。
  function snapshot() {
    const { operationId, baseRevision, title, description, backgroundId, backgroundTheme, postWidth, boardFont, boardLayout } = draft;
    return {
      operationId, baseRevision, title, description, backgroundId,
      ...(postWidth ? { postWidth } : {}),
      ...(boardFont ? { boardFont } : {}),
      ...(boardLayout ? { boardLayout } : {}),
      ...(backgroundTheme ? { backgroundTheme } : {}),
    };
  }
  async function save() {
    // 送出時保留這一批的快照及檔案。等待期間草稿可以繼續變動，成功後只確認送出的部分。
    // 若別的分頁已修改外觀，請讓使用者先處理衝突，不能以整份舊草稿強制覆寫。
    if (busy || saving || composing || !canEdit() || !draft?.dirty || draft.conflict) return;
    cancelTimer();
    if (!draft.pending && !draft.title.trim()) {
      if (!$('functionDrawer').open) tell('看板名稱不能留空，請開啟「看板外觀」填寫名稱。', true);
      message = '請填寫看板名稱，才能自動儲存。';
      controls();
      return;
    }
    const epoch = generation, { token } = context();
    const sent = draft.sent || { input: snapshot(), file: draft.file };
    const current = () => epoch === generation && context().token === token && canEdit();
    draft.sent = sent;
    draft.pending = true;
    draft.failed = false;
    saving = true;
    message = '正在自動儲存…';
    persist();
    controls();
    try {
      if (sent.file && !sent.input.backgroundId) {
        const a = await api('uploadBoardBackground', token, sent.file);
        if (!current()) return;
        sent.input.backgroundId = a.id;
        persist();
      }
      const r = await api('setBoardAppearance', token, sent.input);
      if (!current()) return;
      if (!r.saved || !r.board) throw Error('尚未確認保存。');
      const queued = draft.operationId !== sent.input.operationId;
      draft.pending = false;
      delete draft.sent;
      if (sent.file && r.board.appearance?.background?.id === sent.input.backgroundId) {
        clearBackground();
        backgroundId = sent.input.backgroundId;
        backgroundURL = dataURL(sent.file);
        if (draft.file?.id === sent.file.id) {
          draft.file = null;
          draft.backgroundId = backgroundId;
        }
      }
      apply(r.board);
      if (!current()) return;
      if (queued) {
        const revision = r.board.appearance?.revision || 1;
        if (revision > sent.input.baseRevision + 1 ||
            revision !== (context().board.appearance?.revision || 1)) {
          conflict();
          return;
        }
        draft.baseRevision = revision;
        message = '正在自動儲存…';
        if (timer === null) schedule(0);
      } else {
        draft = fromBoard();
        fill();
        message = '已保存，全班同步';
      }
      persist();
      loadBackground();
    } catch (err) {
      if (!current()) return;
      cancelTimer();
      const definite = [
        'INVALID_INPUT', 'FORBIDDEN', 'APPEARANCE_CONFLICT', 'OPERATION_CONFLICT',
        'INVALID_IMAGE', 'INVALID_FILE', 'FILE_SIZE', 'FILE_LIMIT', 'FILE_CONFLICT', 'PROTOTYPE_LIMIT',
      ].includes(err.code);
      if (definite) {
        draft.pending = false;
        delete draft.sent;
      }
      draft.failed = true;
      if (err.code === 'APPEARANCE_CONFLICT') conflict();
      else {
        message = (err.message || '連線中斷，尚未確認保存。') + ' 請重試。';
        if (!$('functionDrawer').open) tell('外觀尚未確認儲存，請開啟「看板外觀」重試。', true);
        persist();
      }
      if (err.code === 'LOGIN_REQUIRED') handle(err);
    } finally {
      if (epoch === generation) {
        saving = false;
        controls();
      }
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    return save();
  };
  return {
    hasUnsaved: () => !!(draft?.dirty || draft?.pending || saving),
    sync,
    flush() {
      if (timer !== null) return save();
    },
    reset() {
      cancelTimer();
      delete document.body.dataset.postWidth;
      delete document.body.dataset.boardFont;
      delete document.body.dataset.boardLayout;
      generation++;
      busy = saving = composing = false;
      sub = null;
      draft = null;
      message = '';
      clearBackground();
      picker.reset();
      $('appearanceSection').hidden = true;
      $('backgroundLoadStatus').textContent = '';
      $('backgroundInput').value = '';
    },
  };
}
