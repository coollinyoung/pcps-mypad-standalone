import { guide } from './learning-rules.js';
/**
 * 【繁體中文註解版】滿版便利貼牆的操作控制器
 * 開啟白板後處理六色輸入、拖曳、邊緣縮放與 Esc／返回；以畫布座標保存資料。
 * 指標移動時先更新視覺位置，完成一次手勢後才送出保存，避免每個像素都呼叫 Apps Script。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { vividInk, vividPaper, paintPaper, addVividOptions } from './vivid-colors.js';
import { clientWindow, windowLabel, activityNow } from './activity-time.js';
import { appendStickyText } from './sticky-links.js';
import {
  STICKY_COLORS,
  STICKY_PALETTE,
  STICKY_LABELS,
  stickySize,
  stickyPosition,
  resizeSticky,
  normalizeStickyDraft,
  stickyPreview,
} from './sticky-layout.js';
/**
 * setupStickyBoard — 開啟白板後處理六色輸入、拖曳、邊緣縮放與 Esc／返回；以畫布座標保存資料。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupStickyBoard({
  context,
  api,
  id,
  refresh,
  handle,
  beforeOpen,
  onSaved,
  document = globalThis.document,
}) {
  const $ = (s) => document.getElementById(s),
    dialog = $('stickyDialog'),
    canvas = $('stickyCanvas'),
    viewport = $('stickyViewport'),
    form = $('stickyForm'),
    win = document.defaultView;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  let selected = null,
    data = null,
    busy = false,
    reading = false,
    generation = 0,
    focus = null,
    editing = null,
    operation = null,
    drag = null,
    scale = 1,
    draft = null,
    afterClose = null;
  // Keep the original note revision and operation id. Never silently rebase or resubmit.
  const held = new Map();
  const sameSession = () => JSON.stringify([context().token, context().subject, context().boardId, context().board?.role]);
  let session;
  function checkSession() {
    const next = sameSession();
    if (session !== next) held.clear();
    session = next;
  }
  const previews = new Map(),
    message = (text) => ($('stickyStatus').textContent = text);
  const current = () => context().board?.posts.find((p) => p.id === selected);
  // 權限可能在白板開啟中改變，先以最新的看板投影停用工具，再讀取完整白板。
  // 畫面提示要區分共貼關閉、分組限制與活動時間。實際寫入仍由後端依當下狀態裁決。
  const blocked = () => !draft && (
    (context().board?.locked && context().board.role !== 'teacher') ||
    !!current()?.stickyRestriction
  );
  const readOnly = () =>
    !!context().board?.studentView ||
    context().board?.settings?.whiteboard === false ||
    blocked() ||
    !data?.canWrite ||
    (!draft && !clientWindow(context().board, 'whiteboard', selected).open);
  const palette = $('stickyPalette');
  const choose = el('button', 'quiet sticky-choose-delete', '刪除單張便利貼');
  choose.type = 'button';
  choose.hidden = true;
  $('stickyCount').after(choose);
  const confirmBox = $('stickyDeleteConfirm');
  const list = el('select'), detail = el('p', 'sticky-delete-preview');
  list.setAttribute('aria-label', '選擇要刪除的便利貼');
  $('stickyCancelDelete').before(list, detail, el('p', '', '只刪除這一張，貼文和其他便利貼都會保留。'));

  // 從完整白板選取，讓重疊或畫面外的便利貼也可單獨管理。
  // 保留選取當時的版本，其他人剛修改過的便利貼不能被舊確認視窗刪掉。
  function hideConfirmation() {
    if (!confirmBox.hidden) {
      for (const child of dialog.children) if (child !== confirmBox) child.inert = false;
    }
    confirmBox.hidden = true;
    confirmBox.note = list.onchange = null;
    list.replaceChildren();
    detail.textContent = '';
  }
  async function confirmNote(target) {
    const run = generation;
    if (busy || readOnly() || !(await commitEdit()) || run !== generation || readOnly()) return;
    const notes = data.notes.filter((n) => n.canManage);
    if (!notes.length || (target && !notes.some((n) => n.id === target.id))) return;
    list.replaceChildren();
    notes.forEach((note, i) => {
      const option = el('option', '', (i + 1) + ' · ' + (note.authorName || '我') + ' · ' + note.body.slice(0, 42));
      option.value = note.id;
      list.append(option);
    });
    list.onchange = () => {
      confirmBox.note = notes.find((n) => n.id === list.value);
      detail.textContent = confirmBox.note?.body || '';
    };
    list.value = (target || notes[0]).id;
    list.onchange();
    for (const child of dialog.children) if (child !== confirmBox) child.inert = true;
    confirmBox.hidden = false;
    list.focus();
  }
  choose.onclick = () => confirmNote();
  function deleteButton(post) {
    const b = context().board;
    if (!post.whiteboardEnabled || !post.canDeleteSticky || !post.stickyCount || post.stickyRestriction ||
        b.studentView || b.settings?.whiteboard === false || (b.locked && b.role !== 'teacher') ||
        !clientWindow(b, 'whiteboard', post.id).open) return null;
    const button = el('button', 'quiet sticky-choose-delete', '刪除單張便利貼');
    button.type = 'button';
    button.onclick = async (event) => {
      event.stopPropagation();
      await open(post);
      if (selected === post.id && data) await confirmNote();
    };
    return button;
  }
  const sharing = el('label', 'sticky-sharing'),
    toggle = el('input'), caption = el('span');
  toggle.type = 'checkbox';
  toggle.id = 'stickyPostSharing';
  toggle.setAttribute('role', 'switch');
  sharing.hidden = true;
  sharing.append(toggle, caption);
  palette.after(sharing);
  const classroomOpen = () => context().board?.settings?.stickyCollaboration !== false;
  function statusText() {
    if (readOnly()) {
      const reason = current()?.stickyRestriction || data?.restriction;
      if (reason === 'section') return '唯讀 · 這個欄位只開放指定組別共貼。';
      if (reason === 'group') return '唯讀 · 只有貼文作者的組員可以共貼。';
      if (reason === 'author') return '唯讀 · 目前僅教師和貼文作者可貼。';
      if (context().board?.studentView) return '學生預覽 · 僅供查看。';
      if (context().board?.settings?.whiteboard === false) return '唯讀 · 老師已暫停便利貼白板。';
      if (context().board?.locked) return '唯讀 · 老師已暫停投稿。';
      return '唯讀檢視 · ' + windowLabel(clientWindow(context().board, 'whiteboard', selected), activityNow());
    }
    if (!classroomOpen() || data?.stickyCollaboration === false)
      return '僅教師及可在此欄投稿的貼文作者可貼。';
    return draft ? '選顏色新增便利貼，發布貼文時一起保存。'
      : '選顏色一起貼，可拖曳移動或拉動邊緣調整大小。';
  }
  toggle.onchange = async () => {
    const enabled = toggle.checked;
    if (busy || readOnly() || !data?.canConfigure || !classroomOpen()) {
      controls();
      return;
    }
    if (draft) {
      data.stickyCollaboration = enabled;
      draft.onSharing?.(enabled);
      message(statusText());
    } else {
      await save({ kind: 'sharing', enabled, baseRevision: data.sharingRevision || 0, operationId: id() });
    }
  };
  addVividOptions($('stickyColor'));
  for (const color of STICKY_COLORS) {
    const b = el('button', 'sticky-color-choice', STICKY_LABELS[color]);
    b.type = 'button';
    paintPaper(b, color);
    b.title = '新增' + STICKY_LABELS[color] + '便利貼';
    b.setAttribute('aria-label', b.title);
    b.onclick = async () => {
      if (await commitEdit()) selectEdit(null, color);
    };
    palette.append(b);
  }
  function controls() {
    sharing.hidden = !data?.canConfigure || !!context().board?.studentView;
    caption.textContent = classroomOpen() ? '這篇開放多人共貼' : '看板已關閉多人共貼';
    if (!busy) toggle.checked = classroomOpen() && data?.stickyCollaboration !== false;
    toggle.disabled = busy || readOnly() || !classroomOpen();
    palette.hidden = !!data && !!readOnly();
    choose.hidden = readOnly() || !data?.notes.some((n) => n.canManage);
    choose.disabled = list.disabled = busy;
    if (!confirmBox.hidden && (choose.hidden || !data.notes.some((n) =>
        n.canManage && n.id === confirmBox.note?.id && n.revision === confirmBox.note.revision)))
      hideConfirmation();
    $('stickyConfirmDelete').disabled = busy || readOnly();
    palette.querySelectorAll('button').forEach((b) => (b.disabled = busy || readOnly()));
    $('stickySave').disabled = busy || readOnly();
    $('stickyCancelEdit').disabled = busy;
    $('stickyText').disabled = busy;
    $('stickyText').readOnly = readOnly();
    $('stickyCancelEdit').textContent = readOnly() ? '放棄草稿' : '取消編輯';
    $('stickyClose').textContent = readOnly() && editedNote() ? '保留草稿並關閉' : '關閉';
    $('stickyColor').disabled = busy || readOnly();
    $('stickyClose').disabled = busy;
    $('stickyCancelDelete').disabled = busy;
  }
  function setScale(value) {
    scale = Number(value);
    canvas.style.transform = 'scale(' + scale + ')';
    $('stickySurface').style.width = 2400 * scale + 'px';
    $('stickySurface').style.height = 1600 * scale + 'px';
  }
  async function close(force = false) {
    if (!force && (busy || (!readOnly() && !(await commitEdit())))) return;
    if (draft && readOnly() && editing && $('stickyText').value.trim()) {
      editing.body = $('stickyText').value;
      editing.color = $('stickyColor').value;
      editing.id = editing.id || id();
      const i = data.notes.findIndex((n) => n.id === editing.id);
      if (i < 0) data.notes.push(editing);
      else data.notes[i] = editing;
      draftChanged();
    }
    if (!draft && selected && editedNote() && session === sameSession()) {
      held.set(selected, { editing, operation, body: $('stickyText').value, color: $('stickyColor').value });
    }
    $('stickyText').value = '';
    const callback = afterClose;
    generation++;
    selected = null;
    data = null;
    reading = false;
    busy = false;
    drag = null;
    editing = null;
    operation = null;
    draft = null;
    afterClose = null;
    form.hidden = true;
    hideConfirmation();
    canvas.replaceChildren(form);
    if (dialog.open) dialog.close();
    document.body.classList.remove('sticky-viewing');
    if (!force) {
      callback?.();
      focus?.focus({ preventScroll: true });
    }
    focus = null;
  }
  function accept(value) {
    // 載入與儲存可能交錯完成。舊快照若蓋過新結果，畫面會暫時少掉其他人剛貼的內容。
    if (value.postId !== selected || (data && value.revision < data.revision)) return;
    data = value;
    if (!draft) {
      const notes = stickyPreview(data.notes);
      previews.set(selected, { revision: data.revision, notes });
      const p = current();
      if (p) {
        p.stickyPreview = notes;
        p.stickyCount = data.notes.length;
        p.canDeleteSticky = data.notes.some((n) => n.canManage);
      }
    }
    paint();
  }
  async function load() {
    if (!selected || reading || draft) return;
    reading = true;
    const run = generation,
      token = context().token,
      postId = selected;
    try {
      const value = await api('getStickyBoard', token, postId);
      if (run !== generation || token !== context().token) return;
      if (session !== sameSession()) return;
      accept(value);
      const copy = held.get(postId);
      if (copy && !editing && data?.postId === postId) {
        ({ editing, operation } = copy);
        held.delete(postId);
        $('stickyText').value = copy.body;
        $('stickyColor').value = copy.color;
        $('stickyFormTitle').textContent = '未送出的便利貼草稿';
        form.hidden = false;
        paint();
      }
      message(editedNote() && readOnly() ? '目前唯讀。可複製文字，關閉後草稿會保留在本分頁。' :
        copy ? '已恢復草稿，請核對後儲存。' : statusText());
      $('stickyRetry').hidden = true;
    } catch (e) {
      if (run !== generation) return;
      message(e.message || '白板載入失敗，請重試。');
      $('stickyRetry').hidden = false;
      if (['LOGIN_REQUIRED', 'WHITEBOARD_UNAVAILABLE', 'JOIN_REQUIRED'].includes(e.code)) {
        if (e.code === 'WHITEBOARD_UNAVAILABLE') void close(true);
        else handle(e);
      }
    } finally {
      if (run === generation) reading = false;
    }
  }
  function place(node, rect) {
    node.style.left = rect.x + 'px';
    node.style.top = rect.y + 'px';
    node.style.width = rect.width + 'px';
    node.style.height = rect.height + 'px';
  }
  function selectEdit(note, color = 'yellow') {
    if (busy || readOnly()) return;
    const size = { width: 320, height: 280 };
    let spot = stickyPosition({
      x: viewport.scrollLeft / scale + 32,
      y: viewport.scrollTop / scale + 32,
      ...size,
    });
    const columns = Math.max(1, Math.floor((viewport.clientWidth / scale - 64) / 340));
    for (let i = 0; i < 60; i++) {
      const c = stickyPosition({
        x: viewport.scrollLeft / scale + 32 + (i % columns) * 340,
        y: viewport.scrollTop / scale + 32 + Math.floor(i / columns) * 300,
        ...size,
      });
      if (
        !data.notes.some(
          (n) =>
            c.x < n.x + stickySize(n).width &&
            c.x + c.width > n.x &&
            c.y < n.y + stickySize(n).height &&
            c.y + c.height > n.y,
        )
      ) {
        spot = c;
        break;
      }
    }
    editing = note ? { ...note, ...stickySize(note) } : { body: '', color, ...spot };
    operation = null;
    $('stickyText').value = editing.body;
    $('stickyColor').value = editing.color;
    $('stickyFormTitle').textContent = note ? '編輯便利貼' : '新增便利貼';
    form.hidden = false;
    paint();
    $('stickyText').focus();
  }
  function draftChanged() {
    draft.onChange(
      data.notes.map((n) => ({
        id: n.id,
        body: n.body,
        color: n.color,
        x: n.x,
        y: n.y,
        ...stickySize(n),
      })),
    );
  }
  async function save(input) {
    // 新貼文先改編輯器內的草稿，既有白板則只送單次操作。不要把目前畫面上的整份清單送回覆蓋。
    // generation 分辨這次開啟的白板，token 分辨登入者。兩者都可能在等待時改變。
    if (busy || readOnly()) return false;
    busy = true;
    controls();
    message(draft ? '正在保存草稿…' : '正在保存便利貼…');
    const run = generation,
      token = context().token;
    try {
      if (draft) {
        const note = data.notes.find((n) => n.id === input.noteId);
        if (input.kind === 'delete') data.notes = data.notes.filter((n) => n !== note);
        else {
          const raw =
            input.kind === 'add'
              ? { ...input, id: input.operationId }
              : { ...note, ...input, id: note.id };
          const [clean] = normalizeStickyDraft([raw], (code, message) => {
            throw Object.assign(Error(message), { code });
          });
          const value = {
            ...clean,
            authorName: context().identity?.name || '我',
            canManage: true,
            revision: (note?.revision || 0) + 1,
          };
          if (note) Object.assign(note, value);
          else {
            if (data.notes.length >= 500) throw Error('每個白板最多 500 張便利貼。');
            data.notes.push(value);
          }
        }
        data.revision++;
        draftChanged();
        paint();
        message('已保留至貼文草稿；發布貼文後保存至老師電腦。');
        return true;
      }
      const r = await api('saveStickyNote', token, { ...input, postId: selected });
      if (run !== generation || token !== context().token) return false;
      if (!r.saved) throw Error('尚未確認保存，請重試。');
      accept(r.whiteboard);
      onSaved?.(selected, r.whiteboard.postRevision);
      if (input.kind === 'add') {
        const saved = data.notes.find(n => n.id === input.operationId);
        if (saved && (saved.x !== input.x || saved.y !== input.y)) {
          viewport.scrollLeft = Math.max(0, saved.x * scale - 32);
          viewport.scrollTop = Math.max(0, saved.y * scale - 32);
        }
      }
      message(input.kind === 'sharing' ? statusText() :
        input.kind === 'delete' ? '已刪除一張便利貼，原貼文已保留。' : '便利貼已保存。');
      void refresh();
      return true;
    } catch (e) {
      if (run === generation) {
        message((e.message || '保存失敗') + ' 內容仍保留，請重試。');
        if (e.code === 'LOGIN_REQUIRED') handle(e);
        else if (!draft) void load();
      }
      return false;
    } finally {
      if (run === generation) {
        busy = false;
        controls();
        paint();
      }
    }
  }
  function cancelEdit() {
    form.hidden = true;
    editing = null;
    operation = null;
    paint();
  }
  async function commitEdit() {
    if (!editing) return true;
    if (readOnly()) return false;
    if (busy) return false;
    const body = $('stickyText').value,
      color = $('stickyColor').value;
    if (!editing.id && !body.trim()) {
      cancelEdit();
      return true;
    }
    if (editing.id && body === editing.body && color === editing.color) {
      cancelEdit();
      return true;
    }
    if (!body.trim() || body.length > 1000) {
      message('請填寫 1～1,000 字。');
      $('stickyText').focus();
      return false;
    }
    if (!guide(context(),body,!!editing.id)) return false;
    operation = operation || id();
    const input = {
      operationId: operation,
      kind: editing.id ? 'edit' : 'add',
      body,
      color,
      ...(editing.id
        ? { noteId: editing.id, baseRevision: editing.revision }
        : { x: editing.x, y: editing.y, ...stickySize(editing) }),
    };
    const run = generation;
    if (!(await save(input)) || run !== generation) return false;
    cancelEdit();
    return true;
  }
  function bindGesture(handle, card, note, edge = '') {
    // 指標移動期間只預覽位置，結束時才提交。畫面位移須換回白板座標，特別要測試非原始縮放比例。
    handle.onpointerdown = (e) => {
      if (
        busy ||
        editing ||
        e.button !== 0 ||
        (!edge &&
          handle === card &&
          e.target.closest('a,button,input,textarea,select,.sticky-resize'))
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      handle.focus();
      handle.setPointerCapture?.(e.pointerId);
      drag = {
        node: card,
        handle,
        note,
        pointer: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        rect: { x: note.x, y: note.y, ...stickySize(note) },
      };
      card.classList.add('sticky-dragging');
    };
    handle.onpointermove = (e) => {
      if (!drag || drag.handle !== handle || drag.pointer !== e.pointerId) return;
      const dx = (e.clientX - drag.startX) / scale,
        dy = (e.clientY - drag.startY) / scale;
      drag.rect = edge
        ? resizeSticky(note, edge, dx, dy)
        : stickyPosition({ ...note, x: note.x + dx, y: note.y + dy });
      place(card, drag.rect);
    };
    const end = async (e, cancel) => {
      if (!drag || drag.handle !== handle || drag.pointer !== e.pointerId) return;
      const d = drag;
      drag = null;
      try {
        handle.releasePointerCapture?.(e.pointerId);
      } catch {}
      const original = { x: note.x, y: note.y, ...stickySize(note) };
      if (!cancel && Object.keys(original).some((k) => original[k] !== d.rect[k]))
        await save({
          kind: edge ? 'resize' : 'move',
          noteId: note.id,
          baseRevision: note.revision,
          ...d.rect,
          operationId: id(),
        });
      paint();
    };
    handle.onpointerup = (e) => end(e, false);
    handle.onpointercancel = (e) => end(e, true);
    handle.onkeydown = async (e) => {
      const dirs = {
          ArrowLeft: [-20, 0],
          ArrowRight: [20, 0],
          ArrowUp: [0, -20],
          ArrowDown: [0, 20],
        },
        delta = dirs[e.key];
      if (!delta || busy || editing) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = edge
        ? resizeSticky(note, edge, ...delta)
        : stickyPosition({ ...note, x: note.x + delta[0], y: note.y + delta[1] });
      await save({
        kind: edge ? 'resize' : 'move',
        noteId: note.id,
        baseRevision: note.revision,
        ...rect,
        operationId: id(),
      });
      canvas
        .querySelector(
          '[data-note-id="' +
            note.id +
            '"] ' +
            (edge ? '[data-edge="' + edge + '"]' : '.sticky-drag'),
        )
        ?.focus();
    };
  }
  function paint() {
    // 重畫時要區分能不能新增，以及目前這一張能不能編輯。共貼不授予修改別人內容的權限。
    if (!data || drag) return;
    for (const child of [...canvas.children]) if (child !== form) child.remove();
    if (form.parentElement !== canvas) canvas.append(form);
    $('stickyTitle').textContent = draft?.title || current()?.title || data.title;
    $('stickyCount').textContent = data.notes.length + ' 張便利貼';
    controls();
    if (!data.notes.length && !editing)
      canvas.insertBefore(el('p', 'sticky-empty', readOnly() ? '目前還沒有便利貼。' : '點上方顏色，把第一個想法貼上來。'), form);
    for (const note of data.notes) {
      if (note.id === editing?.id) continue;
      const card = el('article', 'sticky-note');
      card.dataset.noteId = note.id;
      paintPaper(card, note.color);
      place(card, { x: note.x, y: note.y, ...stickySize(note) });
      const head = el('div', 'sticky-note-head'),
        author = el('span', '', note.authorName),
        body = el('div', 'sticky-note-body');
      appendStickyText(body, note.body);
      head.append(author);
      if (note.canManage && !readOnly()) {
        card.classList.add('sticky-movable');
        bindGesture(card, card, note);
        const move = el('button', 'sticky-drag', '⠿');
        move.type = 'button';
        move.title = '拖曳移動；方向鍵可移動便利貼';
        move.setAttribute('aria-label', '移動 ' + note.authorName + '的便利貼');
        move.disabled = busy;
        head.prepend(move);
        bindGesture(move, card, note);
        const actions = el('div', 'sticky-note-actions'),
          edit = el('button', '', '編輯'),
          remove = el('button', '', '刪除');
        edit.type = remove.type = 'button';
        edit.disabled = remove.disabled = busy;
        edit.onclick = async () => {
          if (await commitEdit()) selectEdit(note);
        };
        remove.onclick = () => confirmNote(note);
        actions.append(edit, remove);
        card.append(head, body, actions);
        for (const edge of ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw']) {
          const grip = el('span', 'sticky-resize sticky-resize-' + edge);
          grip.dataset.edge = edge;
          grip.tabIndex = busy ? -1 : 0;
          grip.setAttribute('role', 'button');
          grip.setAttribute(
            'aria-label',
            '調整便利貼大小 ' +
              {
                n: '上邊',
                e: '右邊',
                s: '下邊',
                w: '左邊',
                ne: '右上角',
                se: '右下角',
                sw: '左下角',
                nw: '左上角',
              }[edge],
          );
          bindGesture(grip, card, note, edge);
          card.append(grip);
        }
      } else card.append(head, body);
      canvas.insertBefore(card, form);
    }
    if (editing) {
      paintPaper(form, $('stickyColor').value);
      place(
        form,
        stickyPosition({
          ...editing,
          width: Math.max(320, editing.width),
          height: Math.max(340, editing.height),
        }),
      );
    }
  }
  function show(title) {
    beforeOpen?.();
    focus = document.activeElement;
    generation++;
    data = null;
    reading = false;
    busy = false;
    editing = null;
    operation = null;
    drag = null;
    form.hidden = true;
    hideConfirmation();
    $('stickyRetry').hidden = true;
    canvas.replaceChildren(form);
    canvas.append(form);
    $('stickyTitle').textContent = title;
    $('stickyCount').textContent = '';
    controls();
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('sticky-viewing');
    setScale($('stickyZoom').value);
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    $('stickyClose').focus();
  }
  async function open(post, onClose) {
    if (!context().board?.posts.some((p) => p.id === post.id && p.whiteboardEnabled)) return;
    draft = null;
    checkSession();
    selected = post.id;
    afterClose = onClose;
    show(post.title);
    message('正在載入便利貼…');
    await load();
  }
  function openDraft({ title, notes = [], collaboration = true, onSharing, onChange, onClose }) {
    draft = { title: title || '便利貼白板', onChange, onSharing };
    selected = 'draft';
    afterClose = onClose;
    show(draft.title);
    data = {
      postId: 'draft',
      title: draft.title,
      revision: 0,
      canWrite: true,
      canConfigure: context().board?.role === 'teacher',
      stickyCollaboration: collaboration,
      notes: notes.map((n) => ({
        ...n,
        ...stickySize(n),
        canManage: true,
        authorName: context().identity?.name || '我',
        revision: 1,
      })),
    };
    paint();
    message(statusText());
  }
  function sync() {
    // 看板輪詢可能帶回調組、關閉白板或撤權。已開啟的視窗也要反映變化。
    if (session !== sameSession() && !draft) {
      if (selected) void close(true);
      checkSession();
    }
    if (!selected) return;
    if (draft) {
      paint();
      return;
    }
    const p = current();
    if (!p?.whiteboardEnabled) {
      void close(true);
      return;
    }
    if (busy || drag) return;
    const board = context().board;
    const shouldWrite = board.settings?.whiteboard !== false && !board.studentView &&
      !blocked() && clientWindow(board, 'whiteboard', selected).open;
    const oldCaption = caption.textContent;
    controls();
    if (data && oldCaption !== caption.textContent && !editing) message(statusText());
    if (!data || data.revision < (p.whiteboardRevision || 0) ||
        (data.restriction || '') !== (p.stickyRestriction || '') ||
        data.canWrite !== shouldWrite || data.canConfigure !== (board.role === 'teacher' && !board.studentView)) {
      if (!shouldWrite && data) {
        paint();
        message(statusText());
      }
      void load();
    }
  }
  function thumbnail(notes = []) {
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg');
    svg.classList.add('sticky-thumbnail');
    svg.setAttribute('aria-hidden', 'true');
    const usable = notes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
    let x = 0,
      y = 0,
      w = 800,
      h = 500;
    if (usable.length) {
      x = Math.min(...usable.map((n) => n.x)) - 40;
      y = Math.min(...usable.map((n) => n.y)) - 40;
      w = Math.max(600, Math.max(...usable.map((n) => n.x + stickySize(n).width)) - x + 40);
      h = Math.max(360, Math.max(...usable.map((n) => n.y + stickySize(n).height)) - y + 40);
    }
    svg.setAttribute('viewBox', [x, y, w, h].join(' '));
    for (const n of usable) {
      const size = stickySize(n),
        rect = document.createElementNS(ns, 'rect');
      for (const [k, v] of Object.entries({
        x: n.x,
        y: n.y,
        width: size.width,
        height: size.height,
        rx: 4,
        fill: STICKY_PALETTE[n.color] || STICKY_PALETTE.yellow,
        stroke: '#566b5733',
      }))
        rect.setAttribute(k, String(v));
      svg.append(rect);
      const chars = Math.max(6, Math.floor((size.width - 24) / 14)),
        lines =
          (n.body || '').replace(/\s+/g, ' ').match(new RegExp('.{1,' + chars + '}', 'gu')) || [];
      lines.slice(0, Math.min(5, Math.floor((size.height - 24) / 24))).forEach((line, i) => {
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', n.x + 12);
        text.setAttribute('y', n.y + 28 + i * 24);
        text.setAttribute('font-size', '18');
        text.setAttribute('fill', vividPaper[n.color] ? vividInk : '#263932');
        text.textContent = line;
        svg.append(text);
      });
    }
    return svg;
  }
  function card(post) {
    if (!post.whiteboardEnabled) return null;
    const cached = previews.get(post.id),
      notes =
        cached && cached.revision >= (post.whiteboardRevision || 0)
          ? cached.notes
          : post.stickyPreview || [];
    const button = el('button', 'sticky-card-preview');
    button.type = 'button';
    button.append(
      thumbnail(notes),
      el('strong', '', '便利貼白板'),
      el('small', '', (post.stickyCount || 0) + ' 張便利貼 · ' +
        (post.stickyRestriction || context().board?.studentView ? '唯讀檢視'
          : !classroomOpen() || post.stickyCollaboration === false ? '限作者與教師' : '多人共貼')),
    );
    button.onclick = () => open(post);
    return button;
  }
  $('stickyClose').onclick = () => close();
  $('stickyZoom').onchange = () => setScale($('stickyZoom').value);
  $('stickyRetry').onclick = load;
  function editedNote() {
    if (!editing) return false;
    const body = $('stickyText').value;
    return editing.id
      ? body !== editing.body || $('stickyColor').value !== editing.color
      : !!body.trim();
  }
  $('stickyCancelEdit').onclick = () => {
    if (!busy && (!editedNote() || confirm('便利貼尚未儲存，確定捨棄修改？'))) cancelEdit();
  };
  $('stickyText').oninput = () => (operation = null);
  $('stickyColor').onchange = () => {
    operation = null;
    paintPaper(form, $('stickyColor').value);
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    void commitEdit();
  };
  $('stickyCancelDelete').onclick = () => {
    hideConfirmation();
  };
  $('stickyConfirmDelete').onclick = async () => {
    const box = $('stickyDeleteConfirm'),
      note = box.note;
    if (
      note &&
      (await save({
        kind: 'delete',
        noteId: note.id,
        baseRevision: note.revision,
        operationId: id(),
      }))
    )
      hideConfirmation();
  };
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!confirmBox.hidden && !busy) {
      hideConfirmation();
      return;
    }
    void close();
  });
  dialog.addEventListener('close', () => {
    if (selected) void close(true);
  });
  return {
    hasUnsaved: () => busy || held.size > 0 || editedNote(),
    open,
    openDraft,
    sync,
    thumbnail,
    card,
    deleteButton,
    reset() {
      previews.clear();
      void close(true);
      held.clear();
      session = undefined;
    },
  };
}
