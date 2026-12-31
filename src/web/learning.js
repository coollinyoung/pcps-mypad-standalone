// ACT-08 — private board state. Browsers select an index within a checked snapshot,
// never a student account. Do not put the records in boardView or course exports.
import { requireTeacher, requireMember, isTeacher, fail } from './core.js';
import { getParticipation, memberParticipation } from './participation.js';
import { inScope, activityKinds } from './participation-data.js';
import { aiProviderRequest, aiProviderResult } from './ai-provider.js';
import {
  check,
  signals,
  rubric,
  compact,
  modelPacket,
  learningPrompt,
  normalizeAnswer,
} from './learning-rules.js';

function scopeOf(s = {}) {
  const { section = '', kind = 'all', post = '', types = ['post', 'note', 'comment'] } = s;
  check(
    [section, post].every((x) => typeof x === 'string' && x.length <= 200) &&
      Object.keys(activityKinds).includes(kind),
  );
  const selected = ['post', 'note', 'comment'].filter((x) => Array.isArray(types) && types.includes(x));
  check(selected.length, '至少選擇一類作品。');
  return { section, kind, post, types: selected };
}
function policyOf(p = {}) {
  const { mode = 'after', words = [] } = p;
  check(
    ['after', 'gentle', 'review'].includes(mode) &&
      Array.isArray(words) &&
      words.length <= 20 &&
      words.every((x) => typeof x === 'string' && x.trim().length > 0 && x.length <= 20),
    '自訂詞最多 20 個，每個限 20 字。',
  );
  return { mode, words: [...new Set(words.map((w) => w.trim()))] };
}
function maskFor(board, who) {
  const names = new Set();
  for (const m of board.members) {
    for (const name of [m.name, who.displayNames?.get?.(m.sub), m.sub])
      if (typeof name === 'string' && name.trim()) names.add(name.trim());
  }
  for (const p of board.posts) if (p.authorName) names.add(p.authorName);
  const patterns = Array.from(names)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'));
  const namesRE = patterns.length ? new RegExp(patterns.join('|'), 'gi') : null;
  return (text) => {
    const safe = String(text || '').replace(
      /https?:\/\/\S+|www\.\S+|[^\s@]+@[^\s@]+|(?:\+?\d[\d ()-]{6,}\d)|[A-Za-z]\d{9}|[a-z0-9_=-]{24,}/gi,
      '〔已遮蔽〕',
    );
    return (namesRE ? safe.replace(namesRE, '〔代號〕') : safe).trim();
  };
}
// Non-security change detector. Permissions, roster and writes are checked independently.
function mark(value) {
  const s = JSON.stringify(value);
  let a = 5381,
    b = 0;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a, 33) ^ s.charCodeAt(i);
    b = (Math.imul(b, 65599) + s.charCodeAt(i)) | 0;
  }
  return [s.length, a, b].join('.');
}
// Only the teacher receives these labels. Never copy excluded text to rows or model packets.
function submissionLabels(board, scope, subs, rows, now) {
  const roster = new Map(subs.map((sub, index) => [sub, index]));
  const visible = new Set(board.sections.filter(s => !s.hidden && !s.archived && !s.deletedAt).map(s => s.id));
  const labels = rows.map(() => new Set());
  for (const p of board.posts) {
    if ((scope.post && p.id !== scope.post) ||
        !inScope({section:p.sectionId, sticky:p.whiteboardEnabled, poll:p.poll, sketch:p.sketch}, scope)) continue;
    const reason = p.deletedAt ? '已移除' : p.status === 'pending' ? '待審核' :
      p.status === 'rejected' ? '未通過審核' : p.hiddenByTeacher || !visible.has(p.sectionId) ? '已隱藏' :
      Date.parse(p.displayWindow?.startAt) > now ? '尚未開放' :
      Date.parse(p.displayWindow?.endAt) <= now ? '已過顯示時間' : '';
    function add(item) {
      const label = item.deletedAt ? '已移除' : reason;
      if (label) labels[roster.get(item.authorSub)]?.add(label);
    }
    if (scope.types.includes('post')) add(p);
    if (scope.types.includes('comment')) (p.comments || []).forEach(add);
    if (scope.types.includes('note') && p.whiteboardEnabled) (p.stickyNotes || []).forEach(add);
  }
  for (const row of rows) {
    const list = [...labels[row.index]];
    if (row.items.length) list.unshift('已繳交');
    row.submission = list.join('、') || '尚未繳交';
  }
}

