import { modes, phases, activities } from './lesson-rules.js';
import { workbook } from './share-data.js';
import { activityNow, taipeiInput, inputInstant } from './activity-time.js';
import { modelSession } from './model-key.js';

const node = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
function button(label, fn, style = '') {
  const el = node('button', label, style);
  el.type = 'button';
  el.onclick = fn;
  return el;
}
function select(label, items, value, change) {
  const el = node('select');
  el.setAttribute('aria-label', label);
  for (const [k, v] of Object.entries(items)) el.add(new Option(v, k));
  el.value = value;
  if (change) el.onchange = () => change(el.value);
  return el;
}
function check(label, value, change) {
  const el = node('label'),
    box = node('input');
  box.type = 'checkbox';
  box.checked = !!value;
  box.onchange = () => change(box.checked);
  el.append(box, ' ' + label);
  return el;
}
const field = (label, input) => {
  const l = node('label', label + ' ');
  l.append(input);
  return l;
};
const block = (...items) => {
  const r = node('div', null, 'lc-row');
  r.append(...items);
  return r;
};
const needed = (r) => r.state === '未交' || r.state === '退回';
const percent = (list) =>
  list.length ? Math.round((100 * list.filter((r) => r.state === '已交').length) / list.length) + '%' : '—';
const counts = (list) => {
  const m = new Map();
  for (const s of list) if (s?.trim()) m.set(s, (m.get(s) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const styleText = `
#lessonPanel{width:min(1040px,96vw);max-width:96vw;max-height:92dvh;border:0;border-radius:20px;background:#f6f9fb;color:#163348;padding:0;box-shadow:0 20px 80px #102c4852;font:16px/1.55 system-ui,sans-serif}
#lessonPanel::backdrop{background:#081e32a1}
#lessonPanel header{display:flex;align-items:center;justify-content:space-between;gap:8px;position:static;background:white;color:#17374b;padding:14px 18px}
#lessonPanel h2,#lessonPanel h3{margin:4px 0;line-height:1.4;color:#17374b}
#lessonPanel h2{font-size:1.35em}
#lessonPanel h3{font-size:1.05em}
#lessonPanel .lc-body{padding:16px 20px;overflow-wrap:anywhere}
#lessonPanel .lc-row,#lessonLive{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}
#lessonPanel .lc-row[hidden],#lessonLive[hidden],#lessonClock[hidden]{display:none!important}
#lessonPanel nav{display:flex;gap:6px;overflow:auto;padding:10px 14px;background:#e8f0f4}
#lessonPanel button,#lessonPanel select,#lessonPanel input,#lessonPanel textarea,#lessonLive button{font:inherit;line-height:1.35;min-height:42px;max-width:100%;width:auto;border-radius:10px;border:1px solid #bad1dc;color:#194052;background:white;padding:8px 12px;box-shadow:none}
#lessonPanel button,#lessonLive button{cursor:pointer;font-weight:600}
#lessonPanel nav button{flex:none}
#lessonPanel button:hover,#lessonPanel button:focus-visible,#lessonLive button:hover{border-color:#008477;background:#dff5f1;color:#103d42}
#lessonPanel button.prime,#lessonLive button{background:#09685e;color:white}
#lessonPanel [disabled]{opacity:.55;cursor:default}
#lessonPanel input[type=checkbox]{width:18px;height:18px;min-height:0;accent-color:#09685e;vertical-align:middle}
#lessonPanel label{display:block;margin:6px 0;max-width:100%;font-weight:500}
#lessonPanel textarea{width:100%;display:block;min-height:78px;resize:vertical}
#lessonPanel table{border-collapse:collapse;white-space:nowrap;width:100%;font-size:.94em;background:white}
#lessonPanel th,#lessonPanel td{padding:10px;text-align:left;border-bottom:1px solid #dee7eb}
#lessonPanel th{background:#e2efef;color:#18454a}
#lessonPanel .lc-scroll{overflow:auto;max-height:45dvh;border-radius:10px}
#lessonPanel progress{width:100%;accent-color:#08756a;height:16px}
#lessonPanel .lc-stat{background:white;border:1px solid #dddfea;border-radius:12px;padding:12px;flex:1;min-width:86px}
#lessonPanel .lc-stat b{display:block;font-size:1.65em;color:#075f59}
#lessonPanel .lc-note{color:#526678;font-size:.95em;margin:8px 0}
#lessonPanel .lc-status:not(:empty){padding:10px 18px;background:#fff3ce;color:#62431c}
#lessonPanel .lc-paper{background:white;border:1px solid #d4e3e5;padding:14px;border-radius:12px;margin:12px 0;white-space:pre-wrap}
#lessonPanel output,#lessonClock{font:700 1.2em/1.5 system-ui;font-variant-numeric:tabular-nums}
#lessonClock{position:fixed;top:calc(12px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:120;background:#124046;color:#fff;pointer-events:none;border-radius:32px;padding:6px 15px;max-width:92vw;white-space:nowrap}
#lessonPanel output.urgent,#lessonClock.urgent{background:#9d2a18;color:white;border-radius:12px;padding:5px 12px}
#lessonLive{width:fit-content;max-width:100%;background:#f4fbfb;color:#153d47;padding:8px 12px;border-radius:12px;overflow-wrap:anywhere}
#lessonPanel.lc-screen{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;font-size:clamp(16px,2vw,30px)}
#lessonPanel.lc-screen nav{display:none}
@media(max-width:600px){#lessonPanel .lc-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}#lessonPanel .lc-stats .lc-stat:last-child{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between}#lessonPanel .lc-stats .lc-stat b{font-size:1.27em}#lessonPanel nav{display:grid;grid-template-columns:repeat(3,1fr);padding:8px;gap:4px}#lessonPanel nav button{padding:6px 2px;font-size:14px}#lessonPanel .lc-body{padding:12px}#lessonPanel header{padding:10px 12px}#lessonPanel .lc-stat{padding:8px}#lessonClock{font-size:14px;top:auto;bottom:8px}}
`;
export function setupLesson({ api, context, refresh, showPost, edit, assess }) {
  const doc = document,
    dialog = node('dialog'),
    live = node('div'),
    clock = node('div');
  const launcher = button('課堂教學', () => open('progress'));
  launcher.id = 'lessonButton';
  launcher.hidden = true;
  doc.getElementById('participationButton').after(launcher);
  dialog.id = 'lessonPanel';
  dialog.setAttribute('aria-label', '課堂教學');
  live.id = 'lessonLive';
  clock.id = 'lessonClock';
  live.hidden = clock.hidden = true;
  doc.getElementById('description').after(live);
  const header = node('header'),
    nav = node('nav'),
    status = node('div', '', 'lc-status'),
    body = node('div', null, 'lc-body');
  status.setAttribute('role', 'status');
  dialog.append(header, nav, status, body);
  doc.head.append(node('style', styleText));
  doc.body.append(dialog, clock);
  let key = '',
    tab = '',
    column = '',
    incomplete = false,
    screen = false,
    seq = 0,
    data = null,
    postId = '',
    lastLive = '',
    busy = false;
  let posted = '',
    draft = {},
    hint = '',
    beepEnd = 0,
    wasRunning = false,
    ac,
    refreshAt = 0;
  const current = () => {
    const c = context();
    return c.token && c.subject && !c.inactive && c.board?.role && !c.board.deleted
      ? JSON.stringify([c.token, c.subject, c.boardId, c.board.role])
      : '';
  };
  const call = (action, args = {}) =>
    api('lessonControl', context().token, { action, rev: data?.rev || 0, ...args });
  const message = (e) => (status.textContent = e?.message || '請稍後重新整理課堂。');
  function close() {
    ++seq;
    busy = false;
    if (dialog.open) dialog.close();
    screen = false;
    dialog.classList.remove('lc-screen');
    data = null;
    body.replaceChildren();
    status.textContent = '';
    hint = '';
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  function reset() {
    close();
    live.hidden = clock.hidden = launcher.hidden = true;
    live.replaceChildren();
    lastLive = key = posted = postId = column = '';
    draft = {};
    incomplete = false;
    wasRunning = false;
  }
  function open(page) {
    if (!key || key !== current()) return;
    doc.getElementById('functionDrawer')?.close();
    if (!dialog.open) dialog.showModal();
    tab = page;
    status.textContent = '';
    body.replaceChildren();
    if (tab === 'student') student();
    else load();
  }
  async function load(quiet = false) {
    if (!dialog.open || busy || !key || key !== current() || tab === 'student') return;
    const run = ++seq,
      owner = key;
    refreshAt = Date.now();
    try {
      const result = await call('read', { column });
      if (run !== seq || owner !== current() || !dialog.open) return;
      data = result;
      if (!quiet) status.textContent = '';
      draw();
    } catch (e) {
      if (run === seq) {
        message(e);
        column = '';
        head();
      }
    }
  }
  async function save(action, args = {}, next) {
    if (busy || !key || key !== current()) return;
    const run = ++seq,
      owner = key;
    busy = true;
    status.textContent = '正在儲存…';
    try {
      await call(action, args);
      if (owner !== current()) return;
      await refresh();
      if (owner !== current() || run !== seq) return;
      busy = false;
      if (action === 'respond') {
        draft = {};
        close();
        return;
      }
      if (next) next();
      await load();
      if (dialog.open && !status.textContent)
        status.textContent = action === 'remind' ? '已提醒目前尚未完成的學生。' : '已儲存課堂設定。';
    } catch (e) {
      if (run === seq) message(e);
    } finally {
      if (run === seq) busy = false;
    }
  }
  function head() {
    const student = tab === 'student';
    header.replaceChildren(
      node('h2', student ? '今天的學習回饋' : screen ? '全班學習進度' : '課堂教學'),
      button('關閉', close),
    );
    nav.replaceChildren();
    nav.hidden = student;
    nav.style.display = student ? 'none' : '';
    if (!student)
      for (const [id, title] of Object.entries({
        progress: '全班進度',
        phase: '教學階段',
        rules: '作品公開與分組',
        work: '退回與重交',
        time: '課堂倒數',
        exit: '離堂回饋',
      })) {
        nav.append(
          button(
            title,
            () => {
              if (!busy) open(id);
            },
            tab === id ? 'prime' : '',
          ),
        );
      }
    nav.querySelector('.prime')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function draw() {
    const y = dialog.scrollTop,
      old = body.querySelector('.lc-scroll'),
      x = old?.scrollLeft || 0,
      top = old?.scrollTop || 0;
    dialog.classList.toggle('lc-screen', screen);
    head();
    body.replaceChildren();
    ({ progress, phase, rules, work, time, exit })[tab]();
    dialog.scrollTop = y;
    const grid = body.querySelector('.lc-scroll');
    if (grid) {
      grid.scrollLeft = x;
      grid.scrollTop = top;
    }
  }
  const note = (t) => body.append(node('p', t, 'lc-note'));
  const columns = () => Object.fromEntries([['', '整張看板'], ...data.sections.map((s) => [s.id, s.name])]);
  const post = (id) =>
    context().board.posts.find((p) => p.id === id) || context().board.teacherPosts?.find((p) => p.id === id);
  function progress() {
    const rows = data.rows,
      joined = rows.filter((r) => r.state !== '未加入'),
      active = joined.filter((r) => r.state !== '不適用');
    const sent = active.filter((r) => r.state === '已交').length;
    const stats = block();
    stats.classList.add('lc-stats');
    for (const [label, n] of [
      ['名冊', rows.length],
      ['已加入', joined.length],
      ['近期連線', joined.filter((r) => r.recent).length],
      ['已交', sent],
      ['待審', active.filter((r) => r.state === '待審').length],
      ['未交', active.filter((r) => r.state === '未交').length],
      ['退回', active.filter((r) => r.state === '退回').length],
    ]) {
      const card = node('div', label, 'lc-stat');
      card.append(node('b', n));
      stats.append(card);
    }
    const bar = node('progress');
    bar.max = active.length || 1;
    bar.value = sent;
    const controls = block(
      select('統計欄位', columns(), column, (v) => {
        column = v;
        load();
      }),
      button(screen ? '結束匿名投影' : '匿名投影', () => {
        screen = !screen;
        draw();
      }),
      button('更新', () => load()),
    );
    body.append(
      controls,
      stats,
      node('h3', '繳交率 ' + percent(active) + '　' + sent + ' / ' + active.length),
      bar,
    );
    note(
      '整張看板以至少一篇已發布作品計算。待審另列，未加入和不適用者不列入分母。近期連線為最近 2 分鐘內有回應。',
    );
    const groups = [...new Set(active.map((r) => r.group || '未分組'))];
    const compare = block();
    for (const [i, g] of groups.entries()) {
      const list = active.filter((r) => (r.group || '未分組') === g);
      compare.append(node('strong', (screen ? '組別 ' + (i + 1) : g) + '　' + percent(list) + '　'));
    }
    body.append(compare);
    const scores = block();
    for (const item of data.totals) {
      if (!item.total) continue;
      const caption =
        (screen ? '欄位 ' + (data.totals.indexOf(item) + 1) : item.name) +
        ' · ' +
        item.sent +
        '/' +
        item.total;
      scores.append(
        screen
          ? node('span', caption)
          : button(caption, () => {
              column = item.id;
              load();
            }),
      );
    }
    if (scores.childNodes.length) body.append(node('h3', '各欄完成進度'), scores);
    if (screen) return;
    const selected = incomplete ? rows.filter(needed) : rows;
    const titles = ['座號', '姓名', '組別', '繳交', '留言', '按讚', '互評', '評量'];
    const values = (r) => [
      r.number || '—',
      r.name,
      r.group || '—',
      r.state,
      r.comments ?? '—',
      r.likes ?? '—',
      r.peer || '—',
      r.score ?? '—',
    ];
    const grid = node('table'),
      tr = node('tr'),
      wrap = node('div', null, 'lc-scroll');
    for (const t of [...titles, '作品']) tr.append(node('th', t));
    grid.append(tr);
    for (const r of selected) {
      const row = node('tr');
      const [number, ...fields] = values(r);
      const seat = node('td');
      if (r.state === '未加入') seat.textContent = '—';
      else {
        const assign = button(number === '—' ? '設定' : number, () => {
          const next = prompt('設定 ' + r.name + ' 的座號，留空可清除。', r.number);
          if (next !== null)
            save('seat', { version: data.version, index: rows.indexOf(r), name: r.name, number: next });
        });
        assign.setAttribute('aria-label', '設定座號 ' + r.name);
        seat.append(assign);
      }
      row.append(seat);
      for (const v of fields) row.append(node('td', v));
      const cell = node('td');
      for (const id of r.posts || [])
        cell.append(
          button(post(id)?.title || '查看', () => {
            const p = post(id);
            if (p) {
              close();
              showPost(p);
            } else message(Error('請重新整理看板。'));
          }),
        );
      row.append(cell);
      grid.append(row);
    }
    wrap.append(grid);
    body.append(
      block(
        check('只看未完成', incomplete, (v) => {
          incomplete = v;
          draw();
        }),
        button('提醒未完成者', () => save('remind', { column }), 'prime'),
        button('匯出 Excel', () => download({ 學習進度: [titles, ...selected.map(values)] })),
      ),
      wrap,
    );
    if (!selected.length) note(incomplete ? '沒有尚未完成的學生。' : '目前尚無名冊或加入紀錄。');
  }
  function download(sheets) {
    const a = node('a');
    a.href = URL.createObjectURL(
      new Blob([workbook(sheets)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    a.download = 'MyPad-課堂教學.xlsx';
    dialog.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function phase() {
    const picks = block(),
      tasks = select(
        '互評任務',
        Object.fromEntries([['', '請指定互評任務'], ...data.tasks.map((t) => [t.id, t.title])]),
        data.tasks.find((t) => t.open)?.id || '',
      );
    body.append(node('h3', '目前階段 · ' + (phases[data.phase]?.[0] || '自由教學')));
    note('切換會套用本階段設定並暫時清除各欄公開例外。原有審核要求與活動時段仍生效。');
    const apply = (id, custom) =>
      save('phase', { phase: id, task: tasks.value, custom }, () => {
        if (id === 'reflect') {
          tab = 'progress';
          screen = true;
        }
        if (id === 'explain') {
          close();
          doc.getElementById('wallInkButton')?.click();
        }
      });
    for (const [id, [name]] of Object.entries(phases))
      picks.append(button(name, () => apply(id), id === data.phase ? 'prime' : ''));
    body.append(picks, field('同儕互評', tasks));
    if (!data.tasks.length) note('先到看板工具建立互評任務，即可在此指定。');
    if (data.previous) body.append(button('復原切換前設定', () => save('undo')));
    if (data.phase === 'end') note('課程已結束，請到班級與資料備份這次的作品。');
    const custom = node('div', null, 'lc-paper');
    const which = select(
      '自訂教學階段',
      Object.fromEntries(Object.entries(phases).map(([id, p]) => [id, p[0]])),
      data.phase || 'answer',
      setup,
    );
    function setup() {
      const id = which.value,
        [, mode, posting, comments, groups, peer] = phases[id];
      const values = { mode, posting, comments, groups, peer, ...data.presets[id] };
      custom.replaceChildren(
        node('h3', '自訂階段'),
        which,
        block(
          select(
            '作品顯示',
            Object.fromEntries(Object.entries(modes).filter(([k]) => k !== 'timed')),
            values.mode,
            (v) => (values.mode = v),
          ),
        ),
      );
      const row = block();
      for (const [k, label] of Object.entries({
        posting: '投稿與活動',
        comments: '留言與按讚',
        groups: '小組隔離',
        peer: '指定互評',
      }))
        row.append(check(label, values[k], (v) => (values[k] = v)));
      custom.append(
        row,
        button('儲存並套用', () => apply(id, values), 'prime'),
      );
    }
    setup();
    body.append(custom);
  }
  function rules() {
    const which = select('適用欄位', columns(), column, (v) => {
      column = v;
      draw();
    });
    const value = column ? data.columns.find((c) => c.id === column) || { mode: 'inherit' } : data.rule;
    const when = node('input');
    when.type = 'datetime-local';
    when.step = '1';
    if (value.at) when.value = taipeiInput(new Date(value.at).toISOString());
    const dateLabel = field('臺北時間', when);
    dateLabel.hidden = value.mode !== 'timed';
    const mode = select(
      '顯示方式',
      column ? { inherit: '沿用整張看板', ...modes } : modes,
      value.mode,
      (v) => (dateLabel.hidden = v !== 'timed'),
    );
    body.append(
      node('h3', '學生作品顯示方式'),
      block(which, mode),
      dateLabel,
      button(
        '套用公開規則',
        () => {
          try {
            save('visibility', {
              mode: mode.value,
              column,
              at: mode.value === 'timed' ? Date.parse(inputInstant(when.value)) : null,
            });
          } catch (e) {
            message(e);
          }
        },
        'prime',
      ),
    );
    note('教師教材仍可見。公開以通過審核為前提，交齊以該欄可投稿的已加入學生計算。指定欄優先於整張看板。');
    note('目前整張看板 · ' + modes[data.rule.mode]);
    for (const c of data.columns) if (columns()[c.id]) note(columns()[c.id] + ' · ' + modes[c.mode]);
    body.append(
      node('h3', '小組討論 · ' + (data.groups ? '已隔離' : '全班可讀')),
      block(
        button('僅限各組閱讀', () => save('groups', { enabled: true })),
        button('公開各組成果', () => save('groups', { enabled: false })),
      ),
    );
    note('依學生分組指定討論欄。共用欄全班可讀，公開成果時仍遵守作品公開規則。');
  }
  async function work() {
    const list = data.works.filter((w) => post(w.id));
    if (!list.length) {
      note('學生投稿後，可在這裡核准或退回作品。');
      return;
    }
    if (!list.some((w) => w.id === postId)) postId = list[0].id;
    const choices = Object.fromEntries(
      list.map((w) => {
        const p = post(w.id);
        return [
          w.id,
          (p.authorName || '同學') +
            ' · ' +
            p.title +
            ' · ' +
            ({ pending: '待審', published: '已交', rejected: '退回' }[w.status] || w.status),
        ];
      }),
    );
    body.append(
      select('學生作品', choices, postId, (v) => {
        postId = v;
        draw();
      }),
    );
    const p = post(postId),
      item = list.find((w) => w.id === postId);
    const req = { post: postId, revision: item.revision };
    const run = ++seq;
    try {
      const h = await call('history', req);
      if (run !== seq || key !== current()) return;
      const fmt = (v) => new Date(v).toLocaleString('zh-TW');
      const content = (v) => (v.title || '') + '\n' + (v.body || '');
      body.append(node('h3', '首次繳交 · ' + fmt(p.createdAt)));
      if (!h.versions.length) body.append(node('div', content(p), 'lc-paper'));
      h.versions.forEach((v, j) => {
        const box = node('div', null, 'lc-paper');
        box.append(node('strong', '第 ' + (j + 1) + ' 稿 · ' + fmt(v.at)), node('p', content(v)));
        if (j)
          box.append(
            node('small', content(v) === content(h.versions[j - 1]) ? '文字未變更' : '本次有修改文字'),
          );
        if (v.reason) box.append(node('p', '退回 · ' + v.reason + '\n建議 · ' + v.advice));
        if (v.assessment)
          box.append(
            node(
              'p',
              (v.assessment.ai ? 'AI 建議 ' + v.assessment.ai + ' 分 · ' : '') +
                (v.assessment.confirmed ? '教師已確認' : '待覆核') +
                ' ' +
                v.assessment.score +
                ' 分\n' +
                v.assessment.comment,
            ),
          );
        if (v.score) box.append(node('b', '確認分數 · ' + v.score));
        body.append(box);
      });
      const row = block(
        button('查看原作', () => {
          close();
          showPost(p);
        }),
      );
      body.append(row);
      if (h.returned) {
        note('已通知作者，等待修改後重新繳交。');
        return;
      }
      if (!item.approved || p.status !== 'published')
        row.append(button('教師核准', () => save('approve', req)));
      if (p.status === 'published')
        row.append(
          button('AI 重新評量', () => {
            close();
            assess(p.id);
          }),
        );
      if (h.versions.some((v) => v.resubmitted)) {
        const score = select(
          '教師最終分數',
          Object.fromEntries(Array.from({ length: 10 }, (_, j) => [j + 1, j + 1 + ' 分'])),
          String(h.final || ''),
        );
        body.append(
          block(
            field('教師覆核', score),
            button('確認分數', () => save('final', { ...req, score: Number(score.value) })),
          ),
        );
      }
      const reason = node('textarea'),
        advice = node('textarea');
      reason.maxLength = 300;
      advice.maxLength = 600;
      body.append(
        field('退回原因', reason),
        field('修改建議', advice),
        button(
          '私下退回給作者',
          () => save('return', { ...req, reason: reason.value, advice: advice.value }),
          'prime',
        ),
      );
    } catch (e) {
      if (run === seq) message(e);
    }
  }
  function soundReady() {
    try {
      ac ||= new AudioContext();
      ac.resume().catch(() => {});
    } catch {}
  }
  function tick() {
    if (!key || current() !== key) return;
    const t = dialog.open && tab === 'time' && data ? data.timer : context().board.lesson?.timer;
    clock.hidden = !t;
    if (!t) {
      wasRunning = false;
      return;
    }
    const n = Math.max(0, Math.ceil((t.paused ?? t.end - activityNow()) / 1000));
    const v =
      activities[t.target] +
      ' · ' +
      (n
        ? (t.paused ? '暫停 ' : '') +
          String(Math.floor(n / 60)).padStart(2, '0') +
          ':' +
          String(n % 60).padStart(2, '0')
        : '已結束');
    for (const output of [clock, dialog.querySelector('output')])
      if (output) {
        if (output.textContent !== v) output.textContent = v;
        output.classList.toggle('urgent', n <= 30);
      }
    if (wasRunning && !n && beepEnd !== t.end && t.sound && ac?.state === 'running') {
      beepEnd = t.end;
      const tone = ac.createOscillator(),
        gain = ac.createGain();
      gain.gain.value = 0.08;
      tone.frequency.value = 760;
      tone.connect(gain);
      gain.connect(ac.destination);
      tone.start();
      tone.stop(ac.currentTime + 0.3);
    }
    wasRunning = n > 0;
  }
  function time() {
    const t = data.timer,
      target = select('到期停止', activities, t?.target || 'posting'),
      mins = node('input');
    mins.type = 'number';
    mins.min = '1';
    mins.max = '1440';
    mins.value = '3';
    let sound = t?.sound ?? false;
    const start = (n) => {
      if (sound) soundReady();
      save('timer', { op: 'start', seconds: n * 60, target: target.value, sound });
    };
    body.append(
      node('h3', '到期自動停止指定活動'),
      block(
        target,
        check('結束提示音', sound, (v) => {
          sound = v;
          if (v) soundReady();
          if (t) save('timer', { op: 'sound' });
        }),
      ),
      block(...[1, 3, 5, 10].map((n) => button(n + ' 分鐘', () => start(n)))),
      block(
        field('自訂分鐘', mins),
        button('開始倒數', () => start(mins.valueAsNumber), 'prime'),
      ),
    );
    if (t) {
      const run = (op) => save('timer', { op });
      body.append(
        node('output'),
        block(
          button(t.paused ? '繼續' : '暫停', () => run(t.paused ? 'resume' : 'pause')),
          button('延長 1 分鐘', () => run('extend')),
          button('結束', () => run('stop')),
          button('解除倒數限制', () => run('clear')),
        ),
      );
      tick();
    }
    note('時間到保留未送出的草稿。重新開始或解除倒數限制後可繼續。提示音需要瀏覽器允許播放。');
  }
  function student() {
    head();
    const round = context().board.lesson?.exit;
    if (!round) {
      close();
      return;
    }
    if (draft.id !== round.id) draft = { id: round.id, learned: '', unclear: '', question: '', level: 0 };
    note(
      round.anonymous
        ? '匿名回饋。老師能查看完成名單，答案不附姓名。請勿填寫可辨識個人的資料。'
        : '記名回饋，只有老師可查看。',
    );
    for (const [k, label] of Object.entries({
      learned: '今天我學到了什麼？',
      unclear: '還有什麼地方不懂？',
      level: '今天的課程我理解多少？',
      question: '我想問老師的問題',
    })) {
      if (k === 'level') {
        const levels = select(
          label,
          {
            0: '請選擇',
            1: '1 · 還不懂',
            2: '2 · 懂一點',
            3: '3 · 懂一半',
            4: '4 · 大致理解',
            5: '5 · 能教同學',
          },
          String(draft.level),
          (v) => (draft.level = Number(v)),
        );
        body.append(field(label, levels));
      } else {
        const input = node('textarea');
        input.maxLength = 400;
        input.value = draft[k];
        input.oninput = () => (draft[k] = input.value);
        body.append(field(label, input));
      }
    }
    body.append(
      button(
        '送出回饋',
        () => {
          if (!draft.learned.trim() || !draft.level) {
            message(Error('請填寫所學並選擇理解程度。'));
            return;
          }
          save('respond', { ...draft });
        },
        'prime',
      ),
    );
  }
  function exit() {
    const e = data.exit;
    if (!e?.open) {
      body.append(
        block(
          button('開始匿名回饋', () => save('openExit', { anonymous: true }), 'prime'),
          button('開始記名回饋', () => save('openExit', { anonymous: false })),
        ),
      );
      note('每次開啟都會開始新一輪。匿名只記錄是否完成，作答不附姓名。');
    }
    if (data.previousExits.length) {
      const prior = select(
        '歷次回饋',
        Object.fromEntries([
          ['', '查看歷次回饋'],
          ...data.previousExits.map((r) => [
            r.id,
            new Date(r.at).toLocaleString('zh-TW') + '（' + r.count + ' 份）',
          ]),
        ]),
        '',
      );
      const results = node('div');
      prior.onchange = async () => {
        const id = Number(prior.value);
        results.replaceChildren();
        if (!id) return;
        try {
          const previous = await call('round', { id });
          if (id !== Number(prior.value) || !results.isConnected) return;
          for (const a of previous.answers)
            results.append(
              node(
                'div',
                (a.name || '匿名') +
                  ' · ' +
                  a.level +
                  ' 分\n' +
                  [a.learned, a.unclear, a.question].join('\n'),
                'lc-paper',
              ),
            );
          if (!previous.answers.length) results.textContent = '這一輪未收到回饋。';
        } catch (e) {
          if (results.isConnected) message(e);
        }
      };
      body.append(block(prior), results);
    }
    if (!e) return;
    const answers = e.answers,
      n = answers.length,
      pending = data.rows.filter((r) => r.state !== '未加入' && !r.done);
    body.append(
      node(
        'h3',
        (e.anonymous ? '匿名' : '記名') + ' · ' + (e.open ? '收集中' : '已結束') + ' · 已收 ' + n + ' 份',
      ),
    );
    if (e.open)
      body.append(
        block(
          button('更新回饋', () => load()),
          button('結束收集', () => save('closeExit')),
        ),
      );
    const avg = n ? (answers.reduce((s, a) => s + a.level, 0) / n).toFixed(1) : '—';
    const stats = [1, 2, 3, 4, 5]
      .map((v) => v + ' 分 ' + answers.filter((a) => a.level === v).length + ' 人')
      .join('、');
    body.append(node('strong', '平均理解度 ' + avg + ' / 5'));
    note(stats);
    note('尚未完成 · ' + (pending.map((r) => r.name).join('、') || '無'));
    if (!n) return;
    for (const [k, title] of [
      ['question', '常見問題'],
      ['unclear', '待釐清概念'],
    ]) {
      body.append(node('h3', title));
      const ranked = counts(answers.map((a) => a[k]));
      note(
        ranked
          .slice(0, 8)
          .map(([s, c]) => s + '（' + c + '）')
          .join('、') || '尚無',
      );
    }
    const details = node('details');
    details.append(node('summary', '逐份查看回饋'));
    for (const a of answers)
      details.append(
        node(
          'div',
          (a.name || '匿名') +
            ' · ' +
            a.level +
            ' 分\n學到　' +
            a.learned +
            '\n疑惑　' +
            a.unclear +
            '\n提問　' +
            a.question,
          'lc-paper',
        ),
      );
    body.append(details);
    const topic = node('textarea');
    topic.maxLength = 320;
    body.append(field('下堂課要釐清的概念（請自行摘要，不含個資）', topic));
    note('只傳理解度統計和你填寫的概念。使用 AI 助教共用金鑰，可能產生費用。');
    const output = node('div');
    const ask = button('AI 下堂課建議', async () => {
      const c = context(),
        owner = key,
        provider = modelSession.provider(c),
        secret = modelSession.read(c, provider);
      if (!secret || !window.isSecureContext) {
        message(Error('請先在安全連線的「AI 共用金鑰」設定服務與金鑰。'));
        return;
      }
      const prompt =
        '全班理解度平均 ' +
        avg +
        ' / 5，' +
        stats +
        '。待釐清概念：' +
        topic.value.trim() +
        '。請以繁體中文提出下堂課的複習、示範、形成性評量各一項具體教學活動。';
      if (!confirm('請確認沒有個資，同意傳送至 ' + provider + '（可能計費）？\n\n' + prompt)) return;
      ask.disabled = true;
      try {
        const reply = await api('aiAssistant', c.token, {
          action: 'generate',
          provider,
          key: secret,
          topic: prompt,
          count: 3,
          sectionCount: 0,
          model: '',
        });
        if (owner === current() && output.isConnected)
          output.replaceChildren(...reply.posts.map((p) => node('div', p.title + '\n' + p.body, 'lc-paper')));
      } catch (e) {
        if (owner === current() && output.isConnected) message(e);
      } finally {
        ask.disabled = false;
      }
    });
    body.append(block(ask), output);
  }
  function sync() {
    const owner = current();
    if (!owner || owner !== key) reset();
    if (!owner) return;
    key = owner;
    const { board } = context(),
      teacher = board.role === 'teacher',
      l = board.lesson || {};
    launcher.hidden = !teacher;
    const liveKey = JSON.stringify([teacher, l.phase, l.notices, l.exit]);
    if (liveKey !== lastLive) {
      lastLive = liveKey;
      live.replaceChildren();
      if (teacher) live.append(button('課堂教學', () => open('progress')));
      if (l.phase) live.append(node('strong', phases[l.phase]?.[0] || ''));
      if (teacher && l.phase === 'end') live.append(node('span', '課程結束，請記得備份。'));
      for (const n of l.notices || []) {
        live.append(node('span', n.text));
        if (n.id)
          live.append(
            button('修改並重交', () => {
              const p = post(n.id);
              if (p) edit(p);
            }),
          );
      }
      if (l.exit) live.append(button('填寫離堂回饋', () => open('student')));
      live.hidden = !live.childNodes.length;
    }
    if (l.exit && tab === 'student' && dialog.open && draft.id !== l.exit.id) {
      close();
    }
    if (
      l.exit &&
      posted !== l.exit.id &&
      !doc.querySelector('dialog[open]') &&
      doc.getElementById('editorOverlay')?.hidden !== false
    ) {
      posted = l.exit.id;
      open('student');
    }
    if (dialog.open && tab === 'student' && !l.exit && !busy) {
      status.textContent = '本輪回饋已結束，文字暫留在此視窗。';
      for (const el of body.querySelectorAll('button')) el.disabled = true;
    }
    tick();
  }
  doc.addEventListener(
    'pointerdown',
    () => {
      if (!ac && context().board?.lesson?.timer?.sound) soundReady();
    },
    { passive: true },
  );
  setInterval(() => {
    if (!key) return;
    if (key !== current()) {
      reset();
      return;
    }
    tick();
    if (
      dialog.open &&
      !doc.hidden &&
      !busy &&
      Date.now() - refreshAt > 8000 &&
      (tab === 'progress' ||
        (tab === 'exit' &&
          data?.exit?.open &&
          !body.querySelector('textarea')?.value &&
          !body.querySelector('details[open]') &&
          !body.querySelector('button:disabled'))) &&
      (tab === 'progress' || !body.contains(doc.activeElement))
    )
      void load(true);
  }, 500);
  return { reset, sync };
}
