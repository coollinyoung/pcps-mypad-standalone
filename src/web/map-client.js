import { vividPaper } from './vivid-colors.js';
import { pinColors, validMapPin } from './map-pin.js';
import { createMap, button, make, coords, pinIcon } from './map-surface.js';

const markerTitle = (post) => post.hiddenByTeacher ? '已隱藏貼文' : post.title;

// 編輯地點時先保留工作副本，按取消或 Esc 不覆寫原貼文或草稿。
export function setupPinEditor(changed) {
  const slot = document.getElementById('mapPinField');
  let value = null,
    preferred = 'coral',
    picker;
  const opener = button('map-pin-open', '', choose);
  const remove = button('map-remove', '移除地點', () => {
    fill(null);
    changed();
  });
  slot.append(opener, remove);
  function fill(pin) {
    value = pin && validMapPin(pin) ? { ...pin } : null;
    if (value) preferred = value.color;
    opener.replaceChildren(
      pinIcon(preferred),
      make('span', '', value ? value.label || coords(value) : '在地圖上選擇地點'),
    );
    opener.title = value ? '重新選擇地點或圖釘顏色' : '選擇地點與圖釘顏色';
    remove.hidden = !value;
  }
  fill(null);
  function choose() {
    if (picker?.open) return;
    let draft = value ? { ...value } : null,
      color = preferred;
    const dialog = make('dialog', 'map-picker');
    picker = dialog;
    dialog.setAttribute('aria-label', '選擇貼文地點');
    const top = make('div', 'map-picker-head');
    top.append(
      make('strong', '', '選擇貼文地點'),
      button('map-cancel', '取消', () => dialog.close()),
    );
    const map = createMap({
      editing: true,
      onPoint: (place) => {
        draft = { ...place, color };
        label.value = place.label;
        update();
      },
    });
    const bottom = make('div', 'map-picker-foot'),
      colors = make('div', 'map-colors');
    colors.setAttribute('role', 'group');
    colors.setAttribute('aria-label', '圖釘顏色');
    const label = make('input', 'map-label');
    label.placeholder = '地點名稱（選填）';
    label.maxLength = 60;
    label.setAttribute('aria-label', '地點名稱');
    label.value = draft?.label || '';
    const status = make('small', 'map-coordinates');
    status.setAttribute('role', 'status');
    const ok = button('map-apply', '使用這個地點', () => {
      if (!draft) return;
      fill({ ...draft, label: label.value.trim(), color });
      changed();
      dialog.close();
    });
    function update() {
      ok.disabled = label.disabled = !draft;
      status.textContent = draft ? coords(draft) : '點地圖、拖曳圖釘或搜尋地名，再選圖釘顏色。';
      map.setColor(color);
      for (const b of colors.children) b.setAttribute('aria-pressed', String(b.dataset.color === color));
      if (draft) map.preview({ ...draft, color });
    }
    for (const [key, [name]] of Object.entries(pinColors)) {
      const b = button('map-swatch', '', () => {
        color = key;
        update();
      });
      b.append(pinIcon(key));
      b.dataset.color = key;
      b.title = name;
      b.setAttribute('aria-label', name + '圖釘');
      colors.append(b);
    }
    bottom.append(status, label, colors, ok);
    dialog.append(top, map.root, bottom);
    document.body.append(dialog);
    dialog.onclose = () => {
      map.destroy();
      dialog.remove();
    };
    dialog.showModal();
    if (draft) map.focus(draft, 10);
    update();
  }
  return {
    fill,
    read: () => value,
    close: () => picker?.close(),
    startAt(point) {
      fill({ color: preferred, ...point });
      changed();
    },
  };
}

// 清單、圖釘與資訊卡共用這次看板實際傳回的貼文。未定位的貼文只排在畫面下緣。
const unplacedInk = {
  ink: '#222327', white: '#ffffff', rose: '#ef4e7e', amber: '#f59000',
  mint: '#149e76', blue: '#228fdb', violet: '#9657dc',
  ...vividPaper,
};

