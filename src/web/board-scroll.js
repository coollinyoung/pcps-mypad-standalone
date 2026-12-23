/**
 * 【繁體中文註解版】向右延伸的欄位與橫向捲軸
 * 同步看板寬度與下方捲動控制，讓增加欄位後仍能移到最右側。
 * 這裡處理的是捲動位置與畫面尺寸，不會改變伺服器的欄位排序。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// A native scrollbar stays at the bottom of the window, even with tall posts.
// Both scroll surfaces use the same pixel range, so dragging never drifts.
export function setupBoardScroll({ board, dock, track, spacer, previous, next }) {
  const maximum = () => Math.max(0, board.scrollWidth - board.clientWidth);
  let programmaticTrackPosition = null;
  function followBoard() {
    // 水平捲動的目標可能隨版面切換而替換，重新綁定時須避免舊容器再控制左右按鈕。
    if (Math.abs(track.scrollLeft - board.scrollLeft) > 0.5) {
      track.scrollLeft = board.scrollLeft;
      programmaticTrackPosition = track.scrollLeft;
    }
  }
  function updateButtons() {
    previous.disabled = board.scrollLeft <= 1;
    next.disabled = board.scrollLeft >= maximum() - 1;
  }
  function refresh() {
    dock.hidden = board.hidden || board.dataset.layout === 'map';
    document.body.classList.toggle('has-board-scroll', !dock.hidden);
    if (dock.hidden) return;
    spacer.style.width = track.clientWidth + maximum() + 'px';
    followBoard();
    track.tabIndex = maximum() > 1 ? 0 : -1;
    updateButtons();
  }
  board.addEventListener(
    'scroll',
    () => {
      followBoard();
      updateButtons();
    },
    { passive: true },
  );
  track.addEventListener(
    'scroll',
    () => {
      // Ignore our reflected scroll event; writing back would cancel smooth
      // category navigation or touch momentum on the original board.
      if (
        programmaticTrackPosition !== null &&
        Math.abs(track.scrollLeft - programmaticTrackPosition) < 0.5
      ) {
        programmaticTrackPosition = null;
        return;
      }
      programmaticTrackPosition = null;
      if (Math.abs(board.scrollLeft - track.scrollLeft) > 0.5) board.scrollLeft = track.scrollLeft;
      updateButtons();
    },
    { passive: true },
  );
  const step = (direction) => {
    if (board.dataset.layout === 'columns') {
      // 依各欄實際位置移動，包含縮放後的欄寬、欄距及窄螢幕留白。
      const style = getComputedStyle(board);
      const inset = parseFloat(style.paddingLeft);
      const start = board.getBoundingClientRect().left + inset;
      const available = Math.max(1, board.clientWidth - inset - parseFloat(style.paddingRight));
      let distance = Infinity;
      for (const column of board.children) {
        if (!column.matches('.column, .add-column-slot')) continue;
        const offset = (column.getBoundingClientRect().left - start) * direction;
        if (offset > 1) distance = Math.min(distance, offset);
      }
      // 欄位放得下就跳到下一個欄首，欄距與像素取整不應多佔一次翻頁。
      // 只有超寬欄位需要分段捲動，避免跳過畫面外的內容。
      const gap = parseFloat(style.columnGap) || 0;
      return distance <= available + gap + 1 ? distance : available;
    }
    // 時間軸的每一欄含多張貼文，左右鍵一次前進一張。
    const entry = board.querySelector('.timeline-entry');
    const item = entry || board.querySelector('.column');
    const width = item?.getBoundingClientRect().width || 320;
    const gap = entry ? 20 * width / (entry.offsetWidth || width) : 24;
    return Math.min(board.clientWidth, width + gap);
  };
  const move = (direction) => {
    board.scrollLeft += direction * step(direction);
  };
  previous.onclick = () => move(-1);
  next.onclick = () => move(1);
  track.addEventListener('keydown', (e) => {
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      move(e.key === 'PageUp' ? -1 : 1);
      return;
    }
    const targets = {
      ArrowLeft: board.scrollLeft - 80,
      ArrowRight: board.scrollLeft + 80,
      Home: 0,
      End: maximum(),
    };
    if (Object.hasOwn(targets, e.key)) {
      e.preventDefault();
      board.scrollLeft = targets[e.key];
    }
  });
  // 滾輪在欄標或貼文上都只捲該欄。右側保留整頁捲動區，觸控板橫捲與瀏覽器縮放交給原生行為。
  board.addEventListener('wheel', (e) => {
    if (!e.cancelable || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || board.hidden ||
        board.dataset.layout !== 'columns' ||
        e.target.closest('dialog, textarea, input, select, [contenteditable="true"], .column-menu-actions, .post-menu[open]')) return;
    const edge = e.clientX >= document.documentElement.clientWidth - 36;
    const cards = e.target.closest('.column')?.querySelector('.cards');
    if (!edge && (!cards || cards.scrollHeight <= cards.clientHeight + 1)) return;
    const page = edge ? window.innerHeight : cards.clientHeight;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? page : 1);
    e.preventDefault();
    if (edge) window.scrollBy(0, dy);
    else cards.scrollTop += dy;
  }, { passive: false });

  // 以兩、三指的中心移動看板，換指時重設基準。單指仍使用瀏覽器捲動與既有拖曳。
  const fingers = new Map();
  let panning = false, originX = 0, originScroll = 0;
  const center = () => [...fingers.values()].reduce((sum, x) => sum + x, 0) / fingers.size;
  const capture = { capture: true, passive: false };
  board.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || board.hidden || board.dataset.layout === 'map' || maximum() <= 1) return;
    fingers.set(e.pointerId, e.clientX);
    if (fingers.size < 2) return;
    panning = true;
    originX = center();
    originScroll = board.scrollLeft;
    e.preventDefault();
    e.stopPropagation();
    // 切換到雙指時，解除卡片或欄標原本的拖曳擷取，避免放開時送出移動。
    for (const id of fingers.keys()) {
      try { board.setPointerCapture(id); } catch { /* 此指已離開 */ }
    }
  }, capture);
  board.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e.clientX);
    if (!panning) return;
    e.stopPropagation();
    if (fingers.size < 2 || fingers.size > 3 || board.dataset.layout === 'map') return;
    board.scrollLeft = originScroll + (originX - center());
    followBoard();
    updateButtons();
  }, capture);
  const release = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (panning && e.type === 'pointerup') {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!fingers.size) panning = false;
    else { originX = center(); originScroll = board.scrollLeft; }
  };
  window.addEventListener('pointerup', release, capture);
  window.addEventListener('pointercancel', release, capture);
  window.addEventListener('blur', () => { fingers.clear(); panning = false; });
  // 阻止原生雙指縮放搶走 pointermove，單指操作不攔截。
  for (const type of ['touchstart', 'touchmove', 'touchend']) {
    board.addEventListener(type, (e) => {
      if (panning && e.cancelable) e.preventDefault();
    }, capture);
  }

  const resize = new ResizeObserver(refresh);
  resize.observe(board);
  resize.observe(track);
  return { refresh };
}
