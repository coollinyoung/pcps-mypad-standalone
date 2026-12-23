/**
 * 【繁體中文註解版】教師與學生共用的多課程看板首頁
 * 呈現看板總數、課程卡片、搜尋、分類、新增及刪除還原入口。帳號資訊與課程名稱以文字節點輸出。
 * 身分切換會遞增操作代次，拒絕舊請求回寫；背景只在卡片接近可見區時經成員權限驗證後讀取，不公開本機檔案。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { filterTeacherBoards } from './teacher-home.js';
import { backgroundStyle } from './backgrounds.js';
import { setupBoardDeletion } from './board-delete-client.js';
import { classCodeText } from './class-code.js';

/**
 * 師生共用首頁與課程卡片。每次開啟重新向伺服器取得權限過濾後的清單。
 * 離開、登出或切換帳號會增加 generation，舊回應不能重新顯示私人資料。
 * 自訂背景延後載入，最多同時兩張；只傳看板及公開附件識別碼。
 */
/**
 * setupTeacherHome — 由主控制器注入身分、API 與既有刪除還原流程；集中管理首頁生命週期及非同步請求代次。
 */
export function setupTeacherHome({
  api,
  context,
  id,
  photos = {},
  deletion: sharedDeletion,
  onVisibility,
  onIdentity,
  onCreate,
  onJoined,
  onLogout,
  onReady = () => {},
  handle,
}) {
  const $ = (n) => document.getElementById(n),
    panel = $('teacherHome');
  let clearing = false;
  let active = false,
    authorized = false,
    canCreate = false,
    joining = false,
    generation = 0,
    boards = [],
    filter = 'all',
    sourceBoardId = '',
    observer = null,
    queued = [],
    loading = 0;
  const current = (run, token) => active && run === generation && token === context().token;
  const allowed = () => active && authorized && canCreate && !context().board?.studentView;
  const deletion =
    sharedDeletion ||
    setupBoardDeletion({ api, context, id, canManage: allowed, handle, onDone: () => open() });
  const node = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  function visibility(value) {
    active = value;
    panel.hidden = !value;
    document.body.classList.toggle('teacher-home', value);
    onVisibility(value);
  }
  function clearImages() {
    observer?.disconnect();
    observer = null;
    queued = [];
  }
  function pump() {
    // 多個看板封面分批載入。離開首頁後的舊回應不能覆蓋新開啟的課程或其他帳號的首頁。
    while (loading < 2 && queued.length) {
      const { cover, b, run, token } = queued.shift();
      if (!current(run, token) || !cover.isConnected) continue;
      loading++;
      api('getBoardCardBackground', token, b.id, b.appearance.background.id)
        .then((r) => {
          if (
            !current(run, token) ||
            !cover.isConnected ||
            !['image/png', 'image/jpeg', 'image/webp'].includes(r.mime) ||
            !/^[-A-Za-z0-9+/=]+$/.test(r.base64 || '')
          )
            return;
          Object.assign(
            cover.style,
            backgroundStyle({ type: 'upload' }, photos, 'data:' + r.mime + ';base64,' + r.base64),
            { backgroundAttachment: 'scroll' },
          );
        })
        .catch(() => {
          /* 封面失敗不影響課程開啟；不把快取當成保存結果。 */
        })
        .finally(() => {
          loading--;
          pump();
        });
    }
  }
  function decorateCover(cover, b) {
    Object.assign(cover.style, backgroundStyle(b.appearance?.theme, photos), {
      backgroundAttachment: 'scroll',
    });
    if (!b.deleted && b.appearance?.background && typeof IntersectionObserver === 'function') {
      if (!observer)
        observer = new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (!e.isIntersecting) continue;
              observer.unobserve(e.target);
              queued.push(e.target.homeBackground);
              pump();
            }
          },
          { rootMargin: '100px' },
        );
      cover.homeBackground = { cover, b, run: generation, token: context().token };
      observer.observe(cover);
    }
  }
  function render() {
    clearImages();
    const items = filterTeacherBoards(boards, {
      filter,
      query: $('homeSearch').value,
      sort: $('homeSort').value,
    });
    const live = boards.filter((b) => !b.deleted),
      owned = live.filter((b) => b.isOwner);
    $('homeTotal').textContent = String(live.length);
    for (const [key, count] of Object.entries({
      all: live.length,
      owned: owned.length,
      shared: live.filter(b => b.canManage && !b.isOwner).length,
      joined: live.filter(b => b.role === 'student').length,
      trash: boards.length - live.length,
    })) {
      const button = panel.querySelector('[data-home-filter="' + key + '"]');
      button.querySelector('span').textContent = count;
      button.setAttribute('aria-pressed', String(filter === key));
      button.hidden = !canCreate && ['owned', 'shared', 'trash'].includes(key);
    }
    $('homeHeading').textContent = {
      all: '我的看板',
      owned: '我擁有的看板',
      shared: '協同教學',
      joined: '我參加的看板',
      trash: '已刪除看板',
    }[filter];
    const empty = $('emptyBoardTrash');
    if (empty) {
      const mine = boards.filter(b => b.deleted && b.isOwner);
      empty.hidden = filter !== 'trash' || !allowed();
      const searching = !!$('homeSearch').value.trim();
      empty.disabled = clearing || !mine.length || searching;
      empty.textContent = searching ? '請先清除搜尋條件' : '清空回收桶（' + mine.length + '）';
      empty.onclick = async () => {
        if (!allowed() || clearing || deletion.busy || empty.disabled || empty.hidden) return;
        const run = generation, token = context().token;
        const items = mine.map(b => [b.id, b.revision, b.title]);
        clearing = true;
        empty.disabled = true;
        try {
          if (!await confirmPurge('將永久刪除您擁有的 ' + items.length +
            ' 個已刪除看板，以及其中所有人的貼文和專用教材。協同管理的看板會保留。')) return;
          if (!current(run, token) || !allowed() || filter !== 'trash') return;
          const result = await api('emptyBoardTrash', token, { operationId: id(), items });
          if (!current(run, token)) return;
          if (!result.saved) throw Error('尚未確認清空結果，請重新整理。');
          if (await open()) $('homeStatus').textContent = trashResult(result, '個看板');
        } catch (e) {
          if (current(run, token)) $('homeStatus').textContent = e.message || '請重新整理後確認回收桶。';
        } finally {
          clearing = false;
          if (active && authorized) render();
        }
      };
    }

    $('homeResults').textContent = items.length + ' 個看板';
    $('homeGrid').replaceChildren();
    if (allowed() && filter !== 'trash' && !$('homeSearch').value.trim()) {
      const add = node('button', 'home-create-card');
      add.type = 'button';
      add.append(
        node('span', 'home-create-plus', '＋'),
        node('strong', '', '建立空白看板'),
        node('small', '', '為新的課程準備一面共學牆'),
      );
      add.onclick = () => {
        if (allowed()) onCreate();
      };
      $('homeGrid').append(add);
    }
    for (const b of items) {
      const card = node('article', 'home-card'),
        link = node(b.deleted ? 'div' : 'a', 'home-card-open');
      if (!b.deleted) {
        link.href = b.url;
        link.target = '_top';
        link.setAttribute('aria-label', '開啟看板：' + b.title);
      }
      const cover = node('div', 'home-card-cover');
      decorateCover(cover, b);
      cover.append(node('span', 'home-card-role', b.isOwner ? '我擁有的' : b.canManage ? '協同教師' : '已加入'));
      const mini = node('div', 'home-card-mini');
      for (let i = 0; i < 3; i++) {
        const col = node('div');
        col.append(node('i'), node('i'), node('i'));
        mini.append(col);
      }
      mini.setAttribute('aria-hidden', 'true');
      cover.append(mini);
      const info = node('div', 'home-card-info');
      info.append(
        node('h3', '', b.title),
        node('p', 'home-card-description', b.description || '讓每一個想法，都有位置。'),
      );
      info.append(
        node(
          'p',
          'home-card-counts',
          (b.sectionCount || 0) + ' 個欄位 · ' + (b.postCount || 0) + ' 篇貼文',
        ),
      );
      link.append(cover, info);
      card.append(link);
      const actions = node('div', 'home-card-actions');
      actions.append(
        node(
          'span',
          'home-card-date',
          b.createdAt && Number.isFinite(Date.parse(b.createdAt))
            ? '建立於 ' +
                new Date(b.createdAt).toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' })
            : '',
        ),
      );
      // 同一帳號在不同看板的角色可能不同，管理按鈕必須逐張判斷。
      if (b.canManage) deletion.decorate(actions, b);
      card.append(actions);
      $('homeGrid').append(card);
    }
    $('homeEmpty').hidden = items.length > 0;
    $('homeEmpty').textContent = $('homeSearch').value.trim()
      ? '沒有符合搜尋條件的看板。'
      : filter === 'trash'
        ? '沒有已刪除的看板。'
        : filter === 'shared'
          ? '目前沒有協同教學的看板。'
          : filter === 'joined' || !canCreate
            ? '尚未加入看板。按「加入看板」，輸入老師提供的班級代碼。'
            : '從「建立空白看板」開始準備下一堂課。';
  }
  async function open() {
    if (!context().token || context().board?.studentView || document.body.dataset.embed)
      return false;
    const token = context().token,
      run = ++generation;
    authorized = false;
    canCreate = false;
    boards = [];
    clearImages();
    deletion.reset();
    visibility(true);
    if ($('emptyBoardTrash')) $('emptyBoardTrash').hidden = true;
    $('homeGrid').replaceChildren();
    $('homeEmpty').hidden = true;
    $('homeCreate').disabled = true;
    $('homeCreate').hidden = true;
    $('homeJoin').disabled = true;
    $('homeRetry').hidden = true;
    $('homeTotal').textContent = '—';
    $('homeStatus').textContent = '正在讀取您的課程看板…';
    $('homeRefresh').disabled = true;
    try {
      const r = await api('listMyBoards', token);
      if (!current(run, token)) return false;
      boards = [...r.boards, ...(r.deletedBoards || [])];
      authorized = true;
      canCreate = r.canCreate === true;
      sourceBoardId = r.sourceBoardId ?? '';
      if (!canCreate && ['owned', 'shared', 'trash'].includes(filter)) filter = 'all';
      if (r.identity) onIdentity(r.identity);
      const identity = context().identity, profile = identity?.loginProfile || identity;
      $('homeGreeting').textContent = '您好，' + (context().identity?.displayName || profile?.name || '歡迎回來');
      $('homeEmail').textContent = identity?.googleDriveAccount?.email
        ? 'Google Drive：' + identity.googleDriveAccount.email + ' · 新北帳號登入'
        : profile?.email || '新北教育帳號登入';
      if ($('homeTeacherDrive')) $('homeTeacherDrive').hidden = !canCreate;
      $('homeCreate').disabled = false;
      $('homeCreate').hidden = !canCreate;
      $('homeJoin').disabled = false;
      $('homeStatus').textContent = '選擇一個看板進入；已加入的看板不需再次輸入班級代碼。';
      render();
      document.dispatchEvent(new document.defaultView.CustomEvent('vault-home', {detail:r}));
      void onReady(canCreate);
      return true;
    } catch (e) {
      if (!current(run, token)) return false;
      if (e.code === 'LOGIN_REQUIRED') {
        reset();
        handle(e);
        return false;
      }
      $('homeStatus').textContent = e.message || '暫時無法讀取看板，請重試。';
      $('homeRetry').hidden = false;
      return true;
    } finally {
      if (current(run, token)) $('homeRefresh').disabled = false;
    }
  }
  function reset() {
    generation++;
    authorized = false;
    canCreate = false;
    joining = false;
    $('homeJoinDialog').close();
    $('homeJoinCode').value = '';
    boards = [];
    clearImages();
    deletion.reset();
    $('homeGrid').replaceChildren();
    $('homeEmail').textContent = '';
    $('homeGreeting').textContent = '';
    $('homeSearch').value = '';
    filter = 'all';
    visibility(false);
  }
  panel.querySelectorAll('[data-home-filter]').forEach(
    (b) =>
      (b.onclick = () => {
        if (!authorized) return;
        filter = b.dataset.homeFilter;
        render();
      }),
  );
  $('homeSearch').oninput = () => {
    if (authorized) render();
  };
  $('homeSort').onchange = () => {
    if (authorized) render();
  };
  $('homeCreate').onclick = () => {
    if (allowed()) onCreate();
  };
  // 加入新看板是明確操作；首頁不會自動要求既有成員重填代碼。
  $('homeJoin').onclick = () => {
    if (!active || !authorized || joining) return;
    $('homeJoinCode').value = '';
    $('homeJoinStatus').textContent = '';
    $('homeJoinSubmit').disabled = false;
    $('homeJoinCancel').disabled = false;
    $('homeJoinDialog').showModal();
    $('homeJoinCode').focus();
  };
  $('homeJoinCode').oninput = () => {
    $('homeJoinCode').value = classCodeText($('homeJoinCode').value);
  };
  $('homeJoinCancel').onclick = () => {
    if (!joining) $('homeJoinDialog').close();
  };
  $('homeJoinDialog').oncancel = e => { if (joining) e.preventDefault(); };
  $('homeJoinForm').onsubmit = async e => {
    e.preventDefault();
    if (!active || !authorized || joining) return;
    const run = generation, token = context().token;
    joining = true;
    $('homeJoinSubmit').disabled = true;
    $('homeJoinCancel').disabled = true;
    $('homeJoinStatus').textContent = '正在加入看板…';
    try {
      const result = await api('joinByCode', token, $('homeJoinCode').value);
      if (!current(run, token)) return;
      $('homeJoinDialog').close();
      onJoined(result.url);
    } catch (e) {
      if (!current(run, token)) return;
      $('homeJoinStatus').textContent = e.message || '未能加入，請重試。';
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        joining = false;
        $('homeJoinSubmit').disabled = false;
        $('homeJoinCancel').disabled = false;
      }
    }
  };
  $('homeRefresh').onclick = () => open();
  $('homeRetry').onclick = () => open();
  $('homeLogout').onclick = onLogout;
  return {
    open,
    reset,
    get active() {
      return active;
    },
    get authorized() {
      return allowed();
    },
    get sourceBoardId() {
      return sourceBoardId;
    },
  };
}