function summaryRow(post, observeImage, select) {
  const row = button('map-post-row', '', () => select(post.id, true));
  const name = make('span', 'map-post-name');
  const pin = post.hiddenByTeacher ? null : post.mapPin;
  if (pin) name.append(make('small', '', pin.label || coords(pin)));
  if (post.pinned) name.append(make('small', 'map-post-pinned', '📌 置頂'));
  name.append(make('strong', '', markerTitle(post)));
  if (post.status !== 'published')
    name.append(make('small', 'map-review', post.status === 'pending' ? '等待老師審核' : '老師未核准'));
  row.title = (pin ? (pin.label || coords(pin)) + ' · ' : '') + markerTitle(post);
  row.setAttribute('aria-haspopup', 'dialog');
  row.setAttribute('aria-expanded', 'false');
  row.append(name);
  const files = post.hiddenByTeacher ? [] : post.attachments || [];
  const photo = files.find(a => /^image\/(png|jpeg|webp|gif)$/.test(a.mime) && a.size <= 5 * 1024 * 1024);
  if (photo) {
    const thumb = make('span', 'map-thumb');
    thumb.attachmentData = { post, a: photo };
    observeImage(thumb);
    row.append(thumb);
  } else if (files.length || post.links?.length) {
    const ext = files[0]?.name?.split('.').pop() || '';
    row.append(make('span', 'map-file', files.length ?
      (/^[a-z0-9]{1,5}$/i.test(ext) ? ext.toUpperCase() : '附件') : '↗'));
  }
  return row;
}

// 在所有看板共用同一個「更多」選單。移動原按鈕以保留事件、權限及隱藏狀態。
function compactActions(narrow) {
  const controls = document.querySelector('.topbar .header-view-controls');
  if (!controls) return;
  const ids = ['demoSwitch','newBoardButton','copyBoardButton','presentationButton'];
  if (narrow) ids.unshift('teacherHomeButton');
  const items = ids.map(id => document.getElementById(id)).filter(Boolean);
  const menu = make('div', 'map-more-menu');
  const more = button('map-more', '⋯');
  more.setAttribute('aria-label', '更多看板操作');
  let cleanup;
  if ('showPopover' in HTMLElement.prototype) {
    menu.popover = 'auto';
    more.popoverTargetElement = menu;
    menu.onclick = () => menu.hidePopover();
  } else {
    // 舊版 Safari 沒有原生 popover，仍須能展開與關閉。
    menu.setAttribute('role', 'group');
    const show = open => {
      menu.hidden = !open;
      more.setAttribute('aria-expanded', String(open));
    };
    show(false);
    more.onclick = () => show(menu.hidden);
    const outside = e => { if (!more.contains(e.target)) show(false); };
    const escape = e => {
      if (e.key === 'Escape' && !menu.hidden) { show(false); more.focus(); }
    };
    document.addEventListener('click', outside);
    document.addEventListener('keydown', escape);
    cleanup = () => {
      document.removeEventListener('click', outside);
      document.removeEventListener('keydown', escape);
    };
  }
  const slots = [];
  for (const item of items) {
    const slot = document.createComment(item.id);
    item.before(slot);
    slots.push([item, slot]);
    menu.append(item);
  }
  controls.before(more, menu);
  return () => {
    cleanup?.();
    for (const [item, slot] of slots) slot.replaceWith(item);
    menu.remove();
    more.remove();
  };
}

