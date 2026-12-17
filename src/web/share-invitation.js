/**
 * 【繁體中文註解版】分享邀請內容的格式化
 * 將看板網址與目前六位數代碼組成可複製文字及 QR 說明。
 * 換碼時重新取用當前資料，不把舊碼永久寫死在按鈕或下載圖片。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { canonicalURL } from './share-data.js';

/**
 * setupShareInvitation：同步班級碼與分享連結，提供一鍵複製邀請資訊。
 */
export function setupShareInvitation({ context, getURL }) {
  const $ = (id) => document.getElementById(id),
    section = $('shareInvitation'),
    code = $('shareJoinCode'),
    field = $('shareInvitationText'),
    button = $('copyInvitation'),
    status = $('shareInvitationStatus');
  let text = '',
    owner = null,
    generation = 0,
    copying = false;
  function reset() {
    generation++;
    owner = null;
    text = '';
    copying = false;
    section.hidden = true;
    code.textContent = '';
    field.value = '';
    status.textContent = '';
    button.disabled = true;
  }
  function sync() {
    // 邀請卡可能含班級代碼，切換帳號、離開教師畫面或進入嵌入模式時先清掉上一張卡片。
    const { board, identity } = context();
    if (board?.role !== 'teacher' || !identity || document.body.dataset.embed) {
      reset();
      return;
    }
    if (owner !== identity.sub) {
      reset();
      owner = identity.sub;
    }
    const valid = /^\d{6}$/.test(board.joinCode || '');
    let url = '';
    try {
      if (getURL()) url = canonicalURL(getURL());
    } catch {}
    const next =
      valid && url
        ? board.title +
          '\n看板連結：' +
          url +
          '\n班級代碼：' +
          board.joinCode +
          '\n請使用自己的 Google 帳號登入，再輸入班級代碼加入。'
        : '';
    section.hidden = false;
    code.textContent = valid ? board.joinCode : '讀取中…';
    button.disabled = copying || !next;
    if (next !== text) {
      if (text && next) status.textContent = '分享資訊已更新，請重新複製連結與代碼。';
      else status.textContent = '';
      text = next;
      field.value = next;
    }
  }
  button.onclick = async () => {
    sync();
    if (copying || !text || section.hidden) return;
    const value = text,
      token = context().token,
      epoch = generation;
    copying = true;
    button.disabled = true;
    status.textContent = '正在複製…';
    const current = () =>
      epoch === generation &&
      token === context().token &&
      context().board?.role === 'teacher' &&
      owner === context().identity?.sub;
    try {
      await navigator.clipboard.writeText(value);
      if (!current()) return;
      sync();
      status.textContent =
        value === text
          ? '已複製看板連結與班級代碼，可貼給學生。'
          : '分享資訊已更新，請重新複製連結與代碼。';
    } catch {
      if (!current()) return;
      sync();
      field.focus();
      field.select();
      status.textContent = '已選取最新分享文字，請按 Ctrl+C 或長按複製。';
    } finally {
      if (epoch === generation) {
        copying = false;
        sync();
      }
    }
  };
  return { sync, reset };
}