// 使用頁內對話框，讓嵌在 Apps Script 的看板和行動裝置也能明確取消。
export function confirmPurge(message) {
  const dialog = document.createElement('dialog');
  dialog.className = 'purge-dialog';
  dialog.setAttribute('aria-label', '清空回收桶');
  const heading = document.createElement('h2'), detail = document.createElement('p');
  heading.textContent = '確定清空回收桶？';
  detail.textContent = message + '清空後無法還原。';
  const cancel = document.createElement('button'), yes = document.createElement('button');
  cancel.type = yes.type = 'button';
  cancel.className = 'secondary';
  cancel.textContent = '取消';
  cancel.autofocus = true;
  yes.className = 'danger';
  yes.textContent = '永久刪除';
  cancel.onclick = () => dialog.close('cancel');
  yes.onclick = () => dialog.close('delete');
  dialog.append(heading, detail, cancel, yes);
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'delete');
    };
    dialog.showModal();
  });
}

export function trashResult(result, unit) {
  const freed = result.bytes > 0 ? '，已釋放 ' + result.bytes.toLocaleString() + ' 位元組' : '';
  return '已永久刪除 ' + result.count + ' ' + unit + freed + '。' +
    (result.pending ? '部分檔案尚待清理，請稍後重新開啟「我的看板」。' : '');
}
