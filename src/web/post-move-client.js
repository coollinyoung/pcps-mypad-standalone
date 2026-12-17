/**
 * 【繁體中文註解版】貼文拖曳排序與跨欄移動
 * 將指標位置轉成目標欄位與插入錨點，再提交貼文版號與全板排序版號。
 * 拖曳期間避免輪詢重建 DOM 破壞操作；學生只取得自己貼文的移動控制。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { pinnedFirst } from './post-highlights.js';
import { mayPostToSection, groupAllowsPosting } from './group-access.js';
/**
 * setupPostMovement — 將指標位置轉成目標欄位與插入錨點，再提交貼文版號與全板排序版號。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupPostMovement({ context, api, id, apply, refresh, render, tell, handle }) {
  const $ = (name) => document.getElementById(name),
    dialog = $('movePostDialog');
  let busy = false,
    edit = null,
    retryInput = null,
    drag = null,
    ghost = null,
    frame = 0;
  const element = (tag, cls, text) => {
    const e = document.createElement(tag);
    e.className = cls || '';
    if (text) e.textContent = text;
    return e;
  };
  const canMove = (p) =>
    context().board?.role === 'teacher' ||
    (p.isMine && !context().board?.locked && mayPostToSection(context().board, p.sectionId));
  const visiblePosts = (sectionId, pin) =>
    pinnedFirst(
      context().board.posts.filter(
        (p) => p.sectionId === sectionId && (p.pinned === true) === (pin === true),
      ),
    );
  // 畫面可能隱藏部分欄位或貼文。目的位置要以識別碼表示，不能直接當成原始陣列索引。
  const plan = (p, targetSectionId, beforePostId = null) => ({
    operationId: id(),
    postId: p.id,
    targetSectionId,
    beforePostId,
    baseRevision: p.revision,
    baseOrderRevision: context().board.postOrderRevision,
  });
  function fillPositions(selected = '') {
    const select = $('movePostPosition');
    select.replaceChildren();
    const end = element('option', '', edit.post.pinned ? '放在置頂區最後' : '放在一般貼文區最後');
    end.value = '';
    select.append(end);
    for (const p of visiblePosts($('movePostTarget').value, edit.post.pinned))
      if (p.id !== edit.post.id) {
        const option = element('option', '', '放在「' + p.title.slice(0, 55) + '」之前');
        option.value = p.id;
        select.append(option);
      }
    select.value = selected;
    if (select.selectedIndex < 0) select.value = '';
  }
  function open(p, input = null) {
    if (busy || drag || !canMove(p)) return;
    edit = { post: p, input: input || plan(p, p.sectionId) };
    retryInput = input;
    $('movePostTitle').textContent = '移動「' + p.title + '」';
    $('movePostTarget').replaceChildren();
    for (const s of context().board.sections.filter((s) => groupAllowsPosting(context().board, s))) {
      const option = element('option', '', s.name);
      option.value = s.id;
      $('movePostTarget').append(option);
    }
    $('movePostTarget').value = input?.targetSectionId || p.sectionId;
    fillPositions(input?.beforePostId || '');
    $('movePostError').textContent = '';
    $('reloadPostOrder').hidden = true;
    dialog.showModal();
    $('movePostTarget').focus();
  }
  function controls() {
    dialog.querySelectorAll('select,button').forEach((e) => (e.disabled = busy));
    document
      .querySelectorAll('.post-move-control')
      .forEach((e) => (e.disabled = busy || e.dataset.unavailable === 'true'));
  }
  async function commit(p, input) {
    if (busy || !canMove(p)) return;
    if (!mayPostToSection(context().board, input.targetSectionId)) {
      tell('此欄位僅限指定組別投稿。', true);
      return;
    }
    const token = context().token,
      identity = context().identity?.sub;
    busy = true;
    controls();
    tell('正在儲存貼文位置…');
    try {
      const result = await api('movePost', token, input);
      if (token !== context().token || identity !== context().identity?.sub) return;
      if (!result.saved) throw { message: '尚未確認保存，請重試。' };
      busy = false;
      dialog.close();
      edit = null;
      retryInput = null;
      apply(result.board);
      const card = [...document.querySelectorAll('.card[data-post-id]')].find(
        (c) => c.dataset.postId === p.id,
      );
      card?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      card?.querySelector('.post-drag-handle, .post-menu summary')?.focus({ preventScroll: true });
      card?.classList.add('post-move-saved');
      setTimeout(() => card?.classList.remove('post-move-saved'), 1500);
      tell('貼文位置已儲存；內容、審核狀態與投票不變。');
    } catch (error) {
      if (token !== context().token || identity !== context().identity?.sub) return;
      busy = false;
      if (error.code === 'LOGIN_REQUIRED') {
        handle(error);
        return;
      }
      if (!dialog.open) open(p, input);
      retryInput = input;
      $('movePostError').textContent = error.message || '位置保存尚未確認，請重試同一個操作。';
      $('reloadPostOrder').hidden = ![
        'POST_ORDER_CONFLICT',
        'POST_CONFLICT',
        'POST_DELETED',
        'SECTION_NOT_FOUND',
        'GROUP_POST_FORBIDDEN',
        'NOT_FOUND',
        'BOARD_LOCKED',
      ].includes(error.code);
      tell('貼文移動尚未完成，請查看提示。', true);
    } finally {
      busy = false;
      controls();
      render();
    }
  }
  function step(p, direction) {
    if (busy) return;
    const posts = visiblePosts(p.sectionId, p.pinned),
      at = posts.findIndex((x) => x.id === p.id);
    if ((direction < 0 && at === 0) || (direction > 0 && at === posts.length - 1)) return;
    commit(p, plan(p, p.sectionId, direction < 0 ? posts[at - 1].id : posts[at + 2]?.id || null));
  }
  function adjacent(p, direction) {
    const sections = context().board.sections,
      at = sections.findIndex((s) => s.id === p.sectionId),
      target = sections[at + direction];
    if (target) commit(p, plan(p, target.id));
  }
  function decorate(card, p, layout = 'columns') {
    card.dataset.postId = p.id;
    card.dataset.pinned = String(p.pinned === true);
    if (!canMove(p)) return;
    let grip;
    if (layout === 'columns') {
      grip = element('button', 'post-drag-handle post-move-control', '⠿');
      grip.type = 'button';
      grip.disabled = busy;
      grip.setAttribute('aria-label', '移動貼文：' + p.title);
      grip.title = '拖曳排序或移至其他欄；方向鍵移動，Enter 開啟選單';
      grip.onkeydown = (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') step(p, e.key === 'ArrowUp' ? -1 : 1);
          else adjacent(p, e.key === 'ArrowLeft' ? -1 : 1);
        }
      };
      grip.onclick = (e) => {
        if (e.detail === 0) open(p);
      };
      card.prepend(grip);
      card.classList.add('post-movable');
      card.addEventListener('pointerdown', (e) => start(e, card, p));
    }
    let menu = card.querySelector('.post-menu'),
      actions = card.querySelector('.post-menu-actions');
    if (!menu) {
      menu = element('details', 'post-menu');
      const summary = element('summary', '', '⋯');
      summary.setAttribute('aria-label', '貼文選單：' + p.title);
      actions = element('div', 'post-menu-actions');
      menu.append(summary, actions);
      if (grip) grip.after(menu);
      else card.prepend(menu);
    }
    const posts = visiblePosts(p.sectionId, p.pinned),
      at = posts.findIndex((x) => x.id === p.id);
    const moves = layout === 'timeline' && !p.pinned ? [] : [
      ['向上移動', () => step(p, -1), at === 0],
      ['向下移動', () => step(p, 1), at === posts.length - 1],
    ];
    moves.push(['移動貼文…', () => open(p), false]);
    for (const [text, fn, unavailable] of moves) {
      const button = element('button', 'post-move-control', text);
      button.type = 'button';
      button.dataset.unavailable = String(unavailable);
      button.disabled = busy || unavailable;
      button.onclick = () => {
        menu.open = false;
        fn();
      };
      actions.append(button);
    }
  }
  function clearMarks() {
    document
      .querySelectorAll('.post-drop-target,.post-drop-before,.post-drop-after')
      .forEach((e) =>
        e.classList.remove('post-drop-target', 'post-drop-before', 'post-drop-after'),
      );
  }
  function clearDrag() {
    cancelAnimationFrame(frame);
    frame = 0;
    ghost?.remove();
    ghost = null;
    clearMarks();
    const old = drag;
    drag = null;
    old?.card.classList.remove('post-dragging');
    if (old?.card.hasPointerCapture(old.pointerId)) old.card.releasePointerCapture(old.pointerId);
  }
  function target() {
    clearMarks();
    const board = $('board'),
      rect = board.getBoundingClientRect(),
      dock = $('boardScrollDock').getBoundingClientRect();
    if (
      drag.x < rect.left ||
      drag.x > rect.right ||
      drag.y < rect.top ||
      drag.y > Math.min(rect.bottom, dock.top)
    )
      return null;
    const column = [...board.querySelectorAll('.column')].find((c) => {
      const r = c.getBoundingClientRect();
      return drag.x >= r.left && drag.x <= r.right;
    });
    if (!column || !mayPostToSection(context().board, column.dataset.sectionId)) return null;
    const cards = column.querySelector('.cards'),
      posts = [...cards.querySelectorAll('.card')].filter(
        (c) =>
          c.dataset.postId !== drag.post.id &&
          c.dataset.pinned === String(drag.post.pinned === true),
      );
    const anchor = posts.find((c) => {
      const r = c.getBoundingClientRect();
      return drag.y < r.top + r.height / 2;
    });
    cards.classList.add('post-drop-target');
    if (anchor) anchor.classList.add('post-drop-before');
    else posts.at(-1)?.classList.add('post-drop-after');
    const section = context().board.sections.find((s) => s.id === cards.dataset.section);
    if (ghost)
      ghost.textContent =
        drag.post.title.slice(0, 45) +
        ' → ' +
        (section?.name || '') +
        (anchor ? '（插入此處）' : '（放在最後）');
    return {
      targetSectionId: cards.dataset.section,
      beforePostId: anchor?.dataset.postId || null,
      cards,
    };
  }
  function tick() {
    if (!drag?.active) return;
    const board = $('board'),
      r = board.getBoundingClientRect();
    if (drag.x < r.left + 60) board.scrollLeft -= 18;
    else if (drag.x > r.right - 60) board.scrollLeft += 18;
    const place = target();
    if (place) {
      const c = place.cards.getBoundingClientRect(),
        bottom = Math.min(c.bottom, $('boardScrollDock').getBoundingClientRect().top);
      if (drag.y < c.top + 45) place.cards.scrollTop -= 14;
      else if (drag.y > bottom - 45) place.cards.scrollTop += 14;
    }
    frame = requestAnimationFrame(tick);
  }
  function start(e, card, p) {
    // 拖曳時記住原始卡片與指標，放開後才提交。取消手勢時要清除標記，避免下一次點擊被當成移動。
    if (
      card.closest('#postViewer') ||
      busy ||
      drag ||
      !canMove(p) ||
      e.button !== 0 ||
      e.target.closest('.post-menu')
    )
      return;
    const handleTarget = e.target.closest('.post-drag-handle');
    if (!handleTarget && !e.target.closest('h3')) return;
    if (e.pointerType !== 'mouse' && !handleTarget) return;
    e.preventDefault();
    card.querySelector('.post-drag-handle').focus({ preventScroll: true });
    drag = {
      card,
      post: p,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      openOnTap: !!handleTarget,
      input: plan(p, p.sectionId),
    };
    card.setPointerCapture(e.pointerId);
    card.onpointermove = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 6) {
        drag.active = true;
        card.classList.add('post-dragging');
        ghost = element('div', 'post-drag-ghost', p.title.slice(0, 45));
        document.body.append(ghost);
        tick();
      }
      if (ghost) {
        ghost.style.left = drag.x + 14 + 'px';
        ghost.style.top = drag.y + 14 + 'px';
      }
    };
    card.onpointerup = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const active = drag.active,
        openOnTap = drag.openOnTap,
        place = active ? target() : null,
        input = drag.input;
      clearDrag();
      if (active) {
        const suppress = (e) => {
          e.preventDefault();
          e.stopPropagation();
        };
        card.addEventListener('click', suppress, { once: true, capture: true });
        setTimeout(() => card.removeEventListener('click', suppress, true), 350);
      }
      if (place)
        commit(p, {
          ...input,
          targetSectionId: place.targetSectionId,
          beforePostId: place.beforePostId,
        });
      else {
        render();
        if (!active && openOnTap) open(p);
      }
    };
    card.onpointercancel = () => {
      clearDrag();
      render();
    };
    card.onlostpointercapture = () => {
      if (drag) {
        clearDrag();
        render();
      }
    };
  }
  $('movePostForm').onsubmit = (e) => {
    e.preventDefault();
    if (!edit || busy) return;
    commit(
      edit.post,
      retryInput || {
        ...edit.input,
        targetSectionId: $('movePostTarget').value,
        beforePostId: $('movePostPosition').value || null,
      },
    );
  };
  $('movePostTarget').onchange = () => {
    retryInput = null;
    if (edit) edit.input.operationId = id();
    fillPositions();
  };
  $('movePostPosition').onchange = () => {
    retryInput = null;
    if (edit) edit.input.operationId = id();
  };
  $('cancelPostMove').onclick = () => {
    if (!busy) {
      dialog.close();
      edit = null;
      retryInput = null;
    }
  };
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
    else {
      edit = null;
      retryInput = null;
    }
  };
  $('reloadPostOrder').onclick = async () => {
    dialog.close();
    edit = null;
    retryInput = null;
    await refresh();
    tell('已載入最新貼文位置，請重新移動。');
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      clearDrag();
      render();
    }
  });
  window.addEventListener('pagehide', clearDrag);
  return {
    decorate,
    isDragging: () => !!drag,
    reset() {
      clearDrag();
      dialog.close();
      edit = null;
      retryInput = null;
    },
  };
}
