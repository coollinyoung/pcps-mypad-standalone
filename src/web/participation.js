/**
 * ACT-07 教師專用的單板快照。先驗權，再用學生索引關聯互動。
 * 不回傳 sub、Email、群組指派表、檔案、權杖或原始看板。
 */
import { isTeacher, requireTeacher, requireMember } from './core.js';
import { studentGroupName } from './group-access.js';
import { storedReaction } from './reactions.js';
import { postVisibleAt, nextPostChangeAt } from './post-time.js';

const plain = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const display = s => plain(s).replace(/[^\s@]+@[^\s@]+/g, '（隱藏信箱）');
const excerpt = (s) => Array.from(display(s)).slice(0, 120).join('');

export function getParticipation(board, identity, now = Date.now(), subjects) {
  requireTeacher(board, identity);
  return collect(board,identity,now,subjects,false);
}
// Internal attribution only. Never return the subject array in an RPC.
export function memberParticipation(board,identity,subjects) {
  requireMember(board,identity);
  return collect(board,identity,Date.now(),subjects,true);
}
function collect(board,identity,now,subjects,ownOnly) {
  const students = [], roster = new Map(), names = new Set();
  for (const m of board.members) {
    if (!m.sub || m.status !== 'active' || roster.has(m.sub) || isTeacher(board, m) ||
        m.testStudent || m.isTestStudent || /^practice-student-/.test(m.sub)) continue;
    if (ownOnly && m.sub !== identity.sub) continue;
    subjects?.push(m.sub);
    const base = display(identity.displayNames?.get?.(m.sub) || m.name) || '未命名學生';
    let name = base, n = 2;
    while (names.has(name)) name = base + '（' + n++ + '）';
    names.add(name);
    roster.set(m.sub, students.length);
    students.push({ name, group: display(studentGroupName(board, m)) });
  }
  const sections = board.sections.filter(s => !s.hidden && !s.archived && !s.deletedAt)
    .map(s => ({id: s.id, name: display(s.name)}));
  const visible = new Set(sections.map(s => s.id));
  const posts = [];
  for (const p of board.posts) {
    if (p.deletedAt || p.status !== 'published' || !visible.has(p.sectionId) || !postVisibleAt(p, now)) continue;
    const owner = roster.get(p.authorSub) ?? -1;
    const likes = new Map();
    for (const r of p.likes || []) {
      if (roster.has(r.sub)) likes.set(roster.get(r.sub), storedReaction(r));
    }
    const contributions = records => (records || [])
      .filter(v => !v.deletedAt && roster.has(v.authorSub))
      .map(v => ({by: roster.get(v.authorSub), id: v.id, text: excerpt(v.body),
        time: v.createdAt || '', reply: !!v.parentId}));
    posts.push({
      id: p.id, section: p.sectionId, title: display(p.title) || excerpt(p.body).slice(0, 32) || '無標題貼文',
      author: owner >= 0 ? students[owner].name : display(p.authorName) || '其他作者',
      owner, time: p.createdAt || '', poll: !!p.poll, sketch: !!p.sketch, sticky: !!p.whiteboardEnabled,
      likes: Array.from(likes).filter(([, kind]) => kind),
      notes: p.whiteboardEnabled ? contributions(p.stickyNotes) : [],
      comments: contributions(p.comments)
    });
  }
  return {nextChange: nextPostChangeAt(board, now), version: board.version || 0, asOf: new Date(now).toISOString(), students, sections, posts};
}
