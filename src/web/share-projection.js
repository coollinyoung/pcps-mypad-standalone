/**
 * 【繁體中文註解版】QR 中央視窗與滿版投影
 * 放大 QR 和六位數代碼，並管理全螢幕、視窗關閉與焦點還原。
 * 投影只是分享方式，進入看板後仍須完成 Google 登入及班級資格檢查。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { qrJoinCode } from './share-qr.js';

/**
 * setupQRProjection：開啟中央 QR 投影，關閉時恢復原畫面與焦點。
 */
export function setupQRProjection({ context, ready }) {
  const $ = (id) => document.getElementById(id),
    dialog = $('qrProjection'),
    stage = $('qrProjectionStage'),
    launch = $('projectQR'),
    canvas = $('qrProjectionCanvas');
  let generation = 0,
    enteredFullscreen = false;
  const code = () => qrJoinCode(context(), !!document.body.dataset.embed);
  function leaveFullscreen() {
    if (document.fullscreenElement === stage) {
      try {
        Promise.resolve(document.exitFullscreen()).catch(() => {});
      } catch {}
    }
  }
  function clear() {
    generation++;
    enteredFullscreen = false;
    leaveFullscreen();
    $('qrProjectionCode').textContent = '';
    $('qrProjectionTitle').textContent = '';
    $('qrProjectionStatus').textContent = '';
    canvas.width = 0;
    canvas.height = 0;
  }
  function close() {
    if (dialog.open) dialog.close();
    clear();
  }
  function sync() {
    const c = context(),
      current = code();
    launch.hidden = !!document.body.dataset.embed || !c.identity || c.board?.role !== 'teacher';
    launch.disabled = !current || !ready();
    if (!dialog.open) return;
    if (!current) {
      close();
      return;
    }
    if ($('qrProjectionTitle').textContent !== c.board.title)
      $('qrProjectionTitle').textContent = c.board.title;
    if ($('qrProjectionCode').textContent !== current) $('qrProjectionCode').textContent = current;
  }
  async function open() {
    // 投影前先更新可用狀態，避免沿用開啟分享面板當時的權限或班級代碼。
    sync();
    if (launch.hidden || launch.disabled || dialog.open) return;
    const source = $('qrCanvas');
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d').drawImage(source, 0, 0);
    dialog.showModal();
    sync();
    $('closeQRProjection').focus();
    const attempt = ++generation;
    try {
      // Request within the click gesture. A div, unlike a dialog, supports fullscreen.
      if (!stage.requestFullscreen) throw Error('Fullscreen unavailable');
      await stage.requestFullscreen();
      if (attempt !== generation) {
        if (!dialog.open) leaveFullscreen();
        return;
      }
      enteredFullscreen = document.fullscreenElement === stage;
    } catch {
      if (attempt === generation && dialog.open)
        $('qrProjectionStatus').textContent =
          '目前以視窗最大化顯示；電腦也可使用瀏覽器的全螢幕功能。';
    }
  }
  launch.onclick = open;
  $('closeQRProjection').onclick = close;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    if (!dialog.open) clear();
  });
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === stage) {
      if (dialog.open) enteredFullscreen = true;
      else leaveFullscreen();
    } else if (enteredFullscreen) close();
  });
  return { sync, reset: close };
}
