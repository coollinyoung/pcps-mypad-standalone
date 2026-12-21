/**
 * 看板版面只排列本次可見的欄位和貼文。沿用同一張卡片的附件、留言和選單，
 * 不複製操作元件，也不把時間軸排序寫回原始欄位。
 */
import { pinnedFirst } from './post-highlights.js';
import { formatContentTime } from './content-time.js';

function created(post) {
  const time = Date.parse(post.createdAt);
  return Number.isFinite(time) ? time : Infinity;
}

export function sectionPosts(posts, sectionId, layout) {
  // 時間軸將未置頂的貼文依建立時間排列。這是畫面順序，切回欄位仍需保留原本的手動排序。
  const visible = posts.filter((post) => post.sectionId === sectionId);
  // 時間軸的置頂區沿用手動順序，解除後依原始日期歸位。
  if (layout === 'timeline') return [
    ...visible.filter((p) => p.pinned === true),
    ...visible.filter((p) => p.pinned !== true).sort((a, b) => created(a) - created(b)),
  ];
  return pinnedFirst(visible);
}

function node(tag, cls, label) {
  const element = document.createElement(tag);
  element.className = cls;
  if (label) element.textContent = label;
  return element;
}

const headings = ['作者與時間', '主題', '附件與連結', '內容', '互動與留言'];
function tableRow(row, header = false) {
  row.setAttribute('role', 'row');
  row.classList.add('board-table-row');
  const cells = headings.map((name) => {
    const cell = node('div', 'board-table-cell', header ? name : '');
    cell.setAttribute('role', header ? 'columnheader' : 'cell');
    return cell;
  });
  for (const item of [...row.children]) {
    let index = 2;
    if (item.matches('.card-meta,.post-time-badge')) index = 0;
    else if (item.matches('h3,.badge,.post-menu,.post-drag-handle,.post-highlights,.post-pin-toggle,.post-visibility-toggle,.post-hidden-label,.post-delete,.post-open,.post-highlight-status')) index = 1;
    else if (item.matches('p,.poll-results')) index = 3;
    else if (item.matches('.post-responses,.card-actions')) index = 4;
    cells[index].append(item);
  }
  if (!header) {
    for (const cell of cells) if (!cell.childElementCount) cell.append(node('span', 'cell-empty', '—'));
  }
  row.append(...cells);
}

export function layoutCard(layout, card, section, post) {
  // 先處理內容再分配表格儲存格，避免把解除隱藏按鈕一起霧化。
  if (post.hiddenByTeacher === true) {
    card.classList.add('post-concealed');
    card.querySelector('.badge, .post-highlights, h3')?.before(node('div', 'post-hidden-label', '已隱藏 · 學生看不到'));
    for (const child of card.children) {
      if (child.matches('.post-menu,.post-drag-handle,.post-pin-toggle,.post-visibility-toggle,.post-delete,.post-hidden-label,.post-highlight-status')) continue;
      child.classList.add('post-fog');
      child.inert = true;
    }
  }
  if (layout === 'wall') {
    card.querySelector('h3').before(node('span', 'wall-section-name', section.name));
  } else if (layout === 'table') {
    tableRow(card);
  } else if (layout === 'timeline') {
    const entry = node('div', 'timeline-entry');
    const stamp = node('time', 'timeline-date', formatContentTime(post.createdAt).split('（')[0]);
    if (Number.isFinite(created(post))) stamp.dateTime = post.createdAt;
    entry.append(card, stamp);
    return entry;
  }
  return card;
}

export function layoutSection(layout, column, cards, section) {
  if (layout === 'table' && cards.querySelector('.card')) {
    cards.setAttribute('role', 'table');
    cards.setAttribute('aria-label', section.name);
    const header = node('div', 'board-table-head');
    tableRow(header, true);
    cards.prepend(header);
  }
  if (layout !== 'columns') {
    const tools = node('div', 'section-tools');
    tools.append(...column.children);
    column.append(tools);
    const add = tools.querySelector('.add');
    if (add) tools.querySelector('.column-header').append(add);
  }
  column.append(cards);
}

// 電子牆把已顯示的貼文合併排列，上方仍可管理各欄、設定時段與新增貼文。
export function finishLayout(board, layout) {
  if (layout === 'wall' && board.querySelector('.column')) {
    const wall = node('div', 'wall-posts');
    for (const cards of board.querySelectorAll('.column > .cards')) {
      wall.append(...cards.querySelectorAll('.card'));
      cards.remove();
    }
    // 電子牆合併各欄後，所有置頂貼文一起排在最前面。
    wall.prepend(...wall.querySelectorAll('.card[data-pinned="true"]'));
    if (!wall.childElementCount) wall.append(node('div', 'empty', '讓第一個想法，從你開始。'));
    board.append(wall);
  }
  if (board.dataset.layout !== layout) board.scrollLeft = 0;
  board.dataset.layout = layout;
}
