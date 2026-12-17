/**
 * 【繁體中文註解版】看板全螢幕按鈕及 Esc 狀態同步
 * 使用瀏覽器 Fullscreen API，在 fullscreenchange 時更新按鈕，而非只假設點擊後一定成功。
 * 內層貼文／PDF 對話框關閉時，應回到原本的全螢幕看板，不任意退出外層全螢幕。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Presentation is local to this browser and never changes board permissions/data.
export function setupFullscreen({ doc = document, tell }) {
  const button = doc.getElementById('fullscreenButton'),
    label = doc.getElementById('fullscreenLabel'),
    root = doc.documentElement;
  let busy = false;
  const current = () => doc.fullscreenElement || doc.webkitFullscreenElement;
  function sync() {
    // 使用者可以從系統按鍵離開全螢幕。按鈕狀態應跟隨實際畫面，不能只在按鈕點擊時切換。
    const active = current() === root;
    label.textContent = active ? '縮回正常' : '全螢幕';
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', label.textContent);
    button.title = active ? '縮回正常畫面（也可按 Esc）' : '全螢幕顯示看板';
    button.disabled = busy;
  }
  async function toggle() {
    if (busy) return;
    busy = true;
    sync();
    try {
      if (current() === root) {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        if (!exit) throw Error('Fullscreen unavailable');
        await exit.call(doc);
      } else {
        const enter = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!enter) throw Error('Fullscreen unavailable');
        // Keep the request in the original click gesture, before any async work.
        await enter.call(root);
      }
    } catch {
      tell('目前瀏覽器或嵌入頁面無法切換全螢幕，可改用瀏覽器選單的「全螢幕」功能。', true);
    } finally {
      busy = false;
      sync();
    }
  }
  button.onclick = toggle;
  doc.addEventListener('fullscreenchange', sync);
  doc.addEventListener('webkitfullscreenchange', sync);
  sync();
  return { sync, toggle };
}