export function setupBoardMap() {
  const add = document.getElementById('newPostButton');
  const heading = document.querySelector('.hero-copy');
  const home = heading.parentElement;
  const anchor = document.createComment('原貼文按鈕位置');
  add.after(anchor);
  const compact = window.matchMedia('(max-width: 820px)');
  let surface, panel, active, previous, pendingId, showSections, panelObserver;
  let expanded, restoreActions, offset = 0;
  const small = window.matchMedia('(max-width: 740px)');
  const narrow = window.matchMedia('(max-width: 440px)');
  function resizeHeader() {
    restoreActions?.();
    restoreActions = small.matches || (compact.matches && (surface || window.MYPAD_DEMO))
      ? compactActions(narrow.matches) : null;
  }
  small.addEventListener('change', resizeHeader);
  narrow.addEventListener('change', resizeHeader);
  compact.addEventListener('change', resizeHeader);
  resizeHeader();
  function resizeList() {
    showSections(!compact.matches);
  }
  function detach(reset = false) {
    if (surface) {
      if (!panel.hidden) offset = panel.scrollTop;
      previous = surface.view;
      compact.removeEventListener('change', resizeList);
      anchor.before(add);
      home.prepend(heading);
      panelObserver.disconnect();
      surface.destroy();
    }
    const wasMap = !!surface;
    surface = panel = showSections = panelObserver = null;
    if (wasMap) resizeHeader();
    if (reset) {
      active = pendingId = null;
      previous = expanded = undefined;
      offset = 0;
    }
  }
  function mount(board, entries, onPoint, observeImage) {
    const pins = [], posts = new Map();
    panel = make('aside', 'map-sections');
    panel.id = 'mapPostList';
    panel.setAttribute('aria-label', '看板與分組貼文');
    const toggle = button('map-sections-toggle', '', () => showSections(panel.hidden));
    const icon = make('span', 'map-list-icon');
    icon.setAttribute('aria-hidden', 'true');
    toggle.append(icon);
    toggle.setAttribute('aria-controls', panel.id);
    const close = button('map-panel-close', '×', () => {
      showSections(false);
      toggle.focus({ preventScroll: true });
    });
    close.setAttribute('aria-label', '收合貼文清單');
    const head = make('div', 'map-sections-head');
    head.append(heading, close);
    panel.append(head, ...board.children);
    const dock = make('div', 'map-unplaced');
    dock.setAttribute('role', 'group');
    dock.setAttribute('aria-label', '未定位貼文');
    const strip = make('div', 'map-unplaced-pins');
    dock.append(make('span', 'map-unplaced-label', '未定位'), strip);

    for (const { post, card } of entries) {
      const row = summaryRow(post, observeImage, select);
      card.replaceWith(row);
      const loc = post.mapPin;
      let marker;
      if (loc) {
        const where = make('div', 'map-location');
        where.append(pinIcon(loc.color), make('span', '', loc.label || coords(loc)));
        if (!post.hiddenByTeacher) card.querySelector('h3')?.after(where);
        pins.push({ id: post.id, pin: loc, title: markerTitle(post) });
      } else {
        marker = button('map-loose-pin', '', () => select(post.id));
        marker.title = '未定位 · ' + markerTitle(post);
        marker.setAttribute('aria-label', marker.title);
        marker.setAttribute('aria-pressed', 'false');
        const drop = make('span', 'map-drop');
        drop.style.setProperty('--pin', unplacedInk[post.color] || unplacedInk.ink);
        if (post.color === 'white') drop.classList.add('map-paper-pin');
        marker.append(drop);
        strip.append(marker);
      }
      posts.set(post.id, { post, card, row, marker });
    }

    function select(id, fromList = false) {
      // 清單列、圖釘與貼文卡片共用貼文 ID。從清單選取才主動移動地圖，
      // 直接點圖釘時保留使用者剛調整好的視野，沒有座標的貼文也能從清單打開。
      const item = posts.get(id);
      if (!item) return;
      const { card, post, row, marker } = item;
      surface.endPlacement();
      if (compact.matches) showSections(false);
      if (fromList && post.mapPin) surface.focus(post.mapPin);
      if (!panel.hidden && !fromList) row.scrollIntoView({ block: 'nearest' });
      if (marker) {
        marker.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        marker.setAttribute('aria-pressed', 'true');
      }
      row.setAttribute('aria-expanded', 'true');
      active = id;
      surface.select(id);
      surface.show(post.mapPin || marker, card, markerTitle(post), () => {
        active = null;
        row.setAttribute('aria-expanded', 'false');
        marker?.setAttribute('aria-pressed', 'false');
        surface.select(null);
      });
    }
    const reveal = posts.get(pendingId);
    pendingId = null;
    if (reveal) active = reveal.post.id;
    if (!posts.has(active)) active = null;
    surface = createMap({
      view: previous,
      markers: pins,
      selected: active,
      onPoint,
      onSelect: select,
      reveal: reveal?.post.mapPin,
    });
    const root = surface.root;
    root.append(panel, toggle, add);
    if (strip.childElementCount) {
      root.append(dock);
      strip.addEventListener('scroll', surface.reposition);
    }
    showSections = (open) => {
      if (open && compact.matches) surface.endPlacement();
      if (!panel.hidden) offset = panel.scrollTop;
      expanded = open;
      panel.hidden = !open;
      toggle.title = open ? '收合貼文清單' : '展開貼文清單';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) panel.scrollTop = offset;
      surface.inset(open && !compact.matches ? panel.offsetLeft + panel.offsetWidth : 0);
    };
    panelObserver = new ResizeObserver(() => {
      if (!panel.hidden && !compact.matches) surface.inset(panel.offsetLeft + panel.offsetWidth);
    });
    panelObserver.observe(panel);
    resizeHeader();
    compact.addEventListener('change', resizeList);
    root.addEventListener('pointerdown', (e) => {
      if (compact.matches && !panel.hidden && !panel.contains(e.target) && !toggle.contains(e.target))
        showSections(false);
    }, true);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !panel.hidden) close.click();
    });
    board.append(root);
    panel.hidden = true;
    showSections(expanded ?? !compact.matches);
    if (active) select(active);
  }
  return {
    mount,
    detach,
    newPost(section) {
      // 先記住發文欄位，等使用者選好地點再交給編輯器。這時還沒有寫入貼文。
      if (!surface) return false;
      if (compact.matches) showSections(false);
      surface.startPlacement(section);
      return true;
    },
    openSections() {
      showSections?.(true);
    },
    revealAfterSave(id) {
      if (surface) pendingId = id;
    },
  };
}
