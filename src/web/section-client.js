/**
 * 【繁體中文註解版】欄位顯示、更名、刪除與排序介面
 * 管理欄位選單、確認視窗與拖曳位置，使用欄位版號避免多人同時排序互相覆蓋。
 * 欄位管理僅老師可操作；學生能看見欄位但不能藉拖曳觸發管理請求。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupSections — 管理欄位選單、確認視窗與拖曳位置，使用欄位版號避免多人同時排序互相覆蓋。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupSections({ context, api, id, apply, refresh, render, tell, handle }) {
  const $ = (key) => document.getElementById(key),
    dialog = $('manageSectionDialog');
  let edit = null,
    busy = false,
    drag = null,
    ghost = null,
    frame = 0;
  const teacher = () => context().board?.role === 'teacher';
  const element = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls || '';
    if (text) e.textContent = text;
    return e;
  };
  const labels = {
    visibility: '欄位顯示設定',
    rename: '修改欄位名稱',
    delete: '刪除欄位',
    restore: '還原欄位',
    reorder: '儲存欄位順序',
  };
  const visibilityList = $('sectionVisibilityList');
  const allSections = () => context().board.sectionVisibility || context().board.sections;
  function updateVisibilityCount() {
    const boxes = [...visibilityList.querySelectorAll('input')];
    const visible = boxes.filter((box) => box.checked).length;
    $('visibleSectionCount').textContent = '顯示 ' + visible + ' / ' + boxes.length + ' 欄';
  }
  function changeVisibilityDraft() {
    if (busy || edit?.action !== 'visibility') return;
    edit.hiddenIds = [...visibilityList.querySelectorAll('input')]
      .filter((box) => !box.checked).map((box) => box.value);
    edit.operationId = id();
    $('manageSectionError').textContent = '';
    updateVisibilityCount();
  }
  visibilityList.onchange = changeVisibilityDraft;
  for (const [key, checked] of [['showAllSections', true], ['hideAllSections', false]]) {
    $(key).onclick = () => {
      if (busy || edit?.action !== 'visibility') return;
      for (const box of visibilityList.querySelectorAll('input')) box.checked = checked;
      changeVisibilityDraft();
    };
  }
  function visibilityInput(hideId) {
    return {
      action: 'visibility', baseRevision: context().board.sectionsRevision, operationId: id(),
      hiddenIds: allSections().filter((s) => s.hidden || s.id === hideId).map((s) => s.id),
    };
  }
  function openVisibility() {
    if (teacher()) open('visibility', null, visibilityInput());
  }
  function fillVisibilityList() {
    for (const section of allSections()) {
      const row = element('label', 'visibility-row');
      const box = element('input');
      box.type = 'checkbox';
      box.value = section.id;
      box.checked = !edit.hiddenIds.includes(section.id);
      row.append(box, element('span', '', section.name));
      visibilityList.append(row);
    }
    updateVisibilityCount();
  }
  function open(action, section, input) {
    if (!teacher() || busy || drag) return;
    edit = input || {
      action,
      sectionId: section.id,
      operationId: id(),
      baseRevision: context().board.sectionsRevision,
    };
    $('manageSectionTitle').textContent = labels[action];
    $('sectionVisibilityPanel').hidden = action !== 'visibility';
    visibilityList.replaceChildren();
    if (action === 'visibility') fillVisibilityList();
    $('manageSectionNameField').hidden = !['rename', 'restore'].includes(action);
    $('manageSectionName').required = ['rename', 'restore'].includes(action);
    $('manageSectionName').value = section?.name || '';
    $('manageSectionTargetField').hidden = action !== 'delete';
    $('manageSectionTarget').replaceChildren();
    if (action === 'delete')
      for (const s of context().board.sections)
        if (s.id !== section.id) {
          const o = element('option', '', s.name);
          o.value = s.id;
          $('manageSectionTarget').append(o);
        }
    $('manageSectionInfo').textContent =
      action === 'delete'
        ? '刪除「' +
          section.name +
          '」後，所有貼文（含待審、未核准與回收區作品）會移到下方指定欄位。附件、投票與貼文狀態完整保留。欄位可從「已刪欄位」還原。'
        : action === 'restore'
          ? '還原空欄位至原本位置附近。先前移出的貼文會留在目的欄位，不會自動移回。'
          : action === 'reorder'
            ? '欄位順序尚未確認保存，請重試。'
            : '修改名稱不會改變欄內作品。';
    $('manageSectionError').textContent = '';
    $('reloadSections').hidden = true;
    $('saveSectionChange').textContent =
      action === 'delete' ? '移動貼文並刪除欄位' : action === 'restore' ? '還原欄位' : '儲存';
    if (action === 'visibility') {
      $('manageSectionInfo').textContent =
        '勾選要顯示的欄位。取消勾選後，老師與學生的看板都會隱藏該欄，貼文和附件會保留。';
      $('saveSectionChange').textContent = '套用設定';
    }
    dialog.showModal();
    if (action === 'visibility') {
      visibilityList.querySelector('input')?.focus();
      return;
    }
    (['rename', 'restore'].includes(action)
      ? $('manageSectionName')
      : $('cancelSectionChange')
    ).focus();
  }
  function archive() {
    if (!teacher() || busy) return;
    const list = $('sectionArchiveList');
    list.replaceChildren();
    for (const s of context().board.deletedSections || []) {
      const row = element('div', 'trash-row'),
        name = element('strong', '', s.name),
        button = element('button', 'secondary small', '還原欄位');
      button.type = 'button';
      button.onclick = () => {
        $('sectionArchiveDialog').close();
        open('restore', s);
      };
      row.append(name, button);
      list.append(row);
    }
    if (!list.children.length) list.append(element('p', 'hint', '目前沒有已刪欄位。'));
    $('sectionArchiveDialog').showModal();
  }
  function sync() {
    const button = $('sectionVisibilityButton');
    const hidden = teacher() ? allSections().filter((s) => s.hidden).length : 0;
    button.hidden = !teacher();
    button.disabled = busy;
    $('sectionVisibilityButtonLabel').textContent = '欄位顯示設定' + (hidden ? '（隱藏 ' + hidden + ' 欄）' : '');
    if (!teacher() && edit?.action === 'visibility') {
      dialog.close();
      edit = null;
      visibilityList.replaceChildren();
    }
    $('sectionArchiveButton').hidden = !teacher();
    $('sectionArchiveButton').textContent =
      '已刪欄位' +
      (context().board?.deletedSections?.length
        ? '（' + context().board.deletedSections.length + '）'
        : '');
    $('sectionArchiveButton').disabled = busy;
  }
  function controlsDisabled(value) {
    dialog.querySelectorAll('input,select,button').forEach((e) => (e.disabled = value));
    document
      .querySelectorAll('.column-menu button,.column-drag-handle')
      .forEach((e) => (e.disabled = value || e.dataset.unavailable === 'true'));
    sync();
  }
  async function commit(input) {
    // 調整欄位順序、名稱與可見性都可能使用同一份清單。發生衝突時不能用整份舊清單覆蓋新資料。
    if (busy || !teacher()) return;
    const focusedSection =
      input.action === 'reorder'
        ? document.activeElement.closest('.column')?.dataset.sectionId
        : null;
    busy = true;
    const token = context().token;
    controlsDisabled(true);
    tell(input.action === 'reorder' ? '正在儲存欄位順序…' : '正在儲存欄位變更…');
    try {
      const result = await api('manageSection', token, input);
      if (token !== context().token) return;
      if (!result.saved) throw { message: '尚未確認保存，請重試。' };
      busy = false;
      dialog.close();
      edit = null;
      apply(result.board);
      if (focusedSection)
        [...document.querySelectorAll('.column')]
          .find((c) => c.dataset.sectionId === focusedSection)
          ?.querySelector('.column-drag-handle, .column-menu summary')
          ?.focus({ preventScroll: true });
      if (input.action === 'visibility') {
        const hidden = result.board.sectionVisibility.filter((s) => s.hidden).length;
        tell(hidden ? '已隱藏 ' + hidden + ' 欄，可從「看板工具」→「欄位顯示設定」重新顯示。' : '已顯示全部欄位。');
        return;
      }
      tell(
        input.action === 'delete'
          ? '欄位已刪除，作品已移至指定欄位。'
          : input.action === 'restore'
            ? '欄位已還原；先前移出的作品留在原目的欄位。'
            : input.action === 'reorder'
              ? '欄位順序已儲存。'
              : '欄位名稱已更新。',
      );
    } catch (error) {
      if (token !== context().token) return;
      busy = false;
      if (error.code === 'LOGIN_REQUIRED') {
        handle(error);
        return;
      }
      if (!dialog.open) open(input.action, null, input);
      $('manageSectionError').textContent = error.message || '保存尚未確認，請重試同一個操作。';
      $('reloadSections').hidden = !['SECTION_CONFLICT', 'SECTION_NOT_FOUND'].includes(error.code);
      tell('欄位變更尚未完成，請查看提示。', true);
    } finally {
      busy = false;
      controlsDisabled(false);
      render();
    }
  }
  function move(section, direction) {
    const b = context().board,
      order = b.sections.map((s) => s.id),
      at = order.indexOf(section.id),
      to = at + direction;
    if (busy || to < 0 || to >= order.length) return;
    [order[at], order[to]] = [order[to], order[at]];
    commit({ action: 'reorder', order, baseRevision: b.sectionsRevision, operationId: id() });
  }
  function decorate(head, col, section, index, layout = 'columns') {
    if (!teacher()) return;
    col.dataset.sectionId = section.id;
    const grip = element('button', 'column-drag-handle', '⠿');
    grip.type = 'button';
    grip.setAttribute('aria-label', '拖曳調整「' + section.name + '」順序');
    grip.title = '拖曳調整順序，或使用左右方向鍵';
    grip.disabled = busy;
    grip.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        move(section, e.key === 'ArrowLeft' ? -1 : 1);
      }
    };
    const menu = element('details', 'column-menu'),
      summary = element('summary', '', '⋯');
    summary.setAttribute('aria-label', '欄位選單：' + section.name);
    menu.append(summary);
    const actions = element('div', 'column-menu-actions');
    for (const [text, action, disabled] of [
      ['修改名稱', () => open('rename', section), false],
      ['隱藏欄位', () => commit(visibilityInput(section.id)), false],
      ['向左移動', () => move(section, -1), index === 0],
      ['向右移動', () => move(section, 1), index === context().board.sections.length - 1],
      ['刪除欄位', () => open('delete', section), context().board.sections.length === 1],
    ]) {
      const button = element('button', text === '刪除欄位' ? 'danger-text' : '', text);
      button.type = 'button';
      button.dataset.unavailable = String(disabled);
      button.disabled = disabled || busy;
      button.onclick = () => {
        menu.open = false;
        action();
      };
      actions.append(button);
    }
    menu.append(actions);
    // 拖曳的落點依水平欄位計算。其他版面使用選單調整原欄位順序。
    const draggable = layout === 'columns';
    if (draggable) head.prepend(grip);
    head.append(menu);
    head.classList.add('column-header-editable');
    if (draggable) head.addEventListener('pointerdown', (e) => startDrag(e, head, col, section));
  }
  function clearDrag() {
    cancelAnimationFrame(frame);
    frame = 0;
    ghost?.remove();
    ghost = null;
    document
      .querySelectorAll('.column')
      .forEach((c) => c.classList.remove('column-dragging', 'drop-before', 'drop-after'));
    const old = drag;
    drag = null;
    if (old?.head.hasPointerCapture(old.pointerId)) old.head.releasePointerCapture(old.pointerId);
  }
  function targetOrder() {
    // 拖曳只能看見螢幕上的欄位，原始資料中仍可能有隱藏欄位。重排時要保留它們的識別與相對關係。
    const board = $('board'),
      others = [...board.querySelectorAll('.column')].filter(
        (c) => c.dataset.sectionId !== drag.id,
      );
    let at = others.findIndex(
      (c) => drag.x < c.getBoundingClientRect().left + c.getBoundingClientRect().width / 2,
    );
    if (at < 0) at = others.length;
    document
      .querySelectorAll('.drop-before,.drop-after')
      .forEach((c) => c.classList.remove('drop-before', 'drop-after'));
    if (others[at]) others[at].classList.add('drop-before');
    else others.at(-1)?.classList.add('drop-after');
    const order = others.map((c) => c.dataset.sectionId);
    order.splice(at, 0, drag.id);
    return order;
  }
  function tick() {
    if (!drag?.active) return;
    const board = $('board'),
      rect = board.getBoundingClientRect();
    if (drag.x < rect.left + 60) board.scrollLeft -= 18;
    else if (drag.x > rect.right - 60) board.scrollLeft += 18;
    drag.order = targetOrder();
    frame = requestAnimationFrame(tick);
  }
  function startDrag(e, head, col, section) {
    if (!teacher() || busy || drag || e.button !== 0 || e.target.closest('.column-menu')) return;
    if (e.pointerType !== 'mouse' && !e.target.closest('.column-drag-handle')) return;
    if (e.target.closest('button') && !e.target.closest('.column-drag-handle')) return;
    e.preventDefault();
    head.querySelector('.column-drag-handle')?.focus({ preventScroll: true });
    const b = context().board;
    drag = {
      id: section.id,
      head,
      col,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      baseRevision: b.sectionsRevision,
      original: b.sections.map((s) => s.id),
    };
    head.setPointerCapture(e.pointerId);
    head.onpointermove = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 6) {
        drag.active = true;
        col.classList.add('column-dragging');
        ghost = element('div', 'column-drag-ghost', section.name);
        document.body.append(ghost);
        tick();
      }
      if (ghost) {
        ghost.style.left = drag.x + 14 + 'px';
        ghost.style.top = drag.y + 14 + 'px';
      }
    };
    head.onpointerup = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const input = drag.active
          ? {
              action: 'reorder',
              order: targetOrder(),
              baseRevision: drag.baseRevision,
              operationId: id(),
            }
          : null,
        original = drag.original;
      clearDrag();
      if (input && input.order.some((v, i) => v !== original[i])) commit(input);
      else render();
    };
    head.onpointercancel = () => {
      clearDrag();
      render();
    };
    head.onlostpointercapture = () => {
      if (drag) {
        clearDrag();
        render();
      }
    };
  }
  $('manageSectionForm').onsubmit = (e) => {
    e.preventDefault();
    if (!edit || busy) return;
    const input = { ...edit };
    if (['rename', 'restore'].includes(input.action)) input.name = $('manageSectionName').value;
    if (input.action === 'delete') input.targetId = $('manageSectionTarget').value;
    commit(input);
  };
  for (const field of ['manageSectionName', 'manageSectionTarget'])
    $(field).oninput = () => {
      if (edit) edit.operationId = id();
      $('manageSectionError').textContent = '';
    };
  $('cancelSectionChange').onclick = () => {
    if (!busy) {
      dialog.close();
      edit = null;
    }
  };
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
    else edit = null;
  };
  $('reloadSections').onclick = async () => {
    dialog.close();
    edit = null;
    await refresh();
    tell('已載入最新欄位，請重新選擇要進行的操作。');
  };
  $('sectionVisibilityButton').onclick = openVisibility;
  $('sectionArchiveButton').onclick = archive;
  $('closeSectionArchive').onclick = () => $('sectionArchiveDialog').close();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      clearDrag();
      render();
    }
  });
  return {
    decorate,
    sync,
    renderEmpty() {
      const note = element('div', 'sections-empty');
      note.append(element('p', '', teacher() ? '所有欄位都已隱藏。' : '老師尚未開放欄位。'));
      if (teacher()) {
        const button = element('button', 'secondary', '欄位顯示設定');
        button.type = 'button';
        button.onclick = openVisibility;
        note.append(button);
      }
      $('board').append(note);
    },
    isDragging: () => !!drag,
    reset() {
      clearDrag();
      dialog.close();
      $('sectionArchiveDialog').close();
      edit = null;
      $('sectionArchiveButton').hidden = true;
      $('sectionVisibilityButton').hidden = true;
      visibilityList.replaceChildren();
    },
  };
}
