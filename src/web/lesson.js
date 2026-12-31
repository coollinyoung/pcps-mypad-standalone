import {
  requireMember,
  requireTeacher,
  isTeacher,
  fail,
  postRevision,
  moderate,
  setBoardSetting,
  boardSettings,
  settingRevision,
  postVisibleAt,
} from './core.js';
import { storedReaction } from './reactions.js';
import { studentKey, sectionGroupAllowed } from './group-access.js';
import { groupRoster } from './groups.js';
import { activities, expired, phases, modes, enrolled, lessonGuard, studentWork } from './lesson-rules.js';

function check(ok, message = '請確認課堂設定後重試。') {
  if (!ok) fail('INVALID_INPUT', message);
}
const has = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
const text = (s, max, required = false) => {
  check(typeof s === 'string' && s.length <= max && (!required || s.trim()), '請填妥必填欄位並確認字數。');
  return s.trim();
};
function available(b) {
  return b.sections.filter((s) => !s.hidden && !s.deletedAt && !s.archived);
}
function progress(b, who, column, online, totals) {
  const members = enrolled(b),
    sections = available(b),
    rows = [];
  const visible = new Set(sections.map((s) => s.id));
  const posts = b.posts.filter((p) => !p.deletedAt && visible.has(p.sectionId) && postVisibleAt(p));
  const outcomes = new Map();
  for (const p of posts) {
    const list = outcomes.get(p.authorSub) || [];
    list.push(p);
    outcomes.set(p.authorSub, list);
  }
  const students = groupRoster(b, who).students;
  for (const s of students) {
    const member = members.find((m) => studentKey(m) === s.key);
    if (!member && s.status === 'joined') continue;
    const name = (who.displayNames?.get?.(member?.sub) || s.name || '未命名學生').replace(
      /\S+@\S+/g,
      '（隱藏信箱）',
    );
    if (!member) {
      rows.push({ name, state: '未加入', group: s.groupName });
      continue;
    }
    const sub = member.sub,
      all = outcomes.get(sub) || [];
    const works = all.filter(
      (p) => (!column || p.sectionId === column) && sectionGroupAllowed(b, member, p.sectionId, false),
    );
    const allowed = (id) => sectionGroupAllowed(b, member, id, false);
    const eligible = column ? allowed(column) : sections.some((s) => allowed(s.id));
    if (totals)
      for (const stat of totals) {
        if (!allowed(stat.id)) continue;
        stat.total++;
        if (all.some((p) => p.sectionId === stat.id && p.status === 'published')) stat.sent++;
      }
    const state = !eligible
      ? '不適用'
      : works.some((p) => p.status === 'published')
        ? '已交'
        : works.some((p) => p.status === 'pending')
          ? '待審'
          : works.length
            ? '退回'
            : '未交';
    const tasks = (b.peerReviews || []).flatMap((a) => a.tasks).filter((t) => t.memberKeys.includes(s.key));
    const selected = posts.filter((p) => !column || p.sectionId === column);
    const finalScore = b.lesson?.history?.find((h) => h.final && works.some((p) => p.id === h.id))?.final;
    const score = [...(b.learning?.records || [])]
      .reverse()
      .find(
        (r) =>
          r.sub === sub &&
          r.confirmed &&
          (!column || r.scope.section === column || works.some((p) => p.id === r.scope.post)),
      );
    rows.push({
      name,
      sub,
      number:
        b.lesson?.seats?.find((v) => v.sub === sub)?.number ||
        member.seatNumber ||
        member.seat ||
        s.seatNumber ||
        '',
      state,
      group: s.groupName,
      recent: online.has(sub),
      posts: works.map((p) => p.id),
      comments: selected.reduce(
        (n, p) => n + (p.comments || []).filter((c) => !c.deletedAt && c.authorSub === sub).length,
        0,
      ),
      likes: selected.filter((p) => p.likes?.some((l) => l.sub === sub && storedReaction(l))).length,
      peer: tasks.length ? tasks.filter((t) => t.feedback).length + '/' + tasks.length : '—',
      score: finalScore ?? score?.score ?? '—',
      done: b.lesson?.exit?.receipts.includes(sub) || false,
    });
  }
  return rows;
}
function dashboard(b, who, column, online) {
  const l = b.lesson || {},
    exit = l.exit,
    totals = available(b).map((s) => ({ id: s.id, name: s.name, total: 0, sent: 0 })),
    rows = progress(b, who, column, online, totals);
  const answers =
    exit?.answers.map(({ sub, ...a }) =>
      exit.anonymous ? a : { ...a, name: rows.find((r) => r.sub === sub)?.name || '已離開' },
    ) || [];
  return {
    version: b.version,
    rev: l.rev || 0,
    now: Date.now(),
    phase: l.phase || '',
    previous: !!l.previous,
    groups: !!l.groups,
    rule: l.rule || { mode: 'open' },
    columns: l.columns || [],
    timer: l.timer || null,
    presets: l.presets || {},
    totals,
    rows: rows.map(({ sub, ...row }) => row),
    sections: available(b).map(({ id, name }) => ({ id, name })),
    tasks: (b.peerReviews || []).map((a) => ({ id: a.id, title: a.title, open: a.open })),
    works: b.posts
      .filter((p) => !p.deletedAt && available(b).some((s) => s.id === p.sectionId) && studentWork(b, p))
      .map((p) => ({ id: p.id, status: p.status, revision: postRevision(p), approved: !!p.lessonApproved })),
    previousExits: (l.previousExits || []).map((r) => ({ id: r.id, at: r.at, count: r.answers.length })),
    exit: exit ? { id: exit.id, open: exit.open, anonymous: exit.anonymous, answers } : null,
  };
}
function setRule(b, l, input) {
  const id = input.column || '',
    mode = input.mode;
  check(has(modes, mode) || (id && mode === 'inherit'));
  const value = { mode };
  if (mode === 'timed') {
    check(
      Number.isSafeInteger(input.at) && input.at > 0 && input.at < 8640000000000000,
      '請指定公開日期與時間。',
    );
    value.at = input.at;
  }
  if (id) {
    check(available(b).some((s) => s.id === id));
    l.columns = (l.columns || []).filter((c) => c.id !== id);
    if (mode !== 'inherit') l.columns.push({ id, ...value });
  } else l.rule = value;
}
function phaseChange(b, who, l, i) {
  const keys = ['posting', 'comments', 'likes', 'peerReview', 'polls', 'wordCloud', 'whiteboard'];
  const settings = boardSettings(b);
  if (i.action === 'undo') {
    check(l.previous, '沒有可以復原的設定。');
    const prev = l.previous;
    for (const a of b.peerReviews || []) {
      const saved = prev.tasks.find((t) => t.id === a.id);
      if (saved && a.open !== saved.open) {
        a.open = saved.open;
        a.revision++;
      }
    }
    for (const key of keys) switchKey(key, prev.settings[key]);
    Object.assign(l, prev.lesson);
    delete l.previous;
    return;
  }
  check(has(phases, i.phase));
  const [, mode, posting, comments, groups, peer] = phases[i.phase];
  const preset = { mode, posting, comments, groups, peer, ...l.presets?.[i.phase] };
  if (i.custom) {
    for (const k of ['posting', 'comments', 'groups', 'peer']) {
      check(typeof i.custom[k] === 'boolean');
      preset[k] = i.custom[k];
    }
    check(has(modes, i.custom.mode) && i.custom.mode !== 'timed');
    preset.mode = i.custom.mode;
    l.presets = { ...l.presets, [i.phase]: preset };
  }
  if (preset.peer)
    check(
      b.peerReviews?.some((a) => a.id === i.task),
      '請先建立並指定一項互評任務。',
    );
  l.previous = {
    settings,
    lesson: {
      phase: l.phase || '',
      readOnly: !!l.readOnly,
      rule: l.rule || { mode: 'open' },
      columns: l.columns || [],
      groups: !!l.groups,
    },
    tasks: (b.peerReviews || []).map((a) => ({ id: a.id, open: a.open })),
  };
  l.phase = i.phase;
  l.rule = { mode: preset.mode };
  l.columns = [];
  l.groups = preset.groups;
  l.readOnly = !(preset.posting || preset.comments || preset.peer);
  for (const key of keys)
    switchKey(
      key,
      key === 'posting'
        ? preset.posting
        : key === 'peerReview'
          ? preset.peer
          : key === 'comments' || key === 'likes'
            ? preset.comments
            : preset.posting,
    );
  if (preset.peer)
    for (const a of b.peerReviews) {
      const open = a.id === i.task;
      if (a.open !== open) {
        a.open = open;
        a.revision++;
      }
    }
  function switchKey(key, enabled) {
    setBoardSetting(b, who, {
      key,
      enabled,
      baseRevision: settingRevision(b, key),
      operationId: 'lesson_' + String(l.rev || 0).padStart(9, '0') + '_' + b.version + '_' + key,
    });
  }
}
function clock(l, i, now) {
  const t = l.timer;
  if (i.op === 'start') {
    check(has(activities, i.target) && Number.isInteger(i.seconds) && i.seconds >= 1 && i.seconds <= 86400);
    l.timer = { target: i.target, end: now + i.seconds * 1000, sound: i.sound === true };
  } else {
    check(t, '請先開始倒數。');
    if (i.op === 'clear') delete l.timer;
    else if (i.op === 'stop') {
      t.end = now;
      delete t.paused;
    } else if (i.op === 'extend') {
      if (t.paused != null) t.paused += 60000;
      else t.end = Math.max(now, t.end) + 60000;
    } else if (i.op === 'sound') t.sound = !t.sound;
    else if (i.op === 'pause' && !expired(t) && t.paused == null) t.paused = t.end - now;
    else if (i.op === 'resume' && t.paused != null) {
      t.end = now + t.paused;
      delete t.paused;
    } else fail('INVALID_INPUT', '倒數狀態已變更，請更新畫面。');
  }
}
function respond(b, who, l, i) {
  const e = l.exit;
  check(!isTeacher(b, who) && e?.open && i.id === e.id, '這次離堂回饋已關閉。');
  lessonGuard(b, who, 'exit');
  if (e.receipts.includes(who.sub)) return { done: true };
  check(Number.isInteger(i.level) && i.level >= 1 && i.level <= 5);
  const answer = {
    learned: text(i.learned, 400, true),
    unclear: text(i.unclear, 400),
    level: i.level,
    question: text(i.question, 400),
  };
  if (!e.anonymous) answer.sub = who.sub;
  // 去重名單與答案分開存放，不附提交順序、時間或身分鍵。
  e.receipts.push(who.sub);
  e.receipts.sort();
  e.answers.splice(Math.floor(Math.random() * (e.answers.length + 1)), 0, answer);
  b.version++;
  return { done: true };
}
export function lessonControl(b, who, i = {}, online = new Set(), now = Date.now()) {
  requireMember(b, who);
  const l = b.lesson || {},
    column = i.column || '';
  if (i.action === 'respond') return respond(b, who, l, i);
  requireTeacher(b, who);
  check(!column || available(b).some((s) => s.id === column), '欄位已變更，請重新選擇。');
  if (i.action === 'read') return dashboard(b, who, column, online);
  if (i.action === 'round') {
    const e = l.previousExits?.find((r) => r.id === i.id);
    check(e);
    return dashboard({ ...b, lesson: { ...l, exit: e } }, who, column, online).exit;
  }
  const p = b.posts.find((x) => x.id === i.post && !x.deletedAt && studentWork(b, x));
  const history = (l.history || []).find((x) => x.id === i.post);
  if (i.action === 'history') {
    check(p && postRevision(p) === i.revision, '作品已變更，請重新整理。');
    return {
      versions: history?.versions || [],
      returned: !!history?.returned,
      final: history?.final || null,
    };
  }
  if (i.rev !== (l.rev || 0)) fail('BOARD_STATE_CONFLICT', '另一位教師已調整課堂，請重新整理。');
  switch (i.action) {
    case 'seat': {
      check(i.version === b.version && Number.isInteger(i.index), '名冊或看板已更新，請重新整理。');
      const person = progress(b, who, '', online)[i.index];
      check(person?.sub && person.name === i.name, '請重新核對學生。');
      const number = text(i.number, 5);
      check(!number || /^\d{1,5}$/.test(number), '座號限 1 至 5 位數字。');
      const others = (l.seats || []).filter((v) => v.sub !== person.sub);
      check(!number || !others.some((v) => Number(v.number) === Number(number)), '此座號已使用。');
      l.seats = number ? [...others, { sub: person.sub, number }] : others;
      break;
    }
    case 'visibility':
      setRule(b, l, i);
      break;
    case 'groups':
      check(typeof i.enabled === 'boolean');
      l.groups = i.enabled;
      break;
    case 'phase':
    case 'undo':
      phaseChange(b, who, l, i);
      break;
    case 'timer':
      clock(l, i, now);
      break;
    case 'remind':
      l.remind = {
        column,
        subs: progress(b, who, column, online)
          .filter((r) => ['未交', '退回'].includes(r.state))
          .map((r) => r.sub),
      };
      break;
    case 'approve':
    case 'return':
    case 'final': {
      check(p && postRevision(p) === i.revision, '作品已更新，請重新核對。');
      if (i.action === 'approve') {
        check(!history?.returned, '請等學生重新繳交。');
        moderate(b, who, p.id, 'published', i.revision);
        p.lessonApproved = true;
      } else if (i.action === 'return') {
        check(!history?.returned, '這篇作品已退回。');
        const reason = text(i.reason, 300, true),
          advice = text(i.advice, 600, true);
        const h = history || {
          id: p.id,
          versions: [{ title: p.title, body: p.body, at: p.updatedAt || p.createdAt }],
        };
        if (!history) l.history = [...(l.history || []), h];
        Object.assign(h.versions[h.versions.length - 1], { reason, advice, returnedAt: now });
        h.returned = true;
        delete h.final;
        moderate(b, who, p.id, 'rejected', i.revision);
        delete p.lessonApproved;
      } else {
        check(
          history &&
            !history.returned &&
            history.versions.some((v) => v.resubmitted) &&
            Number.isInteger(i.score) &&
            i.score >= 1 &&
            i.score <= 10,
          '請先退回、重交並核對分數。',
        );
        history.final = i.score;
        history.versions[history.versions.length - 1].score = i.score;
      }
      break;
    }
    case 'openExit':
      check(!l.exit?.open, '請先關閉本次回饋。');
      if (l.exit) l.previousExits = [...(l.previousExits || []), l.exit];
      l.exit = {
        id: b.version + 1,
        at: now,
        anonymous: i.anonymous === true,
        open: true,
        receipts: [],
        answers: [],
      };
      break;
    case 'closeExit':
      check(l.exit?.open);
      l.exit.open = false;
      break;
    default:
      fail('INVALID_INPUT', '沒有這項課堂操作。');
  }
  l.rev = (l.rev || 0) + 1;
  b.lesson = l;
  b.version++;
  return { saved: true, rev: l.rev };
}
