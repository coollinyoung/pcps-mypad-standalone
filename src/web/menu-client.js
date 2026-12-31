import {setupClassTools} from './class-tools.js';
import { setupModelKeyMenu, forgetModelKey } from './model-key.js';
import { setupBoardBackup } from './board-backup-client.js';
/**
 * 【繁體中文註解版】齒輪設定面板的開關與導覽
 * 以老師／學生角色及學生檢視狀態決定可操作項目；各功能對話框由主控制器傳入回呼開啟。
 * 設定修改須等待 RPC 確認並同步新版本。關閉互動功能保留既有內容，不等於刪除資料。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { createAiAssistant } from './ai-client.js';
import { mayPostToSection, groupAllowsPosting } from './group-access.js';
import { showAccountIdentity } from './account-identity-client.js';
import { FEATURES, FEATURE_GROUPS, FEATURE_NAMES } from './feature-settings.js';
/**
 * setupMenu — 以老師／學生角色及學生檢視狀態決定可操作項目；各功能對話框由主控制器傳入回呼開啟。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupMenu({
  context,
  api,
  id,
  store,
  apply,
  refresh,
  tell,
  handle,
  addSection,
  newPost,
  flushAppearance = () => {},
}) {
  const $ = (name) => document.getElementById(name),
    dialog = $('functionDrawer'),
    launcher = $('menuButton');
  const backups = setupBoardBackup({ context, api, id, handle });
  $('quickWordCloud').onclick = () => $('wordCloudButton').click();
  $('quickLottery').onclick = () => $('lotteryButton').click();
  const assistant = createAiAssistant({ context, api, refresh, id });
  const syncModelKey = setupModelKeyMenu(context, api);
  const classTools = setupClassTools({context,api,store,id,cloud:false});
  const names = FEATURE_NAMES;
  const list = $('featureSettingsList');
  for (const [group, label] of Object.entries(FEATURE_GROUPS)) {
    const section = document.createElement('section'),
      heading = document.createElement('h4');
    heading.textContent = label;
    section.className = 'settings-feature-group';
    section.append(heading);
    for (const feature of FEATURES.filter((f) => f.group === group)) {
      const row = document.createElement('div');
      row.className = 'setting-row';
      row.innerHTML =
        '<span class="setting-icon" aria-hidden="true"></span><div><strong></strong><p></p></div><button class="setting-switch" type="button" role="switch" aria-checked="true"><span class="setting-value" aria-hidden="true">開啟</span><span class="setting-track" aria-hidden="true"></span></button>';
      row.querySelector('.setting-icon').textContent = feature.icon;
      const title = row.querySelector('strong'),
        hint = row.querySelector('p'),
        button = row.querySelector('button');
      title.id = 'settingLabel-' + feature.key;
      title.textContent = feature.label;
      hint.id = 'settingHint-' + feature.key;
      hint.textContent = feature.hint;
      button.id = feature.id || feature.key + 'Toggle';
      button.dataset.setting = feature.key;
      button.setAttribute('aria-labelledby', title.id);
      button.setAttribute('aria-describedby', hint.id);
      row.onclick = (e) => {
        if (!e.target.closest('button') && !button.disabled) button.click();
      };
      section.append(row);
    }
    list.append(section);
  }
  let page = null;
  function showPage(value) {
    const teacher = context().board?.role === 'teacher' && !document.body.dataset.embed;
    page = !teacher && ['appearance', 'classroom', 'schedule'].includes(value) ? 'tools' : value;
    dialog.querySelectorAll('[data-settings-page]').forEach((b) => {
      b.hidden = b.hasAttribute('data-teacher-page') && !teacher;
      b.setAttribute('aria-current', String(b.dataset.settingsPage === page));
    });
    dialog
      .querySelectorAll('[data-settings-panel]')
      .forEach((p) => (p.hidden = p.dataset.settingsPanel !== page));
    $('drawerTitle').textContent = '功能與設定';
  }
  for (const b of dialog.querySelectorAll('[data-settings-page]'))
    b.onclick = () => {
      showPage(b.dataset.settingsPage);
      dialog.querySelector('.drawer-body').scrollTop = 0;
    };
  let busy = false,
    pending = null,
    sub = null,
    generation = 0,
    message = '';
  const storageKey = (s) => 'mypad:setting:' + s;
  function sync() {
    const { identity, board } = context(),
      embed = !!document.body.dataset.embed,
      teacher = !embed && board?.role === 'teacher';
    launcher.hidden = !identity;
    const active = !!identity && !!board && !board.deleted && !embed;
    $('quickWordCloud').hidden = !active || board.settings?.wordCloud === false;
    $('quickLottery').hidden = !active || !teacher || board.settings?.lottery === false;
    backups.sync(active && teacher && !board.studentView);
    showAccountIdentity($('drawerAccountName'), $('drawerAccountEmail'), identity);
    $('drawerDisplayName').hidden = !identity || embed || !!board?.studentView;
    $('drawerBoardActions').hidden = !board || embed;
    $('menuSettings').hidden = !teacher;
    $('ownerBar').hidden = !teacher;
    $('menuAddSection').hidden = !teacher;
    $('aiAssistantButton').hidden = !teacher;
    syncModelKey();
    classTools();
    if (!teacher || board.deleted || board.studentView) {
      assistant.reset();
      forgetModelKey();
    }
    $('menuNewPost').hidden = !board?.sections?.some(s => groupAllowsPosting(board, s));
    $('menuNewPost').disabled =
      !!board?.studentView ||
      !board ||
      (board.locked && !teacher) ||
      !board.sections?.some((s) => mayPostToSection(board, s.id));
    if (sub !== identity?.sub) {
      sub = identity?.sub;
      try {
        pending = JSON.parse(store.get(storageKey(sub)) || 'null');
      } catch {
        pending = null;
      }
      message = pending ? '上次設定尚未確認，請按「確認／重試設定」。' : '';
    }
    for (const [key, label] of Object.entries(names)) {
      const button = dialog.querySelector('[data-setting="' + key + '"]'),
        enabled =
          board?.settings?.[key] ??
          (key === 'posting'
            ? !board?.locked
            : key === 'moderation'
              ? board?.moderationRequired !== false
              : key !== 'sketchBoard');
      button.setAttribute('aria-checked', String(enabled));
      button.querySelector('.setting-value').textContent = enabled ? '開啟' : '關閉';
      button.disabled = busy || !!pending || !teacher ||
        (key === 'sketchBoard' && !board?.isBoardOwner);
    }
    $('settingRetry').hidden = !pending || busy;
    $('settingStatus').textContent = message;
    const paused = FEATURES.filter(
      (f) => f.key !== 'moderation' && board?.settings?.[f.key] === false,
    ).map((f) => f.label);
    $('interactionStatus').textContent = paused.length ? '已暫停：' + paused.join('、') : '';
    $('studentFeatureStatus').hidden = teacher || !board || embed;
    $('studentFeatureStatus').textContent =
      '全班功能由老師設定。' +
      (paused.length
        ? '目前暫停：' + paused.join('、') + '。原有紀錄仍可查看。'
        : '目前各項互動功能皆已開放。');
    $('lotteryButton').disabled = board?.settings?.lottery === false;
    showPage(page || (teacher ? 'features' : 'tools'));
  }
  function close() {
    dialog.close();
  }
  async function commit() {
    // 設定保存期間可能已換到另一個看板。收到回覆時須確認仍屬原工作階段，再刷新開關。
    if (busy || !pending || context().board?.role !== 'teacher') return;
    const input = pending,
      { token, identity } = context(),
      epoch = ++generation;
    busy = true;
    message = '正在保存「' + names[input.key] + '」設定…';
    sync();
    const current = () =>
      epoch === generation && token === context().token && identity.sub === context().identity?.sub;
    try {
      const r = await api('setBoardSetting', token, input);
      if (!current()) return;
      if (!r.saved) throw { message: '尚未確認保存。' };
      store.remove(storageKey(sub));
      pending = null;
      message =
        '已保存：' + names[input.key] + (r.board.settings[input.key] ? '開啟' : '關閉') + '。';
      apply(r.board);
      tell(message);
    } catch (e) {
      if (!current()) return;
      if (
        [
          'INVALID_INPUT',
          'FORBIDDEN',
          'SETTINGS_CONFLICT',
          'OPERATION_CONFLICT',
          'PROTOTYPE_LIMIT',
        ].includes(e.code)
      ) {
        store.remove(storageKey(sub));
        pending = null;
        message = e.message;
        await refresh();
      } else message = (e.message || '連線中斷，尚未確認保存。') + ' 請按「確認／重試設定」。';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (epoch === generation) {
        busy = false;
        sync();
      }
    }
  }
  for (const button of dialog.querySelectorAll('[data-setting]'))
    button.onclick = () => {
      const { board } = context(),
        key = button.dataset.setting;
      if (busy || pending || board?.role !== 'teacher') return;
      if (key === 'sketchBoard' && !board.isBoardOwner) return;
      pending = {
        key,
        enabled: !board.settings[key],
        baseRevision: board.settingRevisions[key],
        operationId: id(),
      };
      store.set(storageKey(sub), JSON.stringify(pending));
      commit();
    };
  launcher.onclick = () => {
    sync();
    dialog.showModal();
    launcher.setAttribute('aria-expanded', 'true');
    $('closeDrawer').focus();
  };
  $('closeDrawer').onclick = close;
  dialog.addEventListener('close', () => {
    flushAppearance();
    launcher.setAttribute('aria-expanded', 'false');
  });
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      close();
  });
  const routes = new Set([
    'classAccessButton',
    'shareButton',
    'wordCloudButton',
    'peerReviewButton',
    'menuNewPost',
    'menuAddSection',
    'aiAssistantButton',
    'sectionVisibilityButton',
    'lotteryButton',
    'trashButton',
    'sectionArchiveButton',
    'myBoardsButton',
    'retryCopyButton',
    'refreshButton',
    'exportButton',
    'driveLink',
    'logoutButton',
  ]);
  dialog.addEventListener(
    'click',
    (e) => {
      const action = e.target.closest('button,a');
      if (action && !action.disabled && routes.has(action.id)) close();
    },
    true,
  );
  $('sectionJump').addEventListener('change', close);
  $('menuNewPost').onclick = newPost;
  $('menuAddSection').onclick = addSection;
  $('aiAssistantButton').onclick = assistant.open;
  $('settingRetry').onclick = commit;
  return {
    sync,
    hasUnsaved: assistant.hasUnsaved,
    reset() {
      classTools(true);
      assistant.reset();
      forgetModelKey();
      $('quickWordCloud').hidden = $('quickLottery').hidden = true;
      backups.sync(false);
      generation++;
      busy = false;
      pending = null;
      sub = null;
      message = '';
      close();
      launcher.hidden = true;
    },
  };
}
