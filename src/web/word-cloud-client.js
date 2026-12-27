/**
 * 【繁體中文註解版】文字雲題目、填答、QR 與結果畫面
 * 把活動專用輪詢、老師管理視窗與學生填答串起來，依活動 revision 拒絕舊回應。
 * 清空前顯示確認；送出時帶確認當下的版本，避免把確認期間新增的答案默默刪掉。
 * 保存／重試與較寬鬆同步週期的設計，請見 docs/WORD-CLOUD-RELIABILITY.md。
 */
import { syncActivityClock, activityNow, windowState, windowLabel } from './activity-time.js';
import QRCode from 'qrcode';
import { layoutCloud, wordCloudURL } from './word-cloud-layout.js';
import { normalizeCloudWords } from './word-cloud.js';
import { createCloudPolling } from './cloud-polling.js';

// Windows 版讀取本機 SQLite；前景活動每秒檢查，隱藏分頁仍會自動降頻。
// 這是檢查間隔，實際全班延遲仍取決於教師電腦與校園網路。
export const WORD_CLOUD_SYNC_MS = 1000;
/**
 * setupWordCloud — 把活動專用輪詢、老師管理視窗與學生填答串起來，依活動 revision 拒絕舊回應。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupWordCloud({ api, context, id, store, refresh, handle, polling = {} }) {
  const $ = (name) => document.getElementById(name),
    dialog = $('wordCloudDialog'),
    fields = [1, 2, 3].map((n) => $('cloudWord' + n));
  const valid = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  let target = valid(document.body.dataset.wordcloud)
      ? document.body.dataset.wordcloud
      : store.get('mypad:cloud-target'),
    selected = null,
    current = null,
    sub = null,
    epoch = 0,
    busy = false,
    loading = false,
    pending = null,
    link = '',
    qrId = '',
    message = '',
    titlePlan = null,
    clearPlan = null;
  const canManage = () =>
    context().board?.role === 'teacher' &&
    !context().board?.studentView &&
    !document.body.dataset.embed;
  const answerOpen = () =>
    !!(current?.activityOpen ?? current?.open) &&
    featureOpen() &&
    windowState(current?.timeWindow, activityNow()).open;
  const featureOpen = () =>
    context().board?.settings?.wordCloud !== false && current?.enabled !== false;
  const allowed = (method) =>
    featureOpen() &&
    !context().board?.studentView &&
    !document.body.dataset.embed &&
    (method === 'submitWordCloud' ||
      (canManage() &&
        [
          'createWordCloud',
          'setWordCloudOpen',
          'updateWordCloudTitle',
          'clearWordCloudResults',
        ].includes(method)));
  const answersEpoch = (a) => a?.answerEpoch || 1;
  let syncFailures = 0;
  let retryTimer = null, retryFailures = 0, retryPaused = false;
  const setRetryTimer = polling.setTimer || setTimeout,
    clearRetryTimer = polling.clearTimer || clearTimeout,
    random = polling.random || Math.random;
  function stopRetry() {
    if (retryTimer !== null) clearRetryTimer(retryTimer);
    retryTimer = null;
  }
  // 固定操作編號持續確認；不會因重試次數用完而丟棄未保存的答案。
  function scheduleRetry(initial = false) {
    // 全班可能同時遇到網路中斷。每次退避加入隨機時間，避免連線恢復後所有平板在同一秒重送。
    stopRetry();
    if (!pending || busy || retryPaused || !context().token || context().board?.studentView) return;
    const delay = initial ? random() * 3000 :
      Math.min(60000, 5000 * 2 ** Math.min(retryFailures, 4)) * (0.7 + random() * 0.6);
    retryTimer = setRetryTimer(() => { retryTimer = null; void commit(); }, delay);
  }
  // Read the open activity directly: do not wait for a board RPC followed by a second RPC.
  const poll = createCloudPolling({
    run: () => load(),
    enabled: () =>
      !!(
        dialog.open &&
        selected &&
        context().token &&
        context().board &&
        !context().board.deleted &&
        !busy && !pending
      ),
    failures: () => syncFailures,
    interval: () => WORD_CLOUD_SYNC_MS,
    ...polling,
  });
  const key = () => 'mypad:cloud-pending:' + context().identity?.sub;
  const draftKey = () => 'mypad:cloud-draft:' + context().identity?.sub + ':' + selected;
  const editedAnswers = new Set();
  function answerChanged() {
    return current && fields.some((field, i) => field.value !== (current.myWords?.[i] || ''));
  }
  function rememberDraft() {
    if (selected && current) {
      if (answerChanged()) editedAnswers.add(selected);
      else editedAnswers.delete(selected);
    }
    if (!context().board?.studentView && selected && current)
      store.set(
        draftKey(),
        JSON.stringify({ words: fields.map((f) => f.value), answerEpoch: answersEpoch(current) }),
      );
  }
  function fillAnswer() {
    let draft;
    try {
      if (!context().board?.studentView) draft = JSON.parse(store.get(draftKey()) || 'null');
    } catch {}
    if (Array.isArray(draft)) draft = { words: draft, answerEpoch: 1 };
    if (draft && draft.answerEpoch !== answersEpoch(current)) {
      draft = null;
      store.remove(draftKey());
    }
    fields.forEach((f, i) => (f.value = (draft?.words || current?.myWords || [])[i] || ''));
  }
  function acceptActivity(next) {
    // 先擋掉同一活動較舊的回應。老師清空答案時，舊草稿和等待重送的回答都必須失效，否則會把答案補回去。
    if (current?.id === next.id && next.revision < current.revision) return false;
    const cleared = current?.id === next.id && answersEpoch(next) !== answersEpoch(current);
    current = next;
    syncActivityClock(next.serverNow);
    if (cleared) {
      editedAnswers.delete(next.id);
      store.remove(draftKey());
      fields.forEach((f) => (f.value = ''));
      message = '老師已清空這個活動的結果，請重新填答。';
    }
    if (
      pending?.method === 'submitWordCloud' &&
      pending.input.activityId === next.id &&
      (pending.input.answerEpoch ?? 1) !== answersEpoch(next)
    ) {
      pending = null;
      savePending();
      stopRetry();
      message = '老師已清空結果，舊答案不會重新送出。';
    }
    return true;
  }
  function savePending() {
    if (pending) store.set(key(), JSON.stringify(pending));
    else store.remove(key());
  }
  function setTarget(value) {
    if (valid(value)) {
      target = value;
      store.set('mypad:cloud-target', value);
    }
  }
  if (valid(target)) setTarget(target);
  function controls() {
    const teacher = canManage(),
      paused = !featureOpen();
    $('cloudCreateForm').hidden = !teacher;
    for (const name of ['cloudToggle', 'cloudEditTitle', 'cloudClearResults']) {
      $(name).hidden = !teacher || !current;
      $(name).disabled = paused || !teacher || busy || !!pending || !current;
    }
    $('cloudClearResults').disabled = $('cloudClearResults').disabled || !current?.participants;
    if (!teacher) {
      titlePlan = null;
      clearPlan = null;
      $('cloudTitleDialog').close();
      $('cloudClearDialog').close();
    }
    $('cloudCreate').disabled = paused || busy || !!pending;
    $('cloudTitleInput').disabled = paused || busy || !!pending;
    $('cloudActivity').disabled = busy || !!pending;
    $('cloudToggle').textContent =
      (current?.activityOpen ?? current?.open) ? '結束填答' : '重新開放填答';
    $('cloudSubmit').disabled =
      paused || !!context().board?.studentView || busy || !!pending || !answerOpen();
    $('cloudSubmit').textContent = current?.myRevision ? '更新我的答案' : '送出答案';
    fields.forEach(
      (f) =>
        (f.disabled =
          paused || !!context().board?.studentView || busy || !!pending || !answerOpen()),
    );
    $('cloudReloadAnswer').disabled =
      !!context().board?.studentView || busy || !!pending || !current;
    $('cloudRetry').hidden = !pending || busy;
    $('cloudStatus').textContent = paused
      ? '老師已暫停文字雲；既有題目與結果仍可查看。'
      : context().board?.studentView
        ? '學生檢視為唯讀；可查看文字雲與填答畫面。'
        : message;
    $('cloudContent').hidden = !current;
    $('cloudEmpty').hidden = !!current || !!(context().board?.wordClouds || []).length;
    $('cloudCode').textContent =
      teacher && context().board?.joinCode
        ? '班級代碼 ' + context().board.joinCode
        : '請使用 Google 帳號登入；首次加入需向老師取得班級代碼。';
  }
  function paint() {
    controls();
    if (!current) return;
    $('cloudQuestion').textContent = current.title;
    $('cloudParticipants').textContent = current.participants + ' 人已填答';
    $('cloudState').textContent = current.timeWindow?.configured
      ? windowLabel(current.timeWindow, activityNow()) +
        (current.activityOpen ? '' : ' · 老師已結束填答')
      : answerOpen()
        ? '開放填答中'
        : '已結束填答';
    $('cloudState').dataset.open = String(answerOpen());
    $('cloudAnswerHint').textContent = answerOpen()
      ? '每人 1～3 個詞，每詞最多 20 字；相同詞彙每人計算一次，可修改自己的答案。'
      : '活動已結束，無法新增或修改答案。';
    $('cloudNoAnswers').hidden = current.terms.length > 0;
    const svg = $('cloudVisualization');
    svg.replaceChildren();
    if (current.terms.length) {
      const measure = document.createElement('canvas').getContext('2d'),
        layout = layoutCloud(current.terms, (text, size) => {
          measure.font = '700 ' + size + 'px "Microsoft JhengHei", sans-serif';
          return measure.measureText(text).width;
        });
      const palette = ['#3167b4', '#8253ad', '#be4d73', '#087b79', '#95611d', '#3c7360'];
      for (const p of layout.placed) {
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('x', p.x + p.w / 2);
        t.setAttribute('y', p.y + p.h / 2);
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('dominant-baseline', 'central');
        t.setAttribute('font-size', p.size);
        t.setAttribute('font-weight', '700');
        t.setAttribute('fill', palette[p.color]);
        t.textContent = p.text;
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = p.text + '：' + p.count + ' 人';
        t.append(title);
        svg.append(t);
      }
      $('cloudOverflow').textContent = layout.omitted
        ? '部分詞彙因空間限制未顯示於圖中，完整結果請展開下方統計。'
        : '';
    } else $('cloudOverflow').textContent = '';
    $('cloudCounts').replaceChildren();
    for (const term of current.terms) {
      const tr = document.createElement('tr');
      for (const text of [term.text, String(term.count)]) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.append(td);
      }
      $('cloudCounts').append(tr);
    }
    $('cloudTermCount').textContent = '完整詞彙統計（' + current.terms.length + ' 個詞）';
  }
  async function load(force = false) {
    // 只有相同登入、同一次操作且仍選取該活動才可顯示回覆。強制讀取時不帶舊版本，讓服務端回傳完整狀態。
    if (!selected || !context().token) return;
    const token = context().token,
      selection = selected,
      g = epoch;
    loading = Number(loading) + 1;
    controls();
    try {
      const r = await api('getWordCloud', token, selection, force ? undefined : current?.revision);
      if (g !== epoch || token !== context().token || selection !== selected) return;
      syncFailures = 0;
      syncActivityClock(r.serverNow);
      if (r.notModified && current && r.timeWindow) {
        Object.assign(current, {
          timeWindow: r.timeWindow,
          open: r.open,
          activityOpen: r.activityOpen,
          enabled: r.enabled,
        });
        controls();
        $('cloudState').textContent =
          windowLabel(r.timeWindow, activityNow()) +
          (current.activityOpen ? '' : ' · 老師已結束填答');
        $('cloudAnswerHint').textContent = answerOpen()
          ? '每人 1～3 個詞，可修改自己的答案。'
          : '目前不開放填答，草稿保留。';
      }
      if (!r.notModified) {
        const initial = !current;
        if (!acceptActivity(r)) return;
        if (initial) fillAnswer();
        paint();
      }
    } catch (e) {
      if (g === epoch) {
        syncFailures++;
        message = e.message || '無法讀取活動，請稍後重試。';
        controls();
        if (['LOGIN_REQUIRED', 'JOIN_REQUIRED', 'BOARD_DELETED'].includes(e.code)) handle(e);
      }
    } finally {
      if (g === epoch) {
        loading--;
        controls();
      }
    }
  }
  function choose(value) {
    rememberDraft();
    epoch++;
    loading = false;
    syncFailures = 0;
    selected = value;
    current = null;
    link = '';
    qrId = '';
    stopQRFit?.();
    $('cloudQRPane').hidden = true;
    paint();
    poll.request();
  }
  function sync() {
    const { identity, board } = context();
    if (!identity || !board || document.body.dataset.embed) return;
    if (sub !== identity.sub) {
      editedAnswers.clear();
      sub = identity.sub;
      try {
        pending = board.studentView ? null : JSON.parse(store.get(key()) || 'null');
      } catch {
        pending = null;
      }
      retryPaused = false;
      message = pending ? '正在接續確認上次的保存結果，請稍候。' : '';
      scheduleRetry(true);
    }
    const list = board.wordClouds || [],
      signature = JSON.stringify(list.map((a) => [a.id, a.title, a.open]));
    if ($('cloudActivity').dataset.signature !== signature) {
      $('cloudActivity').dataset.signature = signature;
      $('cloudActivity').replaceChildren();
      for (const a of list.slice().reverse()) {
        const o = document.createElement('option');
        o.value = a.id;
        o.textContent = a.title + (a.open ? '' : '（已結束）');
        $('cloudActivity').append(o);
      }
      if (selected) $('cloudActivity').value = selected;
    }
    if (valid(target)) {
      const wanted = target;
      target = null;
      store.remove('mypad:cloud-target');
      open(wanted);
      return;
    }
    // The board refresh may supply hints, but activity updates have their own clock.
    if (dialog.open && selected) {
      const meta = list.find((a) => a.id === selected);
      if (meta && (!current || meta.revision > current.revision) && !loading) poll.request();
    }
    controls();
  }
  function open(wanted) {
    if (!context().board) return;
    const list = context().board.wordClouds || [];
    if (!dialog.open) dialog.showModal();
    sync();
    const next = pending?.input?.activityId || wanted || selected || list.at(-1)?.id;
    if (next && next !== selected) choose(next);
    else if (next) poll.request();
    if (wanted && !list.some((a) => a.id === wanted)) {
      message = '找不到 QR 碼指定的活動，請向老師確認看板連結。';
      controls();
    }
    if (next) $('cloudActivity').value = next;
  }
  async function commit() {
    // 暫存待送內容並暫停輪詢，等保存結果回來再核對登入狀態。伺服器若只回覆已排隊，仍要保留原操作等待確認。
    if (busy || !pending || !context().token || context().board?.studentView ||
        document.body.dataset.embed || (pending.method !== 'submitWordCloud' && !allowed(pending.method))) return;
    stopRetry();
    const token = context().token,
      g = epoch,
      job = pending;
    const started = Date.now();
    busy = true;
    poll.stop();
    message = '正在保存…';
    controls();
    try {
      const r = await api(job.method === 'submitWordCloud' ? 'queueWordCloud' : job.method, token, job.input);
      if (g !== epoch || token !== context().token) return;
      if (r.queued && !r.saved) {
        retryFailures = 0;
        if (r.activity) acceptActivity(r.activity);
        message = pending ? '答案已收到，正在等待存入本機資料庫；完成後會自動確認。' : message;
        return;
      }
      if (!r.saved) throw new Error('尚未確認保存。');
      if (document.body.dataset.syncDebug === '1' && canManage() && r.timing) {
        $('cloudTiming').hidden = false;
        $('cloudTiming').textContent =
          '保存計時 ' + JSON.stringify({ clientMs: Date.now() - started, ...r.timing });
      }
      pending = null;
      retryFailures = 0;
      savePending();
      acceptActivity(r.activity);
      selected = current.id;
      if (job.method === 'submitWordCloud') {
        editedAnswers.delete(selected);
        store.remove(draftKey());
        fillAnswer();
        message = r.practice ? '練習答案已更新，僅保留在這個分頁。' : '答案已存入本機資料庫，文字雲已更新。';
      } else if (job.method === 'createWordCloud') {
        $('cloudTitleInput').value = '';
        fillAnswer();
        message = '活動已建立，請開啟 QR 碼讓學生掃描填答。';
      } else if (job.method === 'updateWordCloudTitle')
        message = '題目已修改，既有答案與文字雲結果完整保留。';
      else if (job.method === 'clearWordCloudResults') {
        store.remove(draftKey());
        fillAnswer();
        message = '全班結果已清空，題目與活動開放狀態保留。';
      } else message = current.open ? '已重新開放填答。' : '已結束填答，彙整結果已保留。';
      paint();
      poll.schedule();
      void refresh();
    } catch (e) {
      if (g !== epoch) return;
      if (
        [
          'ACTIVITY_TIME_CLOSED',
          'FEATURE_DISABLED',
          'INVALID_INPUT',
          'FORBIDDEN',
          'CLOUD_CONFLICT',
          'CLOUD_CLOSED',
          'CLOUD_RESET',
          'NOT_FOUND',
          'OPERATION_CONFLICT',
          'PROTOTYPE_LIMIT',
          'JOIN_REQUIRED',
          'BOARD_DELETED',
          'BOARD_NOT_FOUND',
        ].includes(e.code)
      ) {
        pending = null;
        savePending();
        await load(true);
      }
      retryFailures++;
      message = (e.message || '連線中斷，尚未確認保存。') +
        (pending ? ' 草稿已保留，系統會自動確認／重試。' : '');
      if (e.code === 'LOGIN_REQUIRED') { retryPaused = true; handle(e); }
    } finally {
      if (g === epoch) {
        busy = false;
        controls();
        poll.schedule();
        scheduleRetry();
      }
    }
  }
  function start(method, input) {
    if (busy || pending || !allowed(method)) return;
    pending = { method, input: { ...input, operationId: id() } };
    retryPaused = false;
    retryFailures = 0;
    savePending();
    if (method === 'submitWordCloud') {
      message = '準備送出，請稍候…'; controls(); scheduleRetry(true);
    } else commit();
  }
  // 只縮放顯示尺寸。原始畫布與四個模組的白邊保留給 PNG 下載。
  let stopQRFit;
  function showQR(canvas) {
    stopQRFit?.();
    const pane = $('cloudQRPane');
    const body = pane.closest('.cloud-body');
    const viewport = window.visualViewport;
    // qrcode 會寫入固定的行內寬高，必須在每次重新產碼後移除。
    canvas.style.removeProperty('width');
    canvas.style.removeProperty('height');
    canvas.hidden = false;
    let frame;
    function fit() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (pane.hidden || !dialog.open) return;
        const visibleHeight = Math.min(body.clientHeight, viewport?.height || window.innerHeight);
        pane.style.setProperty('--cloud-qr-height', Math.max(1, visibleHeight - 36) + 'px');
        const area = body.getBoundingClientRect();
        const card = pane.getBoundingClientRect();
        const target = card.height <= visibleHeight ? card : canvas.getBoundingClientRect();
        // 只在分享或尺寸變更時定位，不捲動外層看板。
        body.scrollTop += target.top - area.top - (visibleHeight - target.height) / 2;
      });
    }
    const observer = new ResizeObserver(fit);
    observer.observe(body);
    viewport?.addEventListener('resize', fit);
    stopQRFit = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      viewport?.removeEventListener('resize', fit);
      stopQRFit = undefined;
    };
    fit();
  }
  async function qr() {
    if (!current) return;
    const g = epoch,
      token = context().token,
      a = current;
    stopQRFit?.();
    $('cloudQRPane').hidden = false;
    $('cloudQRLoading').textContent = '正在產生 QR 碼…';
    $('cloudQRCanvas').hidden = true;
    $('cloudCopyLink').disabled = true;
    $('cloudDownloadQR').disabled = true;
    try {
      const result = await api('getShareInfo', token);
      if (g !== epoch || a.id !== selected) return;
      link = wordCloudURL(result.url, a.id);
      await QRCode.toCanvas($('cloudQRCanvas'), link, {
        width: 800,
        margin: 4,
        errorCorrectionLevel: 'M',
      });
      if (g !== epoch || !dialog.open || a.id !== selected) return;
      qrId = a.id;
      showQR($('cloudQRCanvas'));
      $('cloudQRLoading').textContent = '掃描後填答，答案會自動彙整成文字雲。';
      $('cloudCopyLink').disabled = false;
      $('cloudDownloadQR').disabled = false;
      controls();
    } catch (e) {
      if (g === epoch) $('cloudQRLoading').textContent = e.message || 'QR 碼產生失敗，請重試。';
    }
  }
  $('wordCloudButton').onclick = () => open();
  $('closeWordCloud').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    stopQRFit?.();
    $('cloudQRPane').hidden = true;
    poll.stop();
    rememberDraft();
    dialog.classList.remove('cloud-projecting');
    titlePlan = null;
    clearPlan = null;
    $('cloudTitleDialog').close();
    $('cloudClearDialog').close();
    void refresh();
  });
  $('cloudActivity').onchange = () => choose($('cloudActivity').value);
  $('cloudCreateForm').onsubmit = (e) => {
    e.preventDefault();
    if (context().board?.role === 'teacher')
      start('createWordCloud', { title: $('cloudTitleInput').value });
  };
  $('cloudAnswerForm').onsubmit = (e) => {
    e.preventDefault();
    if (!answerOpen() || !allowed('submitWordCloud')) return;
    try {
      const words = normalizeCloudWords(fields.map((f) => f.value).filter((v) => v.trim()));
      start('submitWordCloud', {
        activityId: selected,
        words,
        baseRevision: current.myRevision,
        answerEpoch: answersEpoch(current),
      });
    } catch (e) {
      message = e.message;
      controls();
    }
  };
  fields.forEach((f) => f.addEventListener('input', rememberDraft));
  $('cloudToggle').onclick = () => {
    if (current)
      start('setWordCloudOpen', {
        activityId: selected,
        open: !(current.activityOpen ?? current.open),
        baseRevision: current.settingsRevision,
      });
  };
  $('cloudEditTitle').onclick = () => {
    if (!canManage() || !current || busy || pending) return;
    titlePlan = { activityId: selected, baseRevision: current.settingsRevision };
    $('cloudNewTitle').value = current.title;
    $('cloudTitleDialog').showModal();
    $('cloudNewTitle').focus();
  };
  $('cloudTitleForm').onsubmit = (e) => {
    e.preventDefault();
    if (!canManage() || !titlePlan || !$('cloudTitleDialog').open || busy || pending) return;
    const input = { ...titlePlan, title: $('cloudNewTitle').value };
    titlePlan = null;
    $('cloudTitleDialog').close();
    start('updateWordCloudTitle', input);
  };
  function editedTitle() {
    return !!titlePlan && $('cloudNewTitle').value !== current?.title;
  }
  function discardTitle() {
    return !editedTitle() || confirm('文字雲題目尚未儲存，確定捨棄修改？');
  }
  $('cancelCloudTitle').onclick = () => {
    if (!discardTitle()) return;
    titlePlan = null;
    $('cloudTitleDialog').close();
  };
  $('cloudTitleDialog').addEventListener('cancel', (e) => {
    if (!discardTitle()) return e.preventDefault();
    titlePlan = null;
  });
  $('cloudClearResults').onclick = () => {
    if (!canManage() || !current?.participants || busy || pending) return;
    clearPlan = { activityId: selected, baseRevision: current.revision, confirm: true };
    $('cloudClearSummary').textContent =
      '將清空「' +
      current.title +
      '」的 ' +
      current.participants +
      ' 人答案及全部詞彙統計（含老師的答案）。這項操作無法還原。題目、QR 碼與開放狀態會保留，其他活動不受影響。';
    $('cloudClearDialog').showModal();
    $('cancelCloudClear').focus();
  };
  $('cancelCloudClear').onclick = () => {
    clearPlan = null;
    $('cloudClearDialog').close();
  };
  $('cloudClearDialog').addEventListener('cancel', () => {
    clearPlan = null;
  });
  $('confirmCloudClear').onclick = () => {
    if (!canManage() || !clearPlan || !$('cloudClearDialog').open || busy || pending) return;
    const input = clearPlan;
    clearPlan = null;
    $('cloudClearDialog').close();
    start('clearWordCloudResults', input);
  };
  $('cloudReloadAnswer').onclick = async () => {
    await load(true);
    store.remove(draftKey());
    fillAnswer();
    message = '已載入你最後保存的答案。';
    controls();
  };
  $('cloudRetry').onclick = commit;
  $('cloudQRButton').onclick = qr;
  $('cloudCopyLink').onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        current.title +
          '\n' +
          link +
          (context().board?.joinCode ? '\n班級代碼：' + context().board.joinCode : ''),
      );
      message = '已複製活動連結' + (context().board?.joinCode ? '與班級代碼' : '') + '。';
    } catch {
      message = '活動連結：' + link;
    }
    controls();
  };
  $('cloudDownloadQR').onclick = () => {
    if (qrId !== selected) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1160;
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 1000, 1160);
    c.fillStyle = '#172b38';
    c.font = 'bold 38px sans-serif';
    c.textAlign = 'center';
    c.fillText('MyPad 文字雲', 500, 65);
    c.font = '26px sans-serif';
    c.fillText(current.title, 500, 115, 930);
    c.drawImage($('cloudQRCanvas'), 60, 140, 880, 880);
    c.font = 'bold 46px sans-serif';
    c.fillText(
      context().board?.joinCode ? '班級代碼 ' + context().board.joinCode : '掃描 QR 碼，登入後填答',
      500,
      1080,
    );
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'MyPad-文字雲-QR.png';
    a.click();
  };
  $('cloudProject').onclick = () => dialog.classList.toggle('cloud-projecting');
  return {
    hasUnsaved: () => !!(pending || editedAnswers.size || answerChanged() ||
      $('cloudTitleInput').value.trim() || editedTitle()),
    sync,
    setTarget,
    pendingTarget: () => target || selected,
    reset() {
      poll.stop();
      stopRetry();
      retryPaused = false;
      rememberDraft();
      editedAnswers.clear();
      epoch++;
      loading = false;
      syncFailures = 0;
      busy = false;
      pending = null;
      selected = null;
      current = null;
      sub = null;
      link = '';
      qrId = '';
      message = '';
      titlePlan = null;
      clearPlan = null;
      $('cloudTitleDialog').close();
      $('cloudClearDialog').close();
      dialog.close();
      fields.forEach((f) => (f.value = ''));
      $('cloudTitleInput').value = '';
      $('cloudVisualization').replaceChildren();
      $('cloudCounts').replaceChildren();
      $('cloudQRPane').hidden = true;
      $('cloudActivity').dataset.signature = '';
      controls();
    },
  };
}
