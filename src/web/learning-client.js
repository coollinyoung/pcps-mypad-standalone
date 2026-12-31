import { mountModelKey, forgetModelKey, resetModelInput } from './model-key.js';
import { models } from './ai-format.js';
import {
  labels,
  types,
  rubric,
  check,
  modelPacket,
  normalizeAnswer,
  learningPrompt,
  clearGuidance,
} from './learning-rules.js';
import { localTime } from './participation-data.js';
import { workbook } from './share-data.js';
import { learningCSS } from './learning-style.js';

function node(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(text, fn, cls) {
  const e = node('button', text, cls);
  e.type = 'button';
  e.onclick = fn;
  return e;
}
const workOf = (r) => r.items.filter((i) => i.text && !i.insufficient);
const result = (r) => r.draft || r.record;
const detail = (r, i) => result(r)?.answer?.items.find((x) => x.id === i.id);
const issues = (r, i) => [...new Set([...i.flags, ...(detail(r, i)?.flags || [])])];
const flagged = (r) => r.items.filter((i) => issues(r, i).length);
function status(r) {
  if (!r.items.length) return r.submission || '尚未繳交';
  if (r.draft) return '待覆核';
  if (r.record) return r.record.confirmed ? (r.record.shared ? '已回饋' : '已確認') : '待覆核';
  return r.stale ? '需重評' : !workOf(r).length ? '需人工評量' : flagged(r).length ? '待檢視' : '未評量';
}
function classSummary(rows) {
  const active = rows.filter((r) => r.items.length);
  const scored = rows.filter((r) => result(r)?.confirmed);
  const count = active.reduce((n, r) => n + flagged(r).length, 0);
  const judged = rows.flatMap((r) => {
    const a = result(r);
    return (a?.answer?.items || [])
      .filter((i) => i.parts)
      .map((i) => i.parts.map((x, n) => (n === 3 && !a.settings.interaction ? null : x)));
  });
  const averages = labels
    .map((label, n) => {
      const values = judged.map((parts) => parts[n]).filter((x) => x !== null);
      return values.length ? { label, n, mean: values.reduce((a, b) => a + b, 0) / values.length } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.mean - b.mean);
  const help = [
    '用一句話重述題目，再回答問題',
    '示範如何加入觀察證據',
    '請學生比較兩個不同的解法',
    '練習引用同學的想法再補充理由',
  ];
  const insight = averages.length
    ? '作品分析（AI 建議）　' +
      averages.map((x) => x.label + ' ' + x.mean.toFixed(1)).join('　') +
      '。下一步可' +
      help[averages[0].n] +
      '。'
    : '';
  const mean = scored.length
    ? (scored.reduce((n, r) => n + result(r).score, 0) / scored.length).toFixed(1)
    : '—';
  const tally = new Map();
  for (const r of active)
    for (const i of r.items) for (const s of issues(r, i)) tally.set(s, (tally.get(s) || 0) + 1);
  const top = Array.from(tally).sort((a, b) => b[1] - a[1])[0];
  const tips = {
    空泛: '請示範「我同意……因為……」',
    不友善: '練習針對想法給建議',
    重複: '引導每次補充新發現',
    離題: '再次說明題意並舉例',
    疑似干擾: '先核對原文與活動規則',
    需補充: '請學生舉一個例子',
  };
  return [
    '參與 ' + active.length + '／' + rows.length + ' 人',
    '已確認 ' + scored.length + ' 人',
    '確認均分 ' + mean,
    '標記 ' + count + ' 筆',
    top
      ? '常見提醒「' + top[0] + '」' + top[1] + ' 筆。' + tips[top[0]]
      : '請先核對作品與評分依據，再提供個別回饋。',
    insight,
  ].filter(Boolean);
}
export function learningTables(view) {
  const report = [
    ['學生', '狀態', '評分', 'AI 建議', '總評語', '標記筆數', '評量時間', '目標', '年段', '權重', '評互動', '繳交狀態'],
  ];
  const evidence = [['學生', '類別', '作品摘要', '標記', '建議分數', ...labels, '依據', '時間']];
  const past = [['學生', '時間', '分數', '教師確認']];
  for (const r of view.rows) {
    const a = result(r),
      s = a?.settings;
    report.push([
      r.name,
      status(r),
      a?.score ?? '',
      a?.answer?.score ?? '',
      a?.comment || '',
      flagged(r).length,
      localTime(a?.time),
      s?.goal || '',
      s?.grade || '',
      s?.weights.join('/') || '',
      s ? (s.interaction ? '是' : '否') : '',
      r.submission || (r.items.length ? '已繳交' : '尚未繳交'),
    ]);
    for (const i of r.items) {
      const d = detail(r, i);
      evidence.push([
        r.name,
        types[i.type],
        i.text.slice(0, 160),
        issues(r, i).join('、'),
        d?.score ?? '',
        ...(d?.parts || ['', '', '', '']).map((x, n) => (n === 3 && !s?.interaction ? '' : x)),
        d?.reason || (i.insufficient ? '請教師檢視原作' : ''),
        localTime(i.time),
      ]);
    }
    for (const h of r.history) past.push([r.name, localTime(h.time), h.score, h.confirmed ? '是' : '否']);
  }
  return {
    學習評量: report,
    作品明細: evidence,
    成長紀錄: past,
    班級分析: classSummary(view.rows).map((t) => [t]),
  };
}
export function setupLearning({ api, context, locate, launcher, allow, restore, handle, cloud = false }) {
  const dlg = node('dialog');
  dlg.id = 'learningDialog';
  dlg.setAttribute('aria-labelledby', 'laHeading');
  const mine = button('我的學習回饋', openMine);
  mine.hidden = true;
  mine.id = 'myLearningButton';
  document.getElementById('peerReviewButton').after(mine);
  document.head.append(node('style', learningCSS));
  document.body.append(dlg);
  const $ = (q) => dlg.querySelector(q),
    field = (k) => $('[name="' + k + '"]');
  let credentials, owner = '',
    epoch = 0,
    view,
    selected,
    scope,
    mineVersion,
    busy = false,
    student = false,
    alarm,
    expiry,
    locked = false;
  function identity() {
    const { token, subject, boardId, board, inactive } = context();
    if (!token || !subject || inactive || !board || board.deleted || board.studentView) return '';
    return JSON.stringify([token, subject, boardId, board.role]);
  }
  const live = (id) => id === epoch && dlg.open && owner === identity() && (student || allow());
  function reset() {
    credentials?.detach();
    ++epoch;
    clearTimeout(alarm);
    clearTimeout(expiry);
    if (dlg.open) dlg.close();
    dlg.replaceChildren();
    mine.hidden = true;
    owner = '';
    view = scope = selected = alarm = null;
    busy = student = locked = false;
    clearGuidance();
  }
  function close() {
    if (!student && dirty() && !confirm('評量或引導設定尚未儲存。確定放棄並關閉？')) return;
    const wasStudent = student;
    reset();
    sync();
    if (!wasStudent) restore();
  }
  let policyBaseline = '';
  const policyText = () => JSON.stringify([field('mode').value, field('words').value]);
  function policyDirty() {
    return !!view && policyText() !== policyBaseline;
  }
  function policyState() {
    $('#laPolicy').textContent = policyDirty() ? '儲存引導設定（未儲存）' : '儲存引導設定';
  }
  function dirty() {
    return policyDirty() || !!view?.rows.some((r) => r.draft || r.edited);
  }
  function sync() {
    const id = identity(),
      b = context().board;
    if (owner && owner !== id) { forgetModelKey(); reset(); }
    mine.hidden = !(id && b?.role === 'student' && b.learningFeedback);
    if (dlg.open && student && (mine.hidden || mineVersion !== b?.version)) {
      reset();
      mine.hidden = !(id && b?.role === 'student' && b.learningFeedback);
    }
    if (
      !student &&
      view &&
      dlg.open &&
      (view.nextChange && Date.now() >= view.nextChange) &&
      !busy
    ) {
      locked = true;
      clearTimeout(alarm);
      message('作品或設定已更新。請重新讀取，再評量或匯出。');
      disable();
    }
  }
  function message(text) {
    if ($('.la-msg')) $('.la-msg').textContent = text;
  }
  function shell(title) {
    const head = node('header');
    const h = node('h2', title);
    h.id = 'laHeading';
    head.append(h, button('關閉', close));
    const msg = node('div', '', 'la-msg');
    msg.setAttribute('role', 'status');
    dlg.replaceChildren(head, msg, node('div', null, 'la-body'));
    dlg.showModal();
  }
  function disable() {
    for (const f of dlg.querySelectorAll('.la-body button,.la-body input,.la-body select,.la-body textarea')) {
      f.disabled = busy || locked;
    }
    if ($('#laReload')) $('#laReload').disabled = busy;
    if ($('#laStop')) $('#laStop').disabled = false;
  }
  const call = (input) => api('learningAssessment', context().token, input);
  async function task(fn) {
    if (busy) return;
    const id = epoch;
    busy = true;
    disable();
    try {
      await fn(id);
    } catch (e) {
      if (!live(id)) return;
      clearPreview();
      message(e.message || '操作未完成，請重新讀取後再試。');
      if (['LOGIN_REQUIRED', 'FORBIDDEN', 'JOIN_REQUIRED'].includes(e.code)) {
        forgetModelKey();
        reset();
        handle(e);
      }
    } finally {
      if (live(id)) {
        busy = false;
        disable();
        sync();
      }
    }
  }
  async function openMine() {
    if (mine.hidden || !identity()) return;
    document.getElementById('functionDrawer').close();
    student = true;
    mineVersion = context().board.version;
    owner = identity();
    shell('我的學習回饋');
    message('正在讀取教師已確認的回饋…');
    await task(async (id) => {
      const rows = await call({ action: 'mine' });
      if (!live(id)) return;
      message(rows.length ? '僅本人可見。' : '尚無目前作品的回饋。');
      for (const r of rows) {
        const card = node('section');
        card.append(
          node('h3', r.goal),
          node('strong', r.score + '／10 分'),
          node('p', r.comment),
          node('small', localTime(r.time)),
        );
        $('.la-body').append(card);
      }
    });
  }
  function open(filters) {
    if (!allow() || context().board?.role !== 'teacher' || !identity()) return;
    scope = filters;
    owner = identity();
    student = false;
    shell('AI 學習評量');
    const body = $('.la-body');
    body.innerHTML = `
      <div class="la-tools">
        <span class="la-range"></span>
        <button id="laReload">重新讀取</button>
        <button id="laExport">匯出 Excel</button>
      </div>
      <section class="la-stats" aria-label="班級分析"></section>
      <details class="la-policy">
        <summary>即時學習引導 · 全板適用</summary>
        <div class="la-tools">
          <label>送出前<select name="mode"><option value="after">課後分析</option><option value="gentle">溫和提醒</option><option value="review">提醒並列入教師檢視</option></select></label>
          <label class="la-flex">自訂提醒詞（逗號分隔）<input name="words" maxlength="420"></label>
          <button id="laPolicy">儲存引導設定</button>
        </div>
        <p>草稿只在裝置檢查。教師檢視會優先顯示標記，貼文發布仍依原看板審核設定。請勿用姓名當提醒詞。</p>
      </details>
      <details class="la-config">
        <summary>評量設定與模型</summary>
        <div class="la-tools">
          <label>年段<select name="grade"><option>低年級</option><option selected>中年級</option><option>高年級</option></select></label>
          <label class="la-flex">教學目標<input name="goal" maxlength="500"></label>
        </div>
        <div class="la-tools la-weights">
          <label><input type="checkbox" name="interaction" checked>評互動</label>
          <span>權重合計 100%，關閉互動時其餘等比重算。</span>
        </div>
        <div class="la-tools">
          <label>服務<select name="provider"><option value="">關閉外部評量</option><option value="gemini">Gemini</option><option value="openai">OpenAI</option><option value="ollama">Ollama（教師本機）</option></select></label>
          <label>模型<input name="model" placeholder="預設模型或指定名稱" maxlength="90"></label>
          <div class="la-flex" id="laModelKey"></div>
        </div>
        <label>預約開始時間（留空立即執行，須保持視窗開啟）<input type="datetime-local" name="at"></label>
        <p>只送出預覽的目標、文字和必要上下文。遮蔽可能不完整，請先核對校規與個資。外部服務可能計費。</p>
      </details>
      <div class="la-tools la-kinds">
        <label><input type="checkbox" name="post" checked>貼文</label>
        <label><input type="checkbox" name="note" checked>便利貼</label>
        <label><input type="checkbox" name="comment" checked>留言與回覆</label>
        <label><input id="laFilter" type="checkbox"><span id="laCount">待檢視</span></label>
        <button id="laBatch" class="la-main">預覽全班評量</button>
      </div>
      <div class="la-preview" hidden></div>
      <div class="la-columns"><section class="la-roster"></section><section class="la-work"></section></div>`;
    const def = rubric();
    field('goal').value = def.goal;
    labels
      .slice()
      .reverse()
      .forEach((s, n) => {
        const i = labels.length - 1 - n;
        const label = node('label', s + ' %'),
          input = node('input');
        Object.assign(input, { name: 'w' + i, type: 'number', min: 0, max: 100, value: def.weights[i] });
        label.append(input);
        $('.la-weights').prepend(label);
      });
    $('#laReload').onclick = () => load();
    $('.la-kinds').onchange = (e) => {
      if (e.target.id === 'laFilter') {
        draw();
        return;
      }
      load();
    };
    $('#laPolicy').onclick = savePolicy;
    field('mode').onchange = field('words').oninput = policyState;
    $('#laExport').onclick = download;
    $('#laBatch').onclick = () => preview(view.rows);
    $('.la-config').oninput = () => clearPreview();
    credentials = mountModelKey($('#laModelKey'), field('provider'), context, clearPreview);
    const resetModel = () => resetModelInput(field('model'), field('provider').value, models);
    resetModel();
    field('provider').onchange = () => {
      credentials.change();
      resetModel();
    };
    load();
  }
  function settings() {
    return rubric({
      goal: field('goal').value,
      grade: field('grade').value,
      interaction: field('interaction').checked,
      weights: labels.map((_, i) => Number(field('w' + i).value)),
    });
  }
  function clearPreview() {
    clearTimeout(alarm);
    alarm = null;
    const box = $('.la-preview');
    if (box) {
      box.hidden = true;
      box.replaceChildren();
    }
  }
  const selectedTypes = () => ['post', 'note', 'comment'].filter((k) => field(k).checked);
  function load() {
    const types = selectedTypes();
    if (!types.length || (dirty() && !confirm('重新讀取會捨棄未儲存的評量或引導設定，確定繼續？'))) {
      for (const k of ['post', 'note', 'comment']) field(k).checked = (view?.scope.types || []).includes(k);
      if (!types.length) message('請至少選擇一類作品。');
      return;
    }
    clearPreview();
    message('正在核對目前可見的作品…');
    task(async (id) => {
      locked = true;
      const fresh = await call({ action: 'read', scope: { ...scope, types } });
      if (!live(id)) return;
      if (
        view &&
        selected &&
        (view.version !== fresh.version || view.rows[selected.index]?.name !== fresh.rows[selected.index]?.name)
      )
        selected = null;
      view = fresh;
      locked = false;
      clearTimeout(expiry);
      if (view.nextChange)
        expiry = setTimeout(sync, Math.max(0, Math.min(2147483647, view.nextChange - Date.now() + 50)));
      field('mode').value = view.policy.mode;
      field('words').value = view.policy.words.join('、');
      policyBaseline = policyText();
      policyState();
      $('.la-range').textContent = scope.post
        ? '指定貼文'
        : scope.section
          ? '指定欄位'
          : scope.kind === 'all'
            ? '全看板'
            : '指定活動';
      selected =
        view.rows.find((r) => r.index === selected?.index) ||
        view.rows.find((r) => r.items.length) ||
        view.rows[0];
      draw();
      message('分數與標記僅供覆核。確認前不會提供給學生。');
    });
  }
  function savePolicy() {
    clearPreview();
    task(async (id) => {
      const policy = {
        mode: field('mode').value,
        words: field('words')
          .value.split(/[,、，\n]/)
          .map((x) => x.trim())
          .filter(Boolean),
      };
      const r = await call({ action: 'policy', version: view.version, policy });
      if (!live(id)) return;
      view.version = r.version;
      view.policy = policy;
      policyBaseline = policyText();
      policyState();
      const fresh = await call({ action: 'read', scope: view.scope });
      if (!live(id)) return;
      if (fresh.version === r.version) {
        for (const row of view.rows) {
          const latest = fresh.rows[row.index];
          if (latest?.tag === row.tag && latest.name === row.name) {
            row.revision = latest.revision;
            row.items = latest.items;
          }
        }
      }
      message('引導設定已儲存。重新讀取可依新詞彙檢視現有作品。');
      draw();
    });
  }
  function draw() {
    $('.la-stats').replaceChildren(...classSummary(view.rows).map((x, i) => node(i === 4 ? 'p' : 'strong', x)));
    const list = $('.la-roster');
    list.replaceChildren(node('h3', '學生與評量狀態'));
    const pending = view.rows.filter((r) => !result(r)?.confirmed && flagged(r).length);
    const only = $('#laFilter').checked;
    const rows = only ? pending : view.rows.slice();
    $('#laCount').textContent = '待檢視 ' + pending.length + ' 人';
    if (only && !pending.includes(selected)) selected = pending[0];
    if (!only && !selected) selected = rows[0];
    if (view.policy.mode === 'review')
      rows.sort(
        (a, b) =>
          Number(!result(b)?.confirmed) * flagged(b).length - Number(!result(a)?.confirmed) * flagged(a).length,
      );
    for (const row of rows) {
      const a = result(row),
        count = flagged(row).length;
      const btn = button(
        '',
        () => {
          selected = row;
          draw();
          if (window.innerWidth <= 680) $('.la-work').scrollIntoView({ block: 'start' });
        },
        row === selected ? 'active' : '',
      );
      btn.setAttribute('aria-pressed', String(row === selected));
      btn.append(
        node('b', row.name),
        node('strong', a?.score ? a.score + ' 分' : '—'),
        node('span', (row.items.length && row.submission ? row.submission + ' · ' : '') + status(row) + ' · ' + row.items.length + ' 件' + (count ? ' · 標記 ' + count : '')),
      );
      const more = node(
        'small',
        row.items
          .map((i) => {
            const d = detail(row, i);
            return [
              types[i.type],
              d?.parts?.filter((_, n) => n !== 3 || a?.settings?.interaction).join(' / '),
              issues(row, i).join('、'),
              i.text.slice(0, 24),
            ]
              .filter(Boolean)
              .join(' · ');
          })
          .slice(0, 4)
          .join('\n'),
      );
      btn.append(more);
      list.append(btn);
    }
    const panel = $('.la-work');
    panel.replaceChildren();
    if (!selected) {
      panel.append(node('p', only ? '目前沒有待檢視的標記。' : '目前沒有有效學生。'));
      return;
    }
    const row = selected,
      a = result(row);
    const title = node('div', null, 'la-tools');
    title.append(node('h3', row.name + ' · ' + status(row)));
    if (workOf(row).length)
      title.append(button(a || row.stale ? '重新評量' : '預覽個人評量', () => preview([row]), 'la-main'));
    panel.append(title);
    if (row.history.length) {
      const history = node('details');
      history.append(node('summary', '學習歷程 · ' + row.history.length + ' 次'));
      let last;
      for (const r of row.history) {
        const change =
          last == null
            ? ''
            : r.score === last
              ? '持平'
              : (r.score > last ? '+' : '') + (r.score - last) + ' 分';
        history.append(
          node(
            'p',
            [localTime(r.time), r.score + ' 分', r.confirmed ? '教師確認' : '建議', change]
              .filter(Boolean)
              .join('　'),
          ),
        );
        last = r.score;
      }
      panel.append(history);
    }
    if (!row.items.length) {
      panel.append(node('p', '目前範圍沒有可見作品，不計分。'));
      return;
    }
    if (row.stale && !row.draft) panel.append(node('p', '作品或上下文有變更，先前結果只列在歷程。', 'la-warn'));
    if (a?.answer)
      panel.append(
        node(
          'p',
          'AI 建議 ' + (a.answer.score ?? '待判讀') + '／10 · ' + a.settings.grade + ' · ' + a.settings.goal,
        ),
      );
    const score = node('input'),
      share = node('input'),
      comment = node('textarea');
    Object.assign(score, {
      type: 'number',
      name: 'score',
      min: 1,
      max: 10,
      step: 1,
      value: row.edited?.score ?? a?.score ?? '',
    });
    Object.assign(share, { type: 'checkbox', name: 'share', checked: row.edited?.share ?? a?.shared ?? false });
    Object.assign(comment, {
      name: 'commentary',
      rows: 4,
      maxLength: 1200,
      value: row.edited?.comment ?? a?.comment ?? '',
      placeholder: '具體的優點、可以改進的地方與下一步',
    });
    const editor = node('div', null, 'la-tools');
    const grade = node('label', '覆核分數'),
      text = node('label', '給學生的總評語', 'la-flex'),
      pub = node('label');
    grade.append(score);
    text.append(comment);
    editor.append(grade, text);
    pub.append(share, ' 確認後只給本人查看');
    const change = () => {
      row.edited = { score: score.value, comment: comment.value, share: share.checked };
    };
    score.oninput = comment.oninput = share.onchange = change;
    const save = (confirmed) =>
      task(async (id) => {
        const points = Number(score.value);
        check(
          Number.isInteger(points) && points >= 1 && points <= 10 && comment.value.trim(),
          '請填寫 1 至 10 整數與總評語。',
        );
        const entry = {
          score: points,
          comment: comment.value.trim(),
          confirmed,
          shared: confirmed && share.checked,
          settings: a?.settings || settings(),
          answer: a?.answer || null,
        };
        const r = await call({ ...target(row), action: 'save', ...entry });
        if (!live(id)) return;
        view.version = r.version;
        row.revision = r.revision;
        const time = new Date().toISOString();
        row.history.push({ time, score: points, confirmed });
        row.history = row.history.slice(-12);
        row.record = { ...entry, time };
        row.stale = false;
        row.draft = row.edited = null;
        clearPreview();
        draw();
        message(
          !confirmed
            ? '建議已保留，僅教師可見。'
            : entry.shared
              ? '已確認並提供給學生本人。'
              : '已確認，僅教師可見。',
        );
      });
    const actions = node('div', null, 'la-tools');
    actions.append(
      pub,
      button('教師確認', () => save(true), 'la-main'),
    );
    if (row.draft?.answer?.score) actions.append(button('保存待覆核', () => save(false)));
    if (row.record?.confirmed)
      actions.append(
        button('撤回確認', () =>
          task(async (id) => {
            const r = await call({ ...target(row), action: 'withdraw' });
            if (!live(id)) return;
            view.version = r.version;
            row.revision = r.revision;
            row.record.confirmed = row.record.shared = false;
            row.history.at(-1).confirmed = false;
            if (row.edited) row.edited.share = false;
            clearPreview();
            draw();
            message('已撤回，學生不再看到此結果。');
          }),
        ),
      );
    panel.append(editor, actions, node('h3', '作品與評分依據'));
    for (const i of row.items) {
      const piece = node('article'),
        d = detail(row, i);
      const jump = button('查看' + types[i.type] + ' ↗', () => {
        if (dirty() && !confirm('離開評量會捨棄未儲存的修改，確定前往原文？')) return;
        reset();
        locate({ post: i.post, target: i.target }, i.type === 'post' ? 0 : i.type === 'note' ? 1 : 3);
      });
      piece.append(jump, node('span', issues(row, i).join(' · '), 'la-warn'));
      if (i.context) piece.append(node('small', i.context.slice(0, 220)));
      piece.append(node('p', i.text || '請查看原始作品'));
      if (d?.parts)
        piece.append(
          node(
            'strong',
            '建議 ' +
              d.score +
              ' 分　' +
              d.parts.map((x, n) => (n === 3 && !a.settings.interaction ? '' : labels[n] + ' ' + x)).join('　'),
          ),
        );
      if (d) piece.append(node('p', d.reason));
      if (i.insufficient || d?.parts === null)
        piece.append(node('small', '證據不足或超出文字範圍，請教師查看原作。'));
      panel.append(piece);
    }
  }
  const target = (row) => ({ scope: view.scope, version: view.version, index: row.index, tag: row.tag, revision: row.revision });
  function preview(rows) {
    task(async (id) => {
      clearPreview();
      const provider = field('provider').value;
      if (!provider) $('.la-config').open = true;
      check(provider, '請在評量設定選擇模型，或直接由教師覆核。');
      const group = rows.filter((r) => workOf(r).length);
      check(group.length, '目前範圍沒有可供模型判讀的文字。');
      if (
        group.some((r) => r.edited || r.draft) &&
        !confirm('重新評量會取代這些學生尚未儲存的草稿，確定繼續？')
      )
        return;
      const set = await call({ ...target(group[0]), action: 'preview', settings: settings() });
      if (!live(id)) return;
      const plans = group.map((row) => {
        const packets = [];
        for (let offset = 0; offset < workOf(row).length; offset += 8)
          packets.push({ offset, preview: modelPacket(row, set, offset) });
        return { row, packets };
      });
      const box = $('.la-preview');
      box.hidden = false;
      box.append(
        node(
          'h3',
          '送出前核對 · ' + group.length + ' 人 · ' + plans.reduce((s, p) => s + p.packets.length, 0) + ' 批（預估同等次數的模型請求，不含重試）',
        ),
        node(
          'p',
          '不傳姓名欄、帳號、附件或按讚數。文字仍可能含個資，發現時請取消。每批只含一位學生，序號僅在該次評量內使用。',
        ),
        node('pre', plans.flatMap((p) => p.packets.map((b) => JSON.stringify(b.preview, null, 2))).join('\n')),
      );
      const consent = node('input'),
        label = node('label');
      consent.type = 'checkbox';
      consent.name = 'consent';
      label.append(consent, ' 我已核對資料與校方規範，同意傳送以上文字至 ' + provider + '。');
      const start = button(
        '開始 AI 評量',
        () => {
          if (!consent.checked) {
            message('請先核對預覽並確認傳送。');
            return;
          }
          if (provider !== 'ollama' && !credentials.read(provider)) {
            message('請按「設定共用金鑰」完成設定，然後重新預覽。');
            $('.la-config').open = true;
            return;
          }
          const delay = field('at').value ? new Date(field('at').value).getTime() - Date.now() : 0;
          if (delay > 2147483000) {
            message('預約時間請設在 24 天內。');
            return;
          }
          const run = () => {
            if (live(id) && !locked) execute(plans, provider, set);
          };
          if (delay > 0) {
            message('已預約 ' + field('at').value.replace('T', ' ') + '。請保持視窗開啟。');
            alarm = setTimeout(run, delay);
            start.disabled = true;
            consent.disabled = true;
            for (const f of dlg.querySelectorAll(
              '.la-body input,.la-body select,.la-body button,.la-body textarea',
            ))
              f.disabled = true;
            stop.disabled = false;
          } else run();
        },
        'la-main',
      );
      const stop = button('取消', () => {
        ++epoch;
        busy = false;
        clearPreview();
        disable();
        credentials.refresh();
        message('已取消，未儲存的模型結果仍須覆核。');
      });
      stop.id = 'laStop';
      box.append(label, start, stop);
      box.scrollIntoView({ block: 'nearest' });
      message('核對預覽後再開始。');
    });
  }
  function execute(plans, provider, set) {
    const model = field('model').value.trim();
    task(async (id) => {
      let done = 0;
      for (const { row, packets } of plans) {
        const parts = [];
        for (const pkt of packets) {
          if (!live(id)) return;
          message(
            '正在評量第 ' +
              (done + 1) +
              '／' +
              plans.length +
              ' 人 · 第 ' +
              (parts.length + 1) +
              '／' +
              packets.length +
              ' 批',
          );
          const key = provider === 'ollama' ? '' : credentials.read(provider);
          check(provider === 'ollama' || key, '模型金鑰已清除，請重新設定並核對預覽。');
          const request = {
            ...target(row),
            action: 'model',
            settings: set,
            provider,
            model,
            key,
            consent: true,
            ...pkt,
          };
          const response = cloud && provider === 'ollama' ? await localBrowser(request) : await call(request);
          if (!live(id)) return;
          parts.push(normalizeAnswer(response, pkt.preview.items, set));
        }
        const merged = { items: parts.flatMap((p) => p.items) };
        for (const k of ['praise', 'advice', 'challenge'])
          merged[k] = [...new Set(parts.map((p) => p[k]))].join(' ').slice(0, 300);
        const answer = normalizeAnswer(merged, workOf(row), set);
        const comment = ['優點　' + answer.praise, '建議　' + answer.advice, '挑戰　' + answer.challenge].join(
          '\n',
        );
        row.draft = { settings: set, answer, score: answer.score, comment };
        row.edited = null;
        if (done++ === 0) {
          selected = row;
          $('#laFilter').checked = false;
        }
        draw();
        disable();
      }
      clearPreview();
      message(done + ' 人已產生建議。請逐一核對原文，選擇保存待覆核或教師確認。');
    });
  }
  // A cloud deployment must never ask Apps Script to contact its own loopback.
  async function localBrowser(request) {
    const { preview, model } = request;
    check(/^[a-zA-Z0-9._:/-]{1,90}$/.test(model), '請指定本機模型名稱。');
    try {
      const result = await fetch('http://127.0.0.1:11434/api/generate', {
        method: 'POST',
        credentials: 'omit',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          prompt: learningPrompt(preview),
          format: 'json',
          stream: false,
          options: { temperature: 0 },
        }),
        signal: AbortSignal.timeout(75000),
      });
      if (result.ok) return JSON.parse((await result.json()).response);
    } catch {}
    throw Error('教師瀏覽器無法使用本機模型，請確認模型與來源權限。未改送外部服務。');
  }
  function download() {
    task(async (id) => {
      const fresh = await call({ action: 'read', scope: view.scope });
      if (!live(id)) return;
      check(
        view.rows.length === fresh.rows.length && fresh.rows.every((r, i) =>
          r.tag === view.rows[i]?.tag && r.submission === view.rows[i]?.submission &&
          (r.revision ? r.revision === view.rows[i]?.revision : view.version === fresh.version)),
        '作品已變更，請重新讀取再匯出。',
      );
      const file = new Blob([workbook(learningTables(view))], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const a = node('a');
      a.download = 'MyPad-學習評量.xlsx';
      a.href = URL.createObjectURL(file);
      dlg.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      message('已匯出教師報表，包含待覆核建議。未儲存的手動修改不會匯出。');
    });
  }
  dlg.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dlg.onclose = () => {
    if (!dlg.open && owner) reset();
  };
  return { sync, reset, open, dirty };
}
