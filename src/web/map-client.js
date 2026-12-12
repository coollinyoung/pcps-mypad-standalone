import { pinColors, validMapPin } from './map-pin.js';
import { createMap, button, make, coords, pinIcon } from './map-surface.js';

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

// 地圖佔滿看板。已定位貼文沿用原卡片與權限，點圖釘才展開。
// 只有按「欄位」才顯示未定位貼文及教師原有的分組、排程管理功能。
export function setupBoardMap() {
  const add = document.getElementById('newPostButton');
  const anchor = document.createComment('原貼文按鈕位置');
  add.after(anchor);
  let surface, panel, active, previous, pendingId, showSections;
  let expanded = false,
    offset = 0;
  function detach(reset = false) {
    if (surface) {
      expanded = !panel.hidden;
      offset = panel.scrollTop;
      previous = surface.view;
      anchor.before(add);
      surface.destroy();
    }
    surface = panel = showSections = null;
    if (reset) {
      active = pendingId = null;
      previous = undefined;
      expanded = false;
      offset = 0;
    }
  }
  function mount(board, entries, onPoint) {
    const pins = [],
      posts = new Map();
    panel = make('div', 'map-sections');
    panel.hidden = true;
    const head = make('div', 'map-sections-head');
    head.append(
      make('strong', '', '欄位與未定位貼文'),
      button('map-cancel', '關閉', () => showSections(false)),
    );
    panel.append(head, ...board.children);
    for (const { post, card } of entries) {
      if (!post.mapPin) continue;
      const loc = post.mapPin;
      const where = make('div', 'map-location');
      where.append(pinIcon(loc.color), make('span', '', loc.label || coords(loc)));
      card.querySelector('h3')?.after(where);
      card.remove();
      posts.set(post.id, { post, card });
      pins.push({ id: post.id, pin: loc, title: post.title });
    }
    const count = entries.length - pins.length;
    const toggle = button('map-sections-toggle', '欄位' + (count ? ' · 未定位 ' + count : ''), () =>
      showSections(panel.hidden),
    );
    toggle.setAttribute('aria-label', '欄位與未定位貼文，共 ' + count + ' 篇未定位');
    showSections = (open) => {
      if (open) surface.endPlacement();
      expanded = open;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) panel.scrollTop = offset;
    };
    function select(id) {
      const item = posts.get(id);
      if (!item) {
        active = null;
        return;
      }
      showSections(false);
      const { card, post } = item;
      surface.show(post.mapPin, card, post.title, () => {
        active = null;
        surface.select(null);
      });
      active = id;
      surface.select(id);
    }
    const reveal = pins.find((p) => p.id === pendingId);
    pendingId = null;
    if (reveal) active = reveal.id;
    if (!posts.has(active)) active = null;
    surface = createMap({
      view: previous,
      markers: pins,
      selected: active,
      onPoint,
      onSelect: select,
      reveal: reveal?.pin,
    });
    const actions = make('div', 'map-board-actions');
    actions.append(toggle, add);
    const root = surface.root;
    root.append(actions, panel);
    root.addEventListener(
      'pointerdown',
      (e) => {
        if (!panel.hidden && !panel.contains(e.target) && !toggle.contains(e.target))
          showSections(false);
      },
      true,
    );
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) {
        showSections(false);
        toggle.focus();
      }
    });
    board.append(root);
    if (active) select(active);
    else showSections(expanded);
  }
  return {
    mount,
    detach,
    newPost() {
      if (!surface) return false;
      showSections(false);
      surface.startPlacement();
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