function snapshot(board, who, scope, mine = false) {
  const subs = [];
  const data = mine ? memberParticipation(board, who, subs) : getParticipation(board, who, Date.now(), subs);
  const policy = policyOf(board.learning?.policy),
    mask = maskFor(board, who);
  const rows = data.students.map(({ name }, index) => ({ name, index, items: [], raw: [], seen: new Set() }));
  const rawPosts = new Map(board.posts.map((p) => [p.id, p]));
  const posts = data.posts.filter((p) => inScope(p, scope) && (!scope.post || p.id === scope.post));
  if (!mine && scope.post && !posts.length) fail('INVALID_INPUT', '指定貼文已不在目前範圍。');
  for (const p of posts) {
    const source = rawPosts.get(p.id);
    const body = [source.title, source.body].filter(Boolean).join('\n');
    function add(index, type, target, text, context = '', insufficient = false, time = '') {
      const row = rows[index];
      if (!row) return;
      const k = compact(text);
      // Detect replaced attachments without putting file metadata in the preview or model prompt.
      row.raw.push([
        type,
        p.id,
        target,
        text,
        context,
        insufficient,
        (source.attachments || []).map((f) => f.id || f.url || f.name),
      ]);
      const flags = signals(text, policy, k.length >= 4 && row.seen.has(k));
      if (type === 'post' && source.title && source.body) {
        for (const part of [source.title, source.body])
          for (const flag of signals(part, policy)) if (!flags.includes(flag)) flags.push(flag);
      }
      row.seen.add(k);
      const safe = mask(text);
      row.items.push({
        id: row.items.length + 1,
        type,
        post: p.id,
        target,
        text: safe.slice(0, 2400),
        context: mask(context).slice(0, 1200),
        flags,
        time,
        insufficient: insufficient || !safe || safe.length > 2400 || context.length > 1200,
      });
    }
    if (scope.types.includes('post'))
      add(p.owner, 'post', '', body, '', !source.body?.trim() && !!source.attachments?.length, p.time);
    if (scope.types.includes('note')) {
      const notes = new Map((source.stickyNotes || []).map((x) => [x.id, x]));
      for (const n of p.notes) add(n.by, 'note', n.id, notes.get(n.id)?.body || '', body, false, n.time);
    }
    if (scope.types.includes('comment')) {
      const comments = new Map((source.comments || []).filter((x) => !x.deletedAt).map((x) => [x.id, x]));
      for (const c of p.comments) {
        const msg = comments.get(c.id),
          parent = comments.get(msg?.parentId);
        const context = parent ? '上層留言：' + String(parent.body) + '\n原貼文：' + body : body;
        add(c.by, c.reply ? 'reply' : 'comment', c.id, msg?.body || '', context, c.reply && !parent, c.time);
      }
    }
  }
  if (!mine) submissionLabels(board, scope, subs, rows, Date.parse(data.asOf));
  for (const row of rows) {
    const timed = row.items
      .filter((x) => Date.parse(x.time))
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    for (let i = 4; i < timed.length; i++)
      if (Date.parse(timed[i].time) - Date.parse(timed[i - 4].time) < 10000 && !timed[i].flags.includes('重複'))
        timed[i].flags.push('重複');
    row.tag = mark(row.raw);
    delete row.raw;
    delete row.seen;
    const matches = (board.learning?.records || []).filter(
      (r) => r.sub === subs[row.index] && JSON.stringify(r.scope) === JSON.stringify(scope),
    );
    row.history = matches.map(({ time, score, confirmed, shared }) => ({ time, score, confirmed, shared }));
    const prev = matches.at(-1);
    // A04. Recheck the selected member, work, model preview, policy and latest assessment.
    if (!mine) row.revision = mark([board.id, subs[row.index], row.name, scope, policy, row.tag, row.items, prev]);
    row.stale = !!prev && prev.tag !== row.tag;
    if (prev && !row.stale) {
      const { sub, scope: ignored, ...record } = prev;
      row.record = record;
    }
  }
  return { subs, mask, view: { rows, scope, policy, version: data.version, nextChange: data.nextChange } };
}
function safeRubric(raw, mask) {
  const r = rubric(raw);
  r.goal = mask(r.goal);
  return r;
}
function checkedRow(board, who, input) {
  requireTeacher(board, who);
  if (input.revision === undefined && input.version !== board.version) fail('BOARD_STATE_CONFLICT', '看板已更新，請重新載入評量後再試。');
  const snap = snapshot(board, who, scopeOf(input.scope)),
    row = snap.view.rows[input.index];
  if (input.revision !== undefined && (!row || row.revision !== input.revision))
    fail('BOARD_STATE_CONFLICT', '作品、規則或覆核紀錄已變更。請先保留評語，再重新讀取核對。');
  check(Number.isInteger(input.index) && row && row.tag === input.tag, '作品或學生已變更，請重新讀取。');
  return { ...snap, row };
}
export function prepareLearning(board, who, input) {
  const { row, mask } = checkedRow(board, who, input);
  const { provider, model, key, offset } = input;
  check(
    input.consent === true && Number.isInteger(offset) && offset >= 0 && offset % 8 === 0,
    '請先核對預覽並確認傳送。',
  );
  const settings = safeRubric(input.settings, mask);
  const packet = modelPacket(row, settings, offset);
  check(
    input.preview &&
      input.preview.rubric?.goal === settings.goal &&
      input.preview.rubric.grade === settings.grade &&
      input.preview.rubric.interaction === settings.interaction &&
      JSON.stringify(input.preview.rubric.weights) === JSON.stringify(settings.weights) &&
      JSON.stringify(input.preview.items?.map((x) => [x.id, x.text, x.context, x.type])) ===
        JSON.stringify(packet.items.map((x) => [x.id, x.text, x.context, x.type])),
    '預覽已變更，請再次核對。',
  );
  const prompt = learningPrompt(packet);
  let request;
  if (provider === 'ollama') {
    check(/^[a-zA-Z0-9._:/-]{1,90}$/.test(model || ''), '請指定本機模型名稱。');
    request = {
      url: 'http://127.0.0.1:11434/api/generate',
      headers: {},
      payload: { model, prompt, format: 'json', stream: false, options: { temperature: 0 } },
    };
  } else request = aiProviderRequest({ provider, model, key }, prompt);
  return { request, packet, provider };
}
export function finishLearning({ provider, packet }, status, response) {
  check(
    (provider !== 'ollama' || status === 200) && typeof response === 'string' && response.length < 500000,
    '模型未完成評量，請核對模型、金鑰或連線再試。',
  );
  // Service failures have already been reduced to a safe, actionable message.
  const text = provider === 'ollama' ? null : aiProviderResult(provider, status, response, true);
  let answer;
  try {
    answer = JSON.parse(provider === 'ollama' ? JSON.parse(response).response : text);
  } catch {
    fail('AI_PROVIDER', '模型回覆格式不完整，請重試。');
  }
  return normalizeAnswer(answer, packet.items, packet.rubric);
}
export function learning(board, who, input = {}) {
  if (input.action === 'mine') {
    requireMember(board, who);
    if (isTeacher(board, who)) return [];
    const own = (board.learning?.records || []).filter((r) => r.sub === who.sub);
    const current = new Map(own.map((r) => [JSON.stringify(r.scope), r]));
    const mine = [];
    for (const r of current.values()) {
      if (!r.confirmed || !r.shared) continue;
      // Build the same private snapshot, but project only this member's confirmed result.
      if (r.scope.post && !board.posts.some((p) => p.id === r.scope.post && !p.deletedAt)) continue;
      const { view, subs } = snapshot(board, who, r.scope, true);
      const row = view.rows[subs.indexOf(who.sub)];
      if (row?.tag === r.tag)
        mine.push({ score: r.score, comment: r.comment, time: r.time, goal: r.settings.goal });
    }
    return mine;
  }
  requireTeacher(board, who);
  if (input.action === 'read') return snapshot(board, who, scopeOf(input.scope)).view;
  if (input.action === 'preview') {
    const { mask } = checkedRow(board, who, input);
    return safeRubric(input.settings, mask);
  }
  if (input.action === 'model') return prepareLearning(board, who, input);
  if (input.action === 'policy' && input.version !== board.version) fail('BOARD_STATE_CONFLICT', '看板已變更，請重新載入。');
  const old = board.learning || { records: [] };
  if (input.action === 'policy') {
    board.learning = { ...old, policy: policyOf(input.policy) };
  } else {
    check(['save', 'withdraw'].includes(input.action));
    const { row, view, subs, mask } = checkedRow(board, who, input);
    const sub = subs[input.index],
      scope = view.scope;
    let records = old.records.slice();
    if (input.action === 'withdraw') {
      const record = records
        .slice()
        .reverse()
        .find((r) => r.sub === sub && JSON.stringify(r.scope) === JSON.stringify(scope));
      check(record);
      records = records.map((r) => (r === record ? { ...r, confirmed: false, shared: false } : r));
    } else {
      const { score, comment, confirmed, shared, answer } = input;
      check(
        row.items.length && Number.isInteger(score) && score >= 1 && score <= 10,
        '請輸入 1 至 10 的整數。',
      );
      check(
        typeof comment === 'string' && comment.trim() && comment.length <= 1200,
        '請填寫總評語，最多 1,200 字。',
      );
      check(confirmed === true || !shared, '確認後才能提供給本人。');
      const settings = safeRubric(input.settings, mask);
      const result = answer
        ? normalizeAnswer(
            answer,
            row.items.filter((x) => x.text && !x.insufficient),
            settings,
          )
        : null;
      check(confirmed === true || result?.score, '缺乏評量依據，請先人工覆核。');
      const entry = {
        sub,
        scope,
        tag: row.tag,
        time: new Date().toISOString(),
        score,
        comment: comment.trim(),
        confirmed: confirmed === true,
        shared: confirmed === true && shared === true,
        settings,
        answer: result,
      };
      // Keep one detailed rubric per scope. Historical scores do not duplicate original work.
      records = records.map((r) =>
        r.sub === sub && JSON.stringify(r.scope) === JSON.stringify(scope)
          ? { ...r, answer: null, shared: false }
          : r,
      );
      records.push(entry);
      // 只把這篇作品本人的核對結果留在教師可讀的重交紀錄。
      const version = scope.post && board.posts.some(p => p.id === scope.post && p.authorSub === sub)
        && board.lesson?.history?.find(h => h.id === scope.post)?.versions.at(-1);
      if (version) version.assessment = {
        score: entry.score, comment: entry.comment, confirmed: entry.confirmed,
        ai: entry.answer?.score || null, time: entry.time,
      };
      const history = records.filter((r) => r.sub === sub);
      if (history.length > 12) records = records.filter((r) => r !== history[0]);
    }
    check(JSON.stringify(records).length < 1500000, '評量紀錄已達容量上限，請分板進行。');
    board.learning = { ...old, records };
  }
  board.version++;
  const saved = { saved: true, version: board.version };
  if (input.revision !== undefined && input.action !== 'policy')
    saved.revision = snapshot(board, who, scopeOf(input.scope)).view.rows[input.index].revision;
  return saved;
}
