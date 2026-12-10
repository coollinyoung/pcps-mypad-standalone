/**
 * 【繁體中文註解版】五類背景選項的互動選擇器
 * 將 backgrounds.js 的資料規則轉為按鈕、色票與預覽；回傳選擇值給外觀控制器。
 * 選取只是草稿變更，真正保存仍須由 appearance-client.js 經伺服器完成。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import {
  BACKGROUND_CATEGORIES,
  SOLID_BACKGROUNDS,
  TEXTURE_BACKGROUNDS,
  GRADIENT_BACKGROUNDS,
  PHOTO_BACKGROUNDS,
  backgroundStyle,
  backgroundName,
} from './backgrounds.js';

/**
 * setupBackgroundPicker：建立五類背景選擇器，將選取值交給外觀草稿，不直接保存看板。
 */
export function setupBackgroundPicker({ photos, choose }) {
  const $ = (id) => document.getElementById(id),
    tabs = [],
    panels = [],
    options = [];
  let category = null;
  function show(type, focus = false) {
    category = type;
    for (const tab of tabs) {
      const selected = tab.dataset.category === type;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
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
    tab.textContent = item.name;
    tab.onclick = () => show(item.id);
    tab.onkeydown = (e) => {
      const n =
        e.key === 'ArrowRight'
          ? (index + 1) % 5
          : e.key === 'ArrowLeft'
            ? (index + 4) % 5
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? 4
                : -1;
      if (n < 0) return;
      e.preventDefault();
      show(BACKGROUND_CATEGORIES[n].id, true);
    };
    tabs.push(tab);
    $('backgroundTabs').append(tab);
    const panel = $('background-panel-' + item.id);
    panel.dataset.category = item.id;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panels.push(panel);
  }
  function option(type, preset) {
    const theme = type === 'solid' ? { type, color: preset.color } : { type, preset: preset.id },
      button = document.createElement('button'),
      swatch = document.createElement('span'),
      label = document.createElement('span');
    button.type = 'button';
    button.className = 'background-option';
    button.setAttribute('aria-label', backgroundName(theme));
    button.setAttribute('aria-pressed', 'false');
    swatch.className = 'background-swatch';
    swatch.setAttribute('aria-hidden', 'true');
    Object.assign(swatch.style, backgroundStyle(theme, photos), { backgroundAttachment: 'scroll' });
    label.textContent = preset.name;
    button.append(swatch, label);
    button.onclick = () => choose(theme);
    $('background-options-' + type).append(button);
    options.push({ button, theme });
  }
  for (const [type, list] of [
    ['solid', SOLID_BACKGROUNDS],
    ['texture', TEXTURE_BACKGROUNDS],
    ['gradient', GRADIENT_BACKGROUNDS],
    ['photo', PHOTO_BACKGROUNDS],
  ])
    list.forEach((p) => option(type, p));
  $('backgroundColor').oninput = () => choose({ type: 'solid', color: $('backgroundColor').value });
  return {
    sync(theme) {
      if (!category) show(theme.type === 'default' ? 'solid' : theme.type);
      options.forEach((o) =>
        o.button.setAttribute(
          'aria-pressed',
          String(JSON.stringify(o.theme) === JSON.stringify(theme)),
        ),
      );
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
    },
  };
}
