/**
 * 【繁體中文註解版】同儕互評的教師指派與學生填答
 * 教師建立活動、選作品及參與者，學生只顯示自己的任務與可見回饋。
 * 回饋包含優點、問題及建議，成功保存後更新任務版本；截止後保留閱讀，禁止新送出或修改。
 * 活動開關與全班功能開關分開綁定；本次功能修正與驗證範圍見 docs/FUNCTIONAL-REVIEW-2026-12-07.md。
 */
import { syncActivityClock, activityNow, windowState, windowLabel } from './activity-time.js';
import { formatContentTime } from './content-time.js';
import { csv } from './share-data.js';

// Private views are loaded only while this dialog is open. Drafts keep their
// original revision, so polling never overwrites typing or another group edit.
/**
 * setupPeerReview — 教師建立活動、選作品及參與者，學生只顯示自己的任務與可見回饋。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupPeerReview({ api, context, id, store, apply, handle, openPost }) {
  const $ = (key) => document.getElementById(key),
    dialog = $('peerReviewDialog');
  let data = null,
    busy = false,
    loading = false,
    generation = 0,
    activityId = '',
    taskId = '',
    pending = null,
    owner = '',
    lastAttempt = 0;
  const drafts = new Map(),
    selectedPeople = new Set(),
    selectedPosts = new Set();
  const el = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const teacher = () => context().board?.role === 'teacher' && !context().board?.studentView;
  const allowed = () => !!context().identity && !!context().board && !context().board.deleted;
  const prefix = () => 'mypad:peer-review:' + context().identity?.sub + ':';
  const status = (message) => {
    $('peerReviewStatus').textContent = message;
  };
  const activity = () => data?.activities.find((a) => a.id === activityId);
  const received = () => $('peerReviewView').value === 'received';
  const tasks = () => activity()?.[received() ? 'received' : 'tasks'] || [];
  const task = () => tasks().find((t) => t.id === taskId);
  const draftKey = () => activityId + ':' + taskId;
  function read(key) {
    try {
      return JSON.parse(store.get(prefix() + key) || 'null');
    } catch {
      return null;
    }
  }
  function rememberPending() {
    if (pending) store.set(prefix() + 'pending', JSON.stringify(pending));
    else store.remove(prefix() + 'pending');
  }
  const restored = new WeakSet();
  function getDraft() {
    const key = draftKey();
    if (!drafts.has(key)) {
      const saved = read('draft:' + key);
      if (saved) drafts.set(key, saved);
    }
    return drafts.get(key);
  }
  function controls() {
    dialog
      .querySelectorAll('button,input,select,textarea')
      .forEach((e) => (e.disabled = busy || !!pending));
    $('peerReviewClose').disabled = busy;
    $('peerReviewRetry').hidden = !pending;
    $('peerReviewRetry').disabled = busy;
    dialog.querySelectorAll('input[data-empty="true"]').forEach((e) => (e.disabled = true));
    $('peerReviewCreateSubmit').disabled =
      busy || !!pending || !data?.enabled || !selectedPeople.size || !selectedPosts.size;
    const t = task(),
      draft = getDraft(),
      stale = draft && t && draft.baseRevision !== t.revision;
    for (const key of ['Strengths', 'Questions', 'Suggestions']) {
      const field = $('peerReview' + key);
      field.disabled = busy || !!pending;
      field.readOnly = !t?.canSubmit || received() || !!stale;
    }
    $('peerReviewSubmit').disabled = busy || !!pending || !t?.canSubmit || received() || !!stale;
    $('peerReviewFresh').hidden = !draft;
    $('peerReviewFresh').disabled = busy || !!pending;
    $('peerReviewOpenPost').disabled = busy || !t?.available;
    // 活動開關與齒輪中的全班功能開關使用不同 ID，避免事件及按鈕內容互相覆寫。
    $('peerReviewActivityToggle').disabled = busy || !!pending || !activity();
  }
  function paintCandidates() {
    if (!teacher() || !data?.roster) return;
    const group = $('peerReviewMode').value === 'group',
      search = $('peerReviewSearch').value.trim().toLowerCase();
    const people = group
      ? data.roster.groups.map((g) => ({
          id: g.id,
          name: g.name,
          detail: data.roster.students.filter((s) => s.groupId === g.id).length + ' 位學生',
          empty: !data.roster.students.some((s) => s.groupId === g.id),
        }))
      : data.roster.students.map((s) => ({ id: s.key, name: s.name + (s.groupName ? '（' + s.groupName + '）' : ''), detail: s.email }));
    const box = $('peerReviewPeople');
    box.replaceChildren();
    for (const p of people.filter(
      (p) => !search || (p.name + ' ' + p.detail).toLowerCase().includes(search),
    )) {
      const row = el('label'),
        check = el('input');
      check.type = 'checkbox';
      check.value = p.id;
      check.checked = selectedPeople.has(p.id);
      check.dataset.empty = String(!!p.empty);
      check.onchange = () => {
        check.checked ? selectedPeople.add(p.id) : selectedPeople.delete(p.id);
        selection();
        controls();
      };
      const info = el('span');
      info.append(el('strong', p.name), el('small', p.detail));
      row.append(check, info);
      box.append(row);
    }
    if (!people.length)
      box.append(
        el(
          'p',
          group
            ? '請先到「班級管理 → 學生分組」建立組別。'
            : '請先匯入 Classroom 名單，或讓學生加入看板。',
          'hint',
        ),
      );
    const posts = $('peerReviewPosts');
    posts.replaceChildren();
    for (const p of data.posts) {
      const row = el('label'),
        check = el('input');
      check.type = 'checkbox';
      check.value = p.id;
      check.checked = selectedPosts.has(p.id);
      check.onchange = () => {
        check.checked ? selectedPosts.add(p.id) : selectedPosts.delete(p.id);
        selection();
        controls();
      };
      const info = el('span');
      info.append(
        el('strong', p.title),
        el('small', p.sectionName + ' · ' + (p.authorName || '作者')),
      );
      row.append(check, info);
      posts.append(row);
    }
    if (!data.posts.length)
      posts.append(el('p', '尚無已發布作品。請先張貼作品，或核准待審貼文。', 'hint'));
    selection();
    controls();
  }
  function selection() {
    $('peerReviewSelection').textContent =
      '已選 ' +
      selectedPeople.size +
      ($('peerReviewMode').value === 'group' ? ' 組' : ' 人') +
      ' × ' +
      selectedPosts.size +
      ' 件作品；每人／組評論所有勾選作品，自動略過自己或組員作品。';
  }
  function paintDetail() {
    const t = task(),
      a = activity();
    $('peerReviewDetail').hidden = !t;
    $('peerReviewEmpty').hidden = !!t;
    if (!t) {
      controls();
      return;
    }
    $('peerReviewWorkTitle').textContent = t.postTitle;
    $('peerReviewReviewer').textContent = '互評者：' + t.assigneeName;
    const draft = !teacher() && !received() ? getDraft() : null,
      feedback = draft || t.feedback || {};
    for (const [suffix, key] of [
      ['Strengths', 'strengths'],
      ['Questions', 'questions'],
      ['Suggestions', 'suggestions'],
    ]) {
      const field = $('peerReview' + suffix),
        value = feedback[key] || '';
      if (field.value !== value) field.value = value;
    }
    $('peerReviewTime').textContent = t.submittedAt
      ? '首次送出：' +
        formatContentTime(t.submittedAt) +
        '　更新：' +
        formatContentTime(t.updatedAt) +
        (t.lastEditorName ? ' · ' + t.lastEditorName : '')
      : '尚未送出';
    $('peerReviewSubmit').hidden = teacher() || received();
    $('peerReviewSubmit').textContent = t.feedback ? '儲存修改' : '送出互評';
    $('peerReviewDraftHint').textContent =
      draft && draft.baseRevision !== t.revision
        ? '此份回饋已有更新。您的草稿仍保留，請先複製需要的文字，再按「載入最新回饋」重新編輯。'
        : draft
          ? '本機草稿尚未送出。'
          : !data.enabled
            ? '老師已暫停互評，原有回饋仍保留。'
            : !a.open
              ? '活動已結束，回饋為唯讀。'
              : !t.available
                ? '作品目前無法開啟，暫停填寫。'
                : received()
                  ? '這是同學給您的回饋。'
                  : a.mode === 'group'
                    ? '組員共同填寫這一份回饋；送出前會檢查是否已由其他組員更新。'
                    : '';
    controls();
  }
  function paintTasks() {
    const a = activity();
    if (a)
      for (const t of [...a.tasks, ...a.received])
        t.canSubmit =
          (t.canParticipate ?? t.canSubmit) && windowState(a.timeWindow, activityNow()).open;
    const rows = tasks(),
      filter = $('peerReviewFilter').value;
    const filtered = rows.filter(
      (t) => filter === 'all' || (filter === 'done' ? !!t.feedback : !t.feedback),
    );
    if (!filtered.some((t) => t.id === taskId)) taskId = filtered[0]?.id || '';
    $('peerReviewInstructions').textContent = a?.instructions || '';
    $('peerReviewProgress').textContent = a
      ? (received()
          ? '收到 ' + rows.length + ' 份回饋'
          : rows.filter((t) => t.feedback).length + ' / ' + rows.length + ' 份已完成') +
        ' · ' +
        (data.enabled && a.open
          ? a.timeWindow?.configured
            ? windowLabel(a.timeWindow, activityNow())
            : '開放填寫'
          : '暫停填寫')
      : '';
    $('peerReviewActivityToggle').textContent = a?.open ? '結束本次互評' : '重新開放互評';
    const list = $('peerReviewTasks');
    list.replaceChildren();
    for (const t of filtered) {
      const button = el('button', undefined, 'peer-review-task');
      button.type = 'button';
      button.dataset.task = t.id;
      button.setAttribute('aria-current', String(t.id === taskId));
      button.append(
        el('strong', t.postTitle),
        el('span', t.assigneeName + ' · ' + (t.feedback ? '已完成' : '待完成')),
      );
      button.onclick = () => {
        taskId = t.id;
        paintTasks();
      };
      list.append(button);
    }
    if (!filtered.length)
      list.append(el('p', received() ? '尚未收到可查看的回饋。' : '沒有符合的互評任務。', 'hint'));
    $('peerReviewEmpty').textContent = teacher()
      ? '建立活動後，在左側選擇任務查看回饋。'
      : '老師指派後，請在左側選擇作品填寫回饋。';
    paintDetail();
  }
  function paint() {
    const options = $('peerReviewActivity');
    options.replaceChildren();
    for (const a of data.activities) {
      const o = el('option', a.title);
      o.value = a.id;
      options.append(o);
    }
    if (!data.activities.some((a) => a.id === activityId))
      activityId = data.activities.at(-1)?.id || '';
    options.value = activityId;
    $('peerReviewCreate').hidden = !teacher();
    $('peerReviewTeacherActions').hidden = !teacher();
    $('peerReviewView').hidden = teacher();
    if (teacher()) $('peerReviewView').value = 'tasks';
    paintCandidates();
    paintTasks();
  }
  async function load(quiet = false) {
    if (busy || loading || pending || !allowed()) return;
    const run = ++generation,
      token = context().token;
    loading = true;
    if (!quiet) busy = true;
    lastAttempt = Date.now();
    controls();
    if (!quiet) status('正在載入互評任務…');
    try {
      const result = await api('getPeerReviews', token);
      if (run !== generation || token !== context().token) return;
      data = result;
      syncActivityClock(result.serverNow);
      paint();
      if (!quiet)
        status(
          data.enabled
            ? '回饋僅限教師、互評者及活動允許的作品作者查看。'
            : '老師已關閉互評功能；既有回饋仍可查看。',
        );
    } catch (e) {
      if (run === generation) {
        status(e.message || '載入失敗，請重試。');
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    } finally {
      if (run === generation) {
        busy = false;
        loading = false;
        controls();
      }
    }
  }
  const definitive = new Set([
    'FORBIDDEN',
    'JOIN_REQUIRED',
    'MEMBER_REMOVED',
    'INVALID_INPUT',
    'INVALID_STUDENT',
    'POST_NOT_FOUND',
    'REVIEW_EMPTY',
    'REVIEW_LIMIT',
    'REVIEW_CONFLICT',
    'REVIEW_CLOSED',
    'REVIEW_NOT_FOUND',
    'ACTIVITY_TIME_CLOSED',
    'FEATURE_DISABLED',
    'PROTOTYPE_LIMIT',
    'OPERATION_CONFLICT',
  ]);
  async function commit() {
    // 互評草稿以活動和任務區分。必須收到同一次登入的保存確認，才能清掉該任務的記憶體與瀏覽器草稿。
    if (busy || !pending || !allowed()) return;
    const run = ++generation,
      token = context().token,
      request = pending;
    loading = false;
    busy = true;
    controls();
    status('正在保存互評…');
    try {
      const result = await api(request.method, token, request.input);
      if (run !== generation || token !== context().token) return;
      if (!result.saved) throw Error('尚未確認保存，請重試。');
      if (request.method === 'submitPeerReview') {
        const key = request.input.activityId + ':' + request.input.taskId;
        drafts.delete(key);
        store.remove(prefix() + 'draft:' + key);
      }
      pending = null;
      rememberPending();
      data = result.state;
      activityId = result.activityId || activityId;
      if (request.method === 'createPeerReview') {
        $('peerReviewCreate').open = false;
        selectedPeople.clear();
        selectedPosts.clear();
        taskId = '';
      }
      apply(result.board);
      paint();
      status(
        request.method === 'createPeerReview'
          ? '互評已建立，學生可從齒輪功能表開啟自己的任務。'
          : '已保存至看板。',
      );
    } catch (e) {
      if (run !== generation) return;
      if (definitive.has(e.code)) {
        pending = null;
        rememberPending();
      }
      status((e.message || '連線中斷。') + (pending ? ' 請按「確認／重試」，不會重複送出。' : ''));
      if (e.code === 'LOGIN_REQUIRED') handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        loading = false;
        controls();
      }
    }
  }
  function mutate(method, input) {
    if (busy || pending) return;
    pending = { method, input: { ...input, operationId: id() } };
    rememberPending();
    commit();
  }
  async function open() {
    if (!allowed()) return;
    sync();
    $('peerReviewCreate').hidden = !teacher();
    $('peerReviewTeacherActions').hidden = !teacher();
    $('functionDrawer').close();
    dialog.showModal();
    if (pending) {
      status('上次保存尚未確認，請按「確認／重試」。');
      controls();
    } else await load();
  }
  function reset() {
    generation++;
    busy = false;
    loading = false;
    data = null;
    pending = null;
    owner = '';
    activityId = '';
    taskId = '';
    drafts.clear();
    selectedPeople.clear();
    selectedPosts.clear();
    dialog.close();
    $('peerReviewButton').hidden = true;
    // Clear teacher-only DOM on account/view changes, including failed next loads.
    for (const key of [
      'peerReviewPeople',
      'peerReviewPosts',
      'peerReviewTasks',
      'peerReviewActivity',
      'peerReviewWorkTitle',
      'peerReviewReviewer',
      'peerReviewTime',
      'peerReviewInstructions',
      'peerReviewProgress',
      'peerReviewStatus',
    ])
      $(key).replaceChildren();
    $('peerReviewCreateForm').reset();
    $('peerReviewFeedbackForm').reset();
    $('peerReviewCreate').open = false;
    $('peerReviewCreate').hidden = true;
    $('peerReviewTeacherActions').hidden = true;
    $('peerReviewDetail').hidden = true;
  }
  function sync() {
    // 授課教師和學生使用同一個對話框。登入身分、角色或活動權限改變時，要重算入口和目前可讀取的任務。
    $('peerReviewButton').hidden = !allowed() || !!document.body.dataset.embed;
    $('peerReviewButtonLabel').textContent = teacher() ? '指定同儕互評' : '我的互評與回饋';
    if (!allowed()) {
      if (dialog.open) reset();
      return;
    }
    const next =
      context().identity.sub +
      ':' +
      String(teacher()) +
      ':' +
      String(!!context().board.studentView);
    if (next !== owner) {
      if (owner) reset();
      owner = next;
      pending = context().board.studentView ? null : read('pending');
    }
    $('peerReviewButton').hidden = !!document.body.dataset.embed;
    if (dialog.open && data && !busy && !pending) paintTasks();
    if (
      dialog.open &&
      !busy &&
      !pending &&
      data?.boardVersion !== context().board.version &&
      Date.now() - lastAttempt > 3000
    )
      load(true);
  }
  $('peerReviewButton').onclick = open;
  $('peerReviewClose').onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $('peerReviewReload').onclick = () => load();
  $('peerReviewRetry').onclick = commit;
  $('peerReviewActivity').onchange = () => {
    activityId = $('peerReviewActivity').value;
    taskId = '';
    paintTasks();
  };
  $('peerReviewFilter').onchange = paintTasks;
  $('peerReviewView').onchange = () => {
    taskId = '';
    paintTasks();
  };
  $('peerReviewMode').onchange = () => {
    selectedPeople.clear();
    paintCandidates();
  };
  $('peerReviewSearch').oninput = paintCandidates;
  $('peerReviewSelectAll').onclick = () => {
    const checks = [...$('peerReviewPeople').querySelectorAll('input')].filter(
        (c) => c.dataset.empty !== 'true',
      ),
      all = checks.every((c) => selectedPeople.has(c.value));
    for (const c of checks) all ? selectedPeople.delete(c.value) : selectedPeople.add(c.value);
    paintCandidates();
  };
  $('peerReviewCreateForm').onsubmit = (e) => {
    e.preventDefault();
    mutate('createPeerReview', {
      title: $('peerReviewTitle').value,
      instructions: $('peerReviewDirections').value,
      mode: $('peerReviewMode').value,
      shareWithAuthor: $('peerReviewShareAuthor').checked,
      assigneeIds: [...selectedPeople],
      postIds: [...selectedPosts],
    });
  };
  $('peerReviewActivityToggle').onclick = () => {
    const a = activity();
    if (a)
      mutate('setPeerReviewOpen', { activityId: a.id, baseRevision: a.revision, open: !a.open });
  };
  for (const suffix of ['Strengths', 'Questions', 'Suggestions'])
    $('peerReview' + suffix).oninput = () => {
      const t = task();
      if (!t?.canSubmit || received()) return;
      const draft = {
        baseRevision: getDraft()?.baseRevision ?? t.revision,
        strengths: $('peerReviewStrengths').value,
        questions: $('peerReviewQuestions').value,
        suggestions: $('peerReviewSuggestions').value,
      };
      if (['strengths', 'questions', 'suggestions'].every(k => draft[k] === (t.feedback?.[k] || '')))
        restored.add(draft);
      drafts.set(draftKey(), draft);
      store.set(prefix() + 'draft:' + draftKey(), JSON.stringify(draft));
      $('peerReviewDraftHint').textContent = '本機草稿尚未送出。';
      controls();
    };
  $('peerReviewFeedbackForm').onsubmit = (e) => {
    e.preventDefault();
    const t = task();
    if (!t?.canSubmit || received()) return;
    mutate('submitPeerReview', {
      activityId,
      taskId,
      baseRevision: getDraft()?.baseRevision ?? t.revision,
      strengths: $('peerReviewStrengths').value,
      questions: $('peerReviewQuestions').value,
      suggestions: $('peerReviewSuggestions').value,
    });
  };
  $('peerReviewFresh').onclick = () => {
    if (!confirm('捨棄這份本機草稿，載入已保存的最新回饋？')) return;
    drafts.delete(draftKey());
    store.remove(prefix() + 'draft:' + draftKey());
    paintDetail();
  };
  $('peerReviewOpenPost').onclick = () => {
    const post = context().board.posts.find((p) => p.id === task()?.postId);
    if (!post) {
      status('作品尚未同步，請先重新整理看板。');
      return;
    }
    dialog.close();
    openPost(post);
  };
  $('peerReviewExport').onclick = () => {
    if (!teacher() || !activity()) return;
    const a = activity(),
      rows = [['活動', '作品', '互評者', '狀態', '優點', '問題', '建議', '首次送出', '最後更新']];
    for (const t of a.tasks)
      rows.push([
        a.title,
        t.postTitle,
        t.assigneeName,
        t.feedback ? '已完成' : '待完成',
        t.feedback?.strengths,
        t.feedback?.questions,
        t.feedback?.suggestions,
        t.submittedAt ? formatContentTime(t.submittedAt) : '',
        t.updatedAt ? formatContentTime(t.updatedAt) : '',
      ]);
    const url = URL.createObjectURL(new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' })),
      link = el('a');
    link.href = url;
    link.download = 'MyPad-同儕互評.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return {
    hasUnsaved: () => !!pending || [...drafts.values()].some(d => !restored.has(d)),
    sync, reset, open };
}
