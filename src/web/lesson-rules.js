// 課堂閱讀與計時規則。所有判斷使用原始看板及伺服器時間。
import { fail, isTeacher, postVisibleAt } from './core.js';
import { sectionGroupAllowed, assignedGroup } from './group-access.js';

export const modes = {
  open: '立即全班公開',
  first: '同欄先交再看',
  review: '教師核准後公開',
  all: '全員交齊後公開',
  timed: '指定時間公開',
  private: '僅教師與作者',
};
export const activities = {
  posting: '投稿',
  interaction: '留言與按讚',
  poll: '投票',
  whiteboard: '白板',
  peer: '同儕互評',
  exit: '離堂回饋',
};
export const phases = {
  prepare: ['課前準備', 'private', false, false, false, false],
  explain: ['教師講解', 'open', false, false, false, false],
  answer: ['學生作答', 'first', true, false, false, false],
  discuss: ['小組討論', 'open', true, true, true, false],
  share: ['全班分享', 'open', false, true, false, false],
  peer: ['同儕互評', 'open', false, false, false, true],
  reflect: ['教師講評', 'open', false, false, false, false],
  end: ['課程結束', 'open', false, false, false, false],
};
export function enrolled(b) {
  return b.members.filter(
    (m) =>
      m.status === 'active' &&
      m.sub &&
      !isTeacher(b, m) &&
      !m.testStudent &&
      !m.isTestStudent &&
      !/^practice-student-/.test(m.sub),
  );
}
export function visibleColumn(b, who, id) {
  return !b.lesson?.groups || isTeacher(b, who) || sectionGroupAllowed(b, who, id, false);
}
export function rule(b, id) {
  return b.lesson?.columns?.find((v) => v.id === id) || b.lesson?.rule || { mode: 'open' };
}
export function studentWork(b, p) {
  const author = b.members.find((m) => m.sub === p.authorSub) || { sub: p.authorSub };
  return !isTeacher(b, author);
}
export function completed(p, now = Date.now()) {
  return !p.deletedAt && p.status === 'published' && postVisibleAt(p, now);
}
// 一份投影只計算一次各欄繳交名單，附件等單筆查詢也使用同一條件。
export function lessonReader(b, who, now = Date.now()) {
  if (!b.lesson || isTeacher(b, who)) return () => true;
  const columns = new Map(),
    teacherSubs = new Set([b.ownerSub, ...b.members.filter((m) => isTeacher(b, m)).map((m) => m.sub)]);
  return (p) => {
    const id = p.sectionId;
    if (!visibleColumn(b, who, id)) return false;
    if (b.lesson.groups && p.sketch?.mode === 'group' && p.sketch.groupId !== assignedGroup(b, who))
      return false;
    if (p.authorSub === who.sub || teacherSubs.has(p.authorSub)) return true;
    const r = rule(b, id);
    if (r.mode === 'private') return false;
    if (r.mode === 'timed') return now >= r.at;
    if (r.mode === 'review') return p.lessonApproved === true;
    if (r.mode === 'first' || r.mode === 'all') {
      if (!columns.has(id)) {
        const sent = new Set(
          b.posts.filter((x) => x.sectionId === id && completed(x, now)).map((x) => x.authorSub),
        );
        const people = enrolled(b).filter((m) => sectionGroupAllowed(b, m, id, false));
        columns.set(id, { sent, all: people.length > 0 && people.every((m) => sent.has(m.sub)) });
      }
      const column = columns.get(id);
      return r.mode === 'first' ? !!who.sub && column.sent.has(who.sub) : column.all;
    }
    return r.mode === 'open';
  };
}
export function expired(timer, now = Date.now()) {
  return !!timer && timer.paused == null && timer.end <= now;
}
export function lessonGuard(b, who, activity) {
  if (!b.lesson || isTeacher(b, who)) return;
  const t = b.lesson.timer;
  if (t?.target === activity && expired(t)) fail('ACTIVITY_CLOSED', '倒數已結束，請保留草稿並詢問老師。');
  if (activity !== 'exit' && b.lesson.readOnly) fail('BOARD_LOCKED', '目前為唯讀階段，請保留草稿。');
}
export function recordRevision(b, p, fields, status, now) {
  let past = b.lesson?.history?.find((v) => v.id === p.id);
  if (!past && studentWork(b, p) && b.lesson && (p.body !== fields.body || p.title !== fields.title)) {
    past = { id: p.id, versions: [{ title: p.title, body: p.body, at: p.updatedAt || p.createdAt }] };
    b.lesson.history = [...(b.lesson.history || []), past];
  }
  if (past) {
    if (past.versions.length >= 50) fail('PROTOTYPE_LIMIT', '已達 50 次修訂，請與老師確認。');
    if (past.returned && fields.sectionId !== p.sectionId)
      fail('INVALID_INPUT', '退回的作品請在原欄位重新繳交。');
    past.versions.push({ title: fields.title, body: fields.body, at: now, resubmitted: !!past.returned });
    past.returned = false;
    delete past.final;
  }
  if (p.lessonApproved) delete p.lessonApproved;
}
export function lessonView(b, who, teacher) {
  const l = b.lesson;
  if (!l) return {};
  const exit = l.exit,
    clock = l.timer;
  const notices = [];
  if (!teacher && who.sub) {
    if (
      l.remind?.subs.includes(who.sub) &&
      (!l.remind.column ||
        b.sections.some(
          (s) => s.id === l.remind.column && !s.hidden && sectionGroupAllowed(b, who, s.id, false),
        )) &&
      !b.posts.some(
        (p) =>
          p.authorSub === who.sub &&
          !p.deletedAt &&
          (!l.remind.column || p.sectionId === l.remind.column) &&
          ['published', 'pending'].includes(p.status),
      )
    )
      notices.push({
        text:
          '老師提醒你完成投稿' +
          (l.remind.column ? ' · ' + (b.sections.find((s) => s.id === l.remind.column)?.name || '') : ''),
      });
    for (const h of l.history || []) {
      const p = b.posts.find((x) => x.id === h.id);
      if (
        !p ||
        p.authorSub !== who.sub ||
        p.deletedAt ||
        !postVisibleAt(p) ||
        !visibleColumn(b, who, p.sectionId) ||
        !b.sections.some((s) => s.id === p.sectionId && !s.hidden)
      )
        continue;
      if (h.returned) {
        const last = h.versions[h.versions.length - 1];
        notices.push({
          id: p.id,
          text: '請修改重交 · ' + p.title + ' ｜ ' + last.reason + ' ｜ ' + last.advice,
        });
      } else if (h.final) notices.push({ text: '已確認 · ' + p.title + ' · ' + h.final + ' 分' });
    }
  }
  return {
    lesson: {
      phase: l.phase || '',
      timer: clock || null,
      notices,
      revision: l.rev || 0,
      exit:
        !teacher && who.sub && exit?.open && !exit.receipts.includes(who.sub)
          ? { id: exit.id, anonymous: exit.anonymous }
          : null,
    },
  };
}
