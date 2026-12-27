/**
 * 【繁體中文註解版】齒輪中的活動時間面板
 * 提供全班及個別活動選擇、臺北時間輸入、5／10／20／40 分鐘預設與截止後討論選項。
 * 未保存的草稿不等於活動設定；非同步載入與身分切換隔離，衝突時保留草稿並要求重新載入。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import {
  activityWindow,
  windowState,
  windowLabel,
  syncActivityClock,
  activityNow,
  taipeiInput,
  inputInstant,
} from './activity-time.js';

// The scheduler only updates UI at boundaries. Authorization stays on the
// server; it does not rely on timers or on the teacher keeping a tab open.
/**
 * setupActivitySchedules — 提供全班及個別活動選擇、臺北時間輸入、5／10／20／40 分鐘預設與截止後討論選項。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupActivitySchedules({
  context,
  api,
  id,
  store,
  apply,
  render,
  handle,
  document = globalThis.document,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  const $ = (name) => document.getElementById(name),
    panel = $('schedulePanel');
  let data = null,
    busy = false,
    loading = false,
    pending = null,
    owner = '',
    generation = 0,
    timer = null,
    signature = '',
    loadedVersion = null,
    dirty = false,
    message = '';
  const teacher = () =>
    context().board?.role === 'teacher' &&
    !context().board?.studentView &&
    !document.body.dataset.embed;
  const storageKey = () => 'mypad:schedule:' + context().identity?.sub;
  const el = (tag, text) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const selected = () => data?.targets.find((t) => t.key === $('scheduleTarget').value);
  function remember() {
    if (pending) store.set(storageKey(), JSON.stringify(pending));
    else store.remove(storageKey());
  }
  function controls() {
    panel.hidden = !teacher();
    for (const e of panel.querySelectorAll('input,select,button'))
      e.disabled = !teacher() || busy || !!pending || !data;
    $('scheduleReload').disabled = !teacher() || busy || !!pending;
    $('scheduleRetry').hidden = !pending;
    $('scheduleRetry').disabled = busy || !teacher();
    $('scheduleStatus').textContent = message;
    $('scheduleConflict').hidden = !(dirty && loadedVersion !== context().board?.version);
  }
  function paintTimes() {
    if (!data || !teacher()) return;
    const key = $('scheduleTarget').value,
      kind = key.startsWith('section:') ? 'posting' : key.split(':')[0],
      target = key.includes(':') ? key.slice(key.indexOf(':') + 1) : '';
    const w = activityWindow({ schedules: data.schedules }, kind, target, activityNow());
    $('scheduleEffective').textContent =
      '目前生效：' +
      windowLabel(w, activityNow()) +
      (selected()?.enabled === false ? ' · 另有手動關閉或作品未發布，仍不開放。' : '');
    const box = $('scheduleOverview');
    box.replaceChildren();
    for (const t of data.targets) {
      const saved = data.schedules[t.key];
      if (!saved?.startAt && !saved?.endAt) continue;
      const row = el('button');
      row.type = 'button';
      row.className = 'schedule-overview-row';
      row.append(
        el('strong', t.group + ' · ' + t.label),
        el('small', windowLabel(saved, activityNow())),
      );
      row.onclick = () => {
        if (busy || pending) return;
        if (dirty && !confirm('捨棄尚未儲存的時間設定，切換到另一個活動？')) return;
        $('scheduleTarget').value = t.key;
        fill();
      };
      box.append(row);
    }
    if (!box.children.length) box.append(el('p', '尚未設定活動時間，沿用功能開關及活動開放狀態。'));
  }
  function fill() {
    const key = $('scheduleTarget').value,
      s = data?.schedules[key];
    $('scheduleStart').value = taipeiInput(s?.startAt);
    $('scheduleEnd').value = taipeiInput(s?.endAt);
    $('scheduleKeepComments').checked = s?.afterDeadline?.comments !== false;
    $('scheduleKeepLikes').checked = s?.afterDeadline?.likes !== false;
    $('scheduleDiscussion').hidden = !(key === 'posting' || key.startsWith('section:'));
    dirty = false;
    paintTimes();
    controls();
  }
  function paintTargets() {
    const target = $('scheduleTarget'),
      old = target.value;
    target.replaceChildren();
    const groups = new Map();
    for (const item of data.targets) {
      if (!groups.has(item.group)) {
        const group = el('optgroup');
        group.label = item.group;
        groups.set(item.group, group);
        target.append(group);
      }
      const option = el('option', item.label);
      option.value = item.key;
      groups.get(item.group).append(option);
    }
    if (data.targets.some((t) => t.key === old)) target.value = old;
    fill();
  }
  async function load() {
    if (!teacher() || busy || loading || pending) return;
    if (dirty && !confirm('重新載入會捨棄尚未儲存的時間設定，確定繼續？')) return;
    const run = ++generation,
      token = context().token;
    loading = true;
    busy = true;
    message = '正在載入活動時間…';
    controls();
    try {
      const value = await api('getActivitySchedules', token);
      if (run !== generation || token !== context().token) return;
      data = value;
      syncActivityClock(value.serverNow);
      loadedVersion = value.boardVersion;
      paintTargets();
      message = '時間以臺北時區（UTC+08:00）設定；按儲存後生效。';
    } catch (e) {
      if (run === generation) {
        message = e.message || '載入失敗，請重新載入。';
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    } finally {
      if (run === generation) {
        loading = false;
        busy = false;
        controls();
      }
    }
  }
  async function commit() {
    if (!teacher() || busy || !pending) return;
    const run = ++generation,
      token = context().token,
      input = pending;
    busy = true;
    message = '正在儲存活動時間…';
    controls();
    try {
      const result = await api('setActivitySchedule', token, input);
      if (run !== generation || token !== context().token) return;
      if (!result.saved) throw Error('尚未確認保存。');
      pending = null;
      remember();
      data = result.state;
      loadedVersion = data.boardVersion;
      syncActivityClock(data.serverNow);
      dirty = false;
      apply(result.board);
      paintTargets();
      message = '已儲存。到達開始／截止時間時自動生效，老師可隨時調整。';
    } catch (e) {
      if (run !== generation || token !== context().token) return;
      const definitive = [
        'INVALID_INPUT',
        'FORBIDDEN',
        'JOIN_REQUIRED',
        'SCHEDULE_CONFLICT',
        'OPERATION_CONFLICT',
        'PROTOTYPE_LIMIT',
      ].includes(e.code);
      if (definitive) {
        pending = null;
        remember();
      }
      message =
        (e.message || '連線中斷，尚未確認保存。') + (pending ? ' 請按「確認／重試儲存」。' : '');
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        controls();
      }
    }
  }
  function sync() {
    const who = context().identity?.sub + ':' + String(teacher());
    if (owner !== who) {
      reset();
      owner = who;
      if (teacher())
        try {
          pending = JSON.parse(store.get(storageKey()) || 'null');
        } catch {}
    }
    controls();
    if (timer === null && context().board && !context().board.deleted) tick();
  }
  function tick() {
    // 時間跨過邊界時按鈕狀態可能改變，即使看板內容及版本都沒有更新。
    timer = null;
    const board = context().board;
    if (!board || board.deleted) return;
    const next = JSON.stringify(
      Object.entries(board.schedules || {}).map(([key, s]) => [
        key,
        windowState(s, activityNow()).status,
      ]),
    );
    if (signature && next !== signature) {
      signature = next;
      render(true);
    } else signature = next;
    if (
      !panel.hidden &&
      !panel.closest('[hidden]') &&
      document.getElementById('functionDrawer').open
    )
      paintTimes();
    // One local timer; no extra network polling and no scheduled Drive writes.
    if (timer === null) timer = setTimer(tick, 1000);
  }
  function reset() {
    generation++;
    busy = false;
    loading = false;
    data = null;
    owner = '';
    loadedVersion = null;
    dirty = false;
    pending = null;
    message = '';
    signature = '';
    if (timer !== null) clearTimer(timer);
    timer = null;
    panel.hidden = true;
    $('scheduleTarget').replaceChildren();
    $('scheduleForm').reset();
    $('scheduleOverview').replaceChildren();
  }
  $('scheduleReload').onclick = load;
  $('scheduleRetry').onclick = commit;
  $('scheduleTarget').onchange = fill;
  for (const name of ['scheduleStart', 'scheduleEnd', 'scheduleKeepComments', 'scheduleKeepLikes'])
    $(name).oninput = () => {
      dirty = true;
      controls();
    };
  $('scheduleClear').onclick = () => {
    $('scheduleStart').value = '';
    $('scheduleEnd').value = '';
    dirty = true;
    message = '已清除時間草稿，按「儲存時間」後恢復不限時間。';
    controls();
  };
  for (const button of panel.querySelectorAll('[data-duration]'))
    button.onclick = () => {
      const now = activityNow();
      $('scheduleStart').value = taipeiInput(new Date(now).toISOString());
      $('scheduleEnd').value = taipeiInput(
        new Date(now + Number(button.dataset.duration) * 60000).toISOString(),
      );
      dirty = true;
      controls();
    };
  $('scheduleForm').onsubmit = (e) => {
    e.preventDefault();
    if (!teacher() || busy || pending || !data) return;
    try {
      const key = $('scheduleTarget').value,
        startAt = inputInstant($('scheduleStart').value),
        endAt = inputInstant($('scheduleEnd').value);
      if (startAt && endAt && startAt >= endAt) throw Error('截止時間必須晚於開始時間。');
      pending = {
        operationId: id(),
        key,
        startAt,
        endAt,
        baseRevision: data.schedules[key]?.revision || 0,
        ...(key === 'posting' || key.startsWith('section:')
          ? {
              afterDeadline: {
                comments: $('scheduleKeepComments').checked,
                likes: $('scheduleKeepLikes').checked,
              },
            }
          : {}),
      };
      remember();
      commit();
    } catch (e) {
      message = e.message;
      controls();
    }
  };
  document.querySelector('[data-settings-page="schedule"]').addEventListener('click', () => {
    if (!teacher()) return;
    sync();
    if (pending) {
      message = '上次儲存尚未確認，請按「確認／重試儲存」。';
      controls();
    } else if (!data || (loadedVersion !== context().board.version && !dirty)) load();
    else paintTimes();
  });
  return {
    hasUnsaved() {
      if (pending) return true;
      if (!dirty) return false;
      const slot = data?.schedules[$('scheduleTarget').value];
      return $('scheduleStart').value !== taipeiInput(slot?.startAt) ||
        $('scheduleEnd').value !== taipeiInput(slot?.endAt) ||
        $('scheduleKeepComments').checked !== (slot?.afterDeadline?.comments !== false) ||
        $('scheduleKeepLikes').checked !== (slot?.afterDeadline?.likes !== false);
    },
    sync, reset };
}
