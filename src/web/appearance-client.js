/**
 * 【繁體中文註解版】看板名稱、說明及背景的編輯介面
 * 將純色、紋理、漸層、內建照片及自訂上傳組成外觀草稿；背景檔完成上傳後才提交引用。
 * 保存使用外觀專用版號，遇到其他教師同時修改會保留草稿並要求重新核對。更名後伺服器會更新 SQLite 看板索引。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { appearanceTheme, backgroundStyle, backgroundName, backgroundHeadingStyle } from './backgrounds.js';
import { setupBackgroundPicker } from './background-picker.js';
/**
 * setupAppearance — 將純色、紋理、漸層、內建照片及自訂上傳組成外觀草稿；背景檔完成上傳後才提交引用。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupAppearance({ context, api, id, store, apply, refresh, handle, photos = {} }) {
  const $ = (name) => document.getElementById(name),
    form = $('appearanceForm');
  let sub = null,
    draft = null,
    busy = false,
    generation = 0,
    backgroundId = null,
    backgroundURL = null,
    loading = false,
    retryAt = 0,
    loadGeneration = 0,
    message = '';
  const key = () => 'mypad:appearance:' + sub;
  function persist() {
    if (draft?.dirty || draft?.pending) store.set(key(), JSON.stringify(draft));
    else store.remove(key());
  }
  function fromBoard() {
    const b = context().board;
    return {
      title: b.title,
      description: b.description,
      backgroundId: b.appearance?.background?.id || null,
      backgroundTheme: appearanceTheme(b.appearance),
      baseRevision: b.appearance?.revision || 1,
      operationId: id(),
      dirty: false,
      pending: false,
      file: null,
    };
  }
  const draftTheme = () =>
    draft?.backgroundTheme || { type: draft?.backgroundId || draft?.file ? 'upload' : 'default' };
  function fill() {
    if (!draft) return;
    $('appearanceName').value = draft.title;
    $('appearanceDescription').value = draft.description;
    preview();
  }
  function preview() {
    const theme = draftTheme(),
      src = draft?.file
        ? 'data:' + draft.file.mime + ';base64,' + draft.file.base64
        : draft?.backgroundId === backgroundId
          ? backgroundURL
          : null;
    $('backgroundPreview').hidden = true;
    $('backgroundPreview').removeAttribute('src');
    Object.assign($('backgroundPreviewSurface').style, backgroundStyle(theme, photos, src), {
      backgroundAttachment: 'scroll',
    });
    $('backgroundDefault').hidden = false;
    $('backgroundName').textContent =
      backgroundName(theme) + (draft?.file ? ' · ' + draft.file.name : '');
    picker.sync(theme);
  }
  function controls() {
    const locked = busy || !!draft?.pending;
    for (const node of form.querySelectorAll('input,textarea,button')) node.disabled = locked;
    $('saveAppearance').disabled = busy || !draft || (!draft.dirty && !draft.pending);
    $('saveAppearance').textContent = draft?.pending ? '確認／重試儲存' : '儲存看板外觀';
    $('reloadAppearance').disabled = busy;
    $('appearanceStatus').textContent = message;
    $('appearanceStatus').classList.toggle('error', !!draft?.conflict);
  }
  function changed() {
    if (!draft || busy || draft.pending) return;
    draft.title = $('appearanceName').value;
    draft.description = $('appearanceDescription').value;
    draft.backgroundTheme = draftTheme();
    draft.dirty = true;
    draft.operationId = id();
    draft.conflict = false;
    message = '尚未儲存，修改只在此處預覽。';
    persist();
    controls();
  }
  function clearBackground() {
    loadGeneration++;
    loading = false;
    backgroundId = null;
    retryAt = 0;
    if (backgroundURL) URL.revokeObjectURL(backgroundURL);
    backgroundURL = null;
    Object.assign(document.body.style, backgroundStyle({ type: 'default' }));
    paintHeading({ type: 'default' });
    document.body.classList.remove('custom-background');
    $('backgroundLoadStatus').textContent = '';
  }
  function paintBoard() {
    const theme = appearanceTheme(context().board?.appearance);
    Object.assign(document.body.style, backgroundStyle(theme, photos, backgroundURL));
    document.body.classList.toggle('custom-background', theme.type !== 'default');
    paintHeading(theme);
  }
  function paintHeading(theme) {
    // 只調整標題文字，不改背景資料；切換課程／重置時也一併更新，避免沿用上一面牆的配色。
    for (const [name, value] of Object.entries(backgroundHeadingStyle(theme)))
      document.body.style.setProperty(name, value);
  }
  async function loadBackground() {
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
  function sync() {
    const { board, identity } = context();
    $('appearanceSection').hidden = board?.role !== 'teacher' || !!document.body.dataset.embed;
    if (sub !== identity?.sub) {
      sub = identity?.sub;
      try {
        draft = JSON.parse(store.get(key()) || 'null');
      } catch {
        draft = null;
      }
      message = draft?.pending
        ? '上次儲存尚未確認，請按「確認／重試儲存」。'
        : draft?.dirty
          ? '已恢復尚未儲存的外觀草稿。'
          : '';
      fill();
    }
    if (board && (!draft || (!draft.dirty && !draft.pending && !busy))) {
      draft = fromBoard();
      fill();
    }
    if (
      draft?.dirty &&
      board &&
      (board.appearance?.revision || 1) !== draft.baseRevision &&
      !draft.pending
    )
      message = '其他視窗已修改外觀。草稿已保留，請先查看最新設定。';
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
      if (!draft || busy || draft.pending) return;
      draft.backgroundTheme = theme;
      draft.backgroundId = null;
      draft.file = null;
      changed();
      preview();
    },
  });
  $('appearanceName').oninput = changed;
  $('appearanceDescription').oninput = changed;
  $('chooseBackground').onclick = () => $('backgroundInput').click();
  $('backgroundInput').onchange = async () => {
    const file = $('backgroundInput').files?.[0];
    if (!file || busy || draft?.pending) return;
    const epoch = ++generation;
    busy = true;
    message = '正在縮小背景圖片…';
    controls();
    try {
      const prepared = await prepare(file);
      if (epoch !== generation) return;
      draft.file = prepared;
      draft.backgroundId = null;
      draft.backgroundTheme = { type: 'upload' };
      busy = false;
      changed();
      preview();
    } catch (e) {
      if (epoch === generation) message = e.message || '無法讀取這張圖片。';
    } finally {
      if (epoch === generation) {
        busy = false;
        $('backgroundInput').value = '';
        controls();
      }
    }
  };
  $('removeBackground').onclick = () => {
    if (!draft || busy || draft.pending) return;
    draft.file = null;
    draft.backgroundId = null;
    draft.backgroundTheme = { type: 'default' };
    changed();
    preview();
  };
  $('reloadAppearance').onclick = async () => {
    if (busy) return;
    const epoch = ++generation;
    busy = true;
    controls();
    try {
      const refreshed = await refresh();
      if (epoch !== generation) return;
      if (!refreshed) throw Error('無法讀取最新設定，原草稿仍保留。');
      draft = fromBoard();
      persist();
      fill();
      message = '已載入最新設定。';
    } catch (e) {
      message = e.message;
    } finally {
      if (epoch === generation) {
        busy = false;
        controls();
      }
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || context().board?.role !== 'teacher' || !draft) return;
    if (!form.reportValidity()) return;
    const epoch = ++generation,
      { token } = context();
    draft.pending = true;
    draft.dirty = true;
    busy = true;
    message = '正在保存看板外觀…';
    persist();
    controls();
    const current = () => epoch === generation && context().token === token;
    try {
      if (draft.file) {
        const a = await api('uploadBoardBackground', token, draft.file);
        if (!current()) return;
        draft.backgroundId = a.id;
        draft.file = null;
        persist();
      }
      const r = await api('setBoardAppearance', token, {
        operationId: draft.operationId,
        baseRevision: draft.baseRevision,
        title: draft.title,
        description: draft.description,
        backgroundId: draft.backgroundId,
        ...(draft.backgroundTheme ? { backgroundTheme: draft.backgroundTheme } : {}),
      });
      if (!current()) return;
      if (!r.saved) throw Error('尚未確認保存。');
      draft.dirty = false;
      draft.pending = false;
      persist();
      apply(r.board);
      draft = fromBoard();
      fill();
      message = '已保存至老師電腦，全班將自動更新。';
    } catch (err) {
      if (!current()) return;
      const definite = [
        'INVALID_INPUT',
        'FORBIDDEN',
        'APPEARANCE_CONFLICT',
        'OPERATION_CONFLICT',
        'INVALID_IMAGE',
        'INVALID_FILE',
        'FILE_SIZE',
        'FILE_LIMIT',
        'FILE_CONFLICT',
        'PROTOTYPE_LIMIT',
      ].includes(err.code);
      if (definite) {
        draft.pending = false;
        draft.conflict = err.code === 'APPEARANCE_CONFLICT';
      }
      message =
        (err.message || '連線中斷，尚未確認保存。') + (definite ? '' : ' 請按「確認／重試儲存」。');
      persist();
      if (err.code === 'LOGIN_REQUIRED') handle(err);
    } finally {
      if (epoch === generation) {
        busy = false;
        controls();
      }
    }
  };
  return {
    sync,
    reset() {
      generation++;
      busy = false;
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
