/**
 * 【繁體中文註解版】六類背景選項的互動選擇器
 * 將 backgrounds.js 的資料規則轉為按鈕、色票與預覽；回傳選擇值給外觀控制器。
 * 選取後由外觀控制器即時套用並排程自動儲存。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import {
  BACKGROUND_CATEGORIES,
  BACKGROUND_PRESETS,
  PHOTO_BACKGROUNDS,
  backgroundStyle,
  backgroundName,
} from './backgrounds.js';

// 圖示只使用程式內的路徑，分類名稱仍以文字呈現。
const icons = {
  solid: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M6 12a6 6 0 0 1 6-6',
  gradient: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M3 12h18M4 15h16M6 18h12',
  texture: 'M4 4h16v16H4zM4 11l7-7M4 18L18 4M11 20l9-9',
  photo: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 17l6-6 4 4 3-3 5 5M16 8a1 1 0 1 0 0 .1',
  art: 'M4 19q2-1 2-4c0-2 3-3 5-1s1 5-2 6q-3 1-5-1ZM9 12L18 3q3-2 3 1l-8 11',
  upload: 'M12 16V3M6 9l6-6 6 6M4 15v4q0 2 2 2h12q2 0 2-2v-4',
};

function tabIcon(type) {
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${icons[type]}"/></svg>`;
  icon.style.maskImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  return icon;
}

function optionKey(theme) {
  return theme.type + ':' + (theme.color || theme.preset);
}

/** 切換分類只瀏覽，點選縮圖才交給外觀控制器套用並自動儲存。 */
export function setupBackgroundPicker({ photos, choose }) {
  const $ = (id) => document.getElementById(id);
  const tabs = [], panels = [], options = new Map();
  let category = null, selected = null;

  function show(type, focus = false) {
    category = type;
    for (const tab of tabs) {
      const active = tab.dataset.category === type;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    }
    panels.forEach((p) => (p.hidden = p.dataset.category !== type));
  }
  for (const [index, item] of BACKGROUND_CATEGORIES.entries()) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'background-tab-' + item.id;
    tab.dataset.category = item.id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'background-panel-' + item.id);
    tab.append(tabIcon(item.id), item.name);
    tab.onclick = () => show(item.id);
    tab.onkeydown = (e) => {
      const count = tabs.length;
      const next = {
        ArrowRight: (index + 1) % count,
        ArrowLeft: (index + count - 1) % count,
        Home: 0,
        End: count - 1,
      }[e.key];
      if (!Number.isInteger(next)) return;
      e.preventDefault();
      show(BACKGROUND_CATEGORIES[next].id, true);
    };
    tabs.push(tab);
    $('backgroundTabs').append(tab);
    const panel = $('background-panel-' + item.id);
    panel.dataset.category = item.id;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panels.push(panel);
  }

  for (const [type, list] of Object.entries(BACKGROUND_PRESETS)) {
    // 分開呈現兩組色票，讓原有選色順序與方向鍵導覽維持一致。
    const bright = list.filter((p) => p.vivid);
    if (bright.length) fillGrid(type, bright, $('background-vivid-' + type));
    fillGrid(type, list.filter((p) => !p.vivid), $('background-options-' + type));
  }
  function fillGrid(type, list, grid) {
    list.forEach((preset, index) => {
      const theme = type === 'solid' ? { type, color: preset.color } : { type, preset: preset.id };
      const button = document.createElement('button');
      const swatch = document.createElement('span');
      button.type = 'button';
      button.className = 'background-option';
      button.title = backgroundName(theme);
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', 'false');
      swatch.className = 'background-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      Object.assign(swatch.style, backgroundStyle(theme, photos), { backgroundAttachment: 'scroll' });
      if (preset.vivid) {
        swatch.textContent = preset.name;
        if (preset.dark) swatch.className += ' vivid-dark';
      }
      button.append(swatch);
      button.onclick = () => choose(theme);
      // 方向鍵只移動焦點，不會連續改動全班的看板。
      button.onkeydown = (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
        const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
        const target = {
          ArrowLeft: index - 1, ArrowRight: index + 1,
          ArrowUp: index - cols, ArrowDown: index + cols,
          Home: 0, End: list.length - 1,
        }[e.key];
        e.preventDefault();
        grid.children[target]?.focus();
      };
      grid.append(button);
      options.set(optionKey(theme), button);
    });
  }
  $('backgroundColor').oninput = () => choose({ type: 'solid', color: $('backgroundColor').value });
  return {
    sync(theme) {
      // 切換分類只改瀏覽範圍。已選取的背景以實際主題識別碼判斷，不能用縮圖在列表中的位置。
      if (!category) show(theme.type === 'default' ? 'solid' : theme.type);
      const next = options.get(optionKey(theme));
      if (selected !== next) {
        selected?.setAttribute('aria-pressed', 'false');
        next?.setAttribute('aria-pressed', 'true');
        selected = next;
      }
      if (theme.type === 'solid') {
        $('backgroundColor').value = theme.color;
        $('backgroundColorValue').textContent = theme.color.toUpperCase();
      }
      const photo =
        theme.type === 'photo' ? PHOTO_BACKGROUNDS.find((p) => p.id === theme.preset) : null;
      $('backgroundCredit').hidden = !photo;
      if (photo) {
        $('backgroundCreditLink').textContent = photo.author + ' / Unsplash';
        $('backgroundCreditLink').href = photo.source;
      }
    },
    reset() {
      category = null;
      selected?.setAttribute('aria-pressed', 'false');
      selected = null;
    },
  };
}
