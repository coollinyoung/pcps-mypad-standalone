import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as core from '../src/web/core.js';
import { manageGroups, groupRevision } from '../src/web/groups.js';
import { mutateStickyNote, publicStickyBoard } from '../src/web/sticky-board.js';
import { courseSnapshot, buildCourseBoard } from '../src/web/course-package.js';
import { cloneTeachingBoard } from '../src/web/board-copy.js';

const teacher = { sub: 't', name: '老師', email: 't@example.test' };
const id = () => randomBytes(32).toString('hex');
const now = '2026-12-17T00:00:00.000Z';
const action = (post, extra = {}) => ({
  operationId: id(), kind: 'add', postId: post.id,
  x: 32, y: 32, width: 320, height: 280, body: '想法', color: 'blue', ...extra,
});
const denied = (fn, code = 'GROUP_POST_FORBIDDEN') => assert.throws(fn, e => e.code === code);

function classroom(count = 6) {
  const b = core.createBoard(teacher, now);
  b.moderationRequired = false;
  const students = Array.from({ length: count }, (_, i) => ({
    sub: 's' + i, email: i % 2 ? '' : i + '@example.test', name: '學生' + i,
  }));
  students.forEach((s, i) => core.joinBoard(b, s, new Date(Date.parse(now) + i).toISOString()));
  const group = () => manageGroups(b, teacher, {
    operationId: id(), action: 'auto', method: 'sequential', count: 2,
    joinedCount: count, baseRevision: groupRevision(b), createSections: true,
    sectionsRevision: core.sectionsRevision(b),
  });
  const post = (author = teacher, sectionId = 'share', extra = {}) =>
    core.submitPost(b, author, {
      operationId: id(), title: '想法牆', body: '', sectionId, whiteboardEnabled: true, ...extra,
    }, now).post;
  const set = (key, enabled) => core.setBoardSetting(b, teacher, {
    key, enabled, baseRevision: core.settingRevision(b, key), operationId: id(),
  });
  return { b, students, group, post, set };
}

test('同組 6 人以相同座標送出，重試不重複、不覆蓋，跨組或未分組者只能查看', async () => {
  const { b, students, group, post } = classroom(12);
  group();
  const section = b.sections.find(s => s.postingGroupId === b.studentGroups.groups[0].id);
  const p = post(teacher, section.id);
  const inputs = students.slice(0, 6).map((s,i) => action(p, {body: '想法' + i}));
  await Promise.all(inputs.map(async (input,i) => {
    assert.equal(mutateStickyNote(b, students[i], input, now).changed, true);
    assert.equal(mutateStickyNote(b, students[i], input, now).changed, false);
  }));
  const view = publicStickyBoard(b, students[1], p.id);
  assert.equal(view.notes.length, 6);
  assert.equal(view.notes.filter(n => n.canManage).length, 1);
  for (const a of view.notes) for (const z of view.notes) {
    if (a === z) continue;
    assert.ok(a.x+a.width<=z.x || z.x+z.width<=a.x || a.y+a.height<=z.y || z.y+z.height<=a.y);
  }
  const unknown = { sub: 'new', name: '新同學' };
  core.joinBoard(b, unknown, now);
  for (const other of [students[6], unknown]) {
    const read = publicStickyBoard(b, other, p.id);
    assert.equal(read.canWrite, false);
    assert.equal(read.restriction, 'section');
    assert.equal(read.notes.length, 6);
    assert.equal(core.publicBoard(b, other).posts[0].stickyRestriction, 'section');
    denied(() => mutateStickyNote(b, other, action(p, {sectionId:'share',role:'teacher'}), now));
  }
  denied(() => mutateStickyNote(b, students[1], action(p, {
    kind: 'delete', noteId: inputs[0].operationId, baseRevision: 1,
  }), now), 'FORBIDDEN');
  b.studentGroups.assignments = [];
  for (const kind of ['add','edit','move','resize','delete']) {
    denied(() => mutateStickyNote(b, students[0], action(p, {
      kind, noteId: inputs[0].operationId, baseRevision: 1,
    }), now));
  }
  assert.equal(p.stickyNotes.length, 6);
  assert.equal(publicStickyBoard(b, teacher, p.id, true).canWrite, false);
});

test('共用欄的教師白板供全班使用，學生白板依作者現行組別，未分組看板與舊資料仍可共貼', () => {
  const { b, students:[a,buddy,peer,other], group, post } = classroom();
  const p = post(a), shared = post();
  assert.equal(publicStickyBoard(b, other, p.id).canWrite, true);
  group();
  assert.equal(publicStickyBoard(b, other, shared.id).canWrite, true);
  assert.equal(publicStickyBoard(b, buddy, p.id).canWrite, true);
  assert.equal(publicStickyBoard(b, other, p.id).restriction, 'group');
  denied(() => mutateStickyNote(b, other, action(p), now));
  b.studentGroups.assignments.find(x=>x.key==='email:'+a.email).groupId = b.studentGroups.groups[1].id;
  denied(() => mutateStickyNote(b, peer, action(p), now));
  assert.equal(publicStickyBoard(b, other, p.id).canWrite, true);
  b.studentGroups.assignments = [];
  assert.equal(publicStickyBoard(b, a, p.id).canWrite, true);
  denied(() => mutateStickyNote(b, buddy, action(p), now));
});

test('教師可關閉單篇或全板，學生不可繞過，複製、教材與舊版匯入皆相容', () => {
  const { b, students:[a,buddy], post, set } = classroom();
  const p = post(a), q = post();
  const close = action(p, {kind:'sharing', enabled:false, baseRevision:0});
  const note = action(p);
  mutateStickyNote(b, buddy, note, now);
  denied(() => mutateStickyNote(b, a, close, now), 'FORBIDDEN');
  denied(() => post(a, 'share', { stickyCollaboration: false }), 'FORBIDDEN');
  assert.equal(mutateStickyNote(b, teacher, close, now).changed, true);
  assert.equal(mutateStickyNote(b, teacher, close, now).changed, false);
  denied(() => mutateStickyNote(b, teacher, {...close, operationId:id(), enabled:true}, now),'NOTE_CONFLICT');
  assert.equal(publicStickyBoard(b, a, p.id).canWrite, true);
  assert.equal(publicStickyBoard(b, teacher, p.id).canWrite, true);
  assert.equal(publicStickyBoard(b, buddy, p.id).canWrite, false);
  assert.equal(publicStickyBoard(b, buddy, q.id).canWrite, true);
  denied(() => mutateStickyNote(b, buddy, action(p), now), 'FORBIDDEN');
  denied(() => mutateStickyNote(b, buddy, action(p, {
    kind:'delete', noteId:note.operationId, baseRevision:1,
  }), now), 'FORBIDDEN');
  denied(() => core.updatePost(b, a, {postId:p.id, operationId:id(), baseRevision:p.revision,
    title:p.title, body:'', sectionId:'share', whiteboardEnabled:true, stickyCollaboration:true}, now),'FORBIDDEN');
  const closed = post(teacher, 'share', { stickyCollaboration:false });
  assert.equal(publicStickyBoard(b, buddy, closed.id).canWrite, false);
  set('stickyCollaboration',false);
  assert.equal(publicStickyBoard(b, buddy, q.id).canWrite, false);
  const {manifest} = courseSnapshot(b, teacher);
  const restored = buildCourseBoard(manifest,b,teacher,id(),'教材',now);
  assert.equal(core.boardSettings(restored).stickyCollaboration, false);
  assert.equal(restored.posts.at(-1).stickyCollaboration, false);
  delete manifest.interactions.stickyCollaboration;
  for(const post of manifest.posts)delete post.stickyCollaboration;
  assert.equal(core.boardSettings(buildCourseBoard(manifest,b,teacher,id(),'舊教材',now)).stickyCollaboration,true);
  const copy = cloneTeachingBoard(b,teacher,{operationId:id(),baseVersion:b.version,title:'副本'},now);
  assert.equal(copy.posts.at(-1).stickyCollaboration,false);
  set('stickyCollaboration',true);
  assert.equal(publicStickyBoard(b, buddy, p.id).canWrite, false);
  assert.equal(publicStickyBoard(b, buddy, q.id).canWrite, true);
  mutateStickyNote(b,teacher,{...close,operationId:id(),baseRevision:1,enabled:true},now);
  assert.equal(publicStickyBoard(b,buddy,p.id).notes[0].canManage,true);
  set('whiteboard',false);
  assert.equal(publicStickyBoard(b,a,p.id).canWrite,false);
  denied(() => mutateStickyNote(b,buddy,action(p),now),'FEATURE_DISABLED');
});

test('COL-02 單張刪除依作者及教師權限，保留其他便利貼與貼文本身', () => {
  const { b, post, students: [one, two] } = classroom();
  const p = post(teacher, 'share', { body: '原有貼文' });
  const add = (who, body) => {
    const input = action(p, { body });
    mutateStickyNote(b, who, input, now);
    return input.operationId;
  };
  const card = who => core.publicBoard(b, who).posts.find(item => item.id === p.id);
  const first = add(one, '保留我');
  assert.equal(card(one).canDeleteSticky, true);
  assert.equal(card(two).canDeleteSticky, false);
  const second = add(two, '刪除我');
  const remove = (who, noteId, baseRevision = 1) =>
    mutateStickyNote(b, who, { kind: 'delete', operationId: id(), postId: p.id, noteId, baseRevision }, now);
  assert.throws(() => remove(one, second));
  assert.throws(() => remove(teacher, second, 2));
  remove(teacher, second);
  assert.equal(card(two).canDeleteSticky, false);
  assert.equal(card(teacher).stickyCount, 1);
  assert.equal(card(teacher).stickyPreview[0].body, '保留我');
  remove(one, first);
  assert.equal(card(teacher).canDeleteSticky, false);
  assert.equal(card(teacher).stickyCount, 0);
  assert.equal(card(teacher).body, '原有貼文');
  const edit = (enabled) => core.updatePost(b, teacher, {
    operationId: id(), postId: p.id, sectionId: p.sectionId, baseRevision: p.revision,
    title: p.title, body: p.body, whiteboardEnabled: enabled, whiteboardDraft: enabled ? [] : undefined,
  }, now);
  edit(false);
  assert.equal(card(teacher).whiteboardEnabled, false);
  edit(true);
  assert.equal(card(teacher).stickyCount, 0);
  add(one, '新便利貼');
  assert.throws(() => edit(false), { code: 'WHITEBOARD_HAS_NOTES' });
  assert.equal(card(teacher).stickyCount, 1);
});

test('COL-02 教師一次移除整個便利貼白板，保留貼文與討論，重送不重複', () => {
  const { b, post, students: [one, two] } = classroom();
  const p = post(teacher, 'share', { body: '保留本文' });
  const other = post();
  for (const user of [one, two]) mutateStickyNote(b, user, action(p), now);
  const input = action(p, { kind: 'removeBoard', baseRevision: p.revision, boardRevision: p.whiteboardRevision });
  const before = structuredClone(p);
  const version = b.version;
  const changed = mutateStickyNote(b, teacher, input, now);
  assert.equal(changed.removed, true);
  assert.equal(changed.postRevision, before.revision + 1);
  assert.equal(mutateStickyNote(b, teacher, input, now).changed, false);
  assert.equal(b.version, version + 1);
  assert.equal(other.whiteboardEnabled, true);
  assert.equal(p.whiteboardEnabled, false);
  assert.equal(p.stickyNotes.filter(n => n.deletedAt).length, 2);
  for (const key of ['title', 'body', 'comments', 'attachments', 'links', 'status', 'authorSub', 'id'])
    assert.deepEqual(p[key], before[key]);
  const card = core.publicBoard(b, one).posts.find(x => x.id === p.id);
  assert.equal(card.stickyCount, 0);
  assert.deepEqual(card.stickyPreview, []);
  denied(() => publicStickyBoard(b, one, p.id), 'WHITEBOARD_UNAVAILABLE');
  core.updatePost(b, teacher, { operationId: id(), postId: p.id, baseRevision: p.revision,
    sectionId: 'share', title: p.title, body: p.body, whiteboardEnabled: true, whiteboardDraft: [] }, now);
  assert.equal(publicStickyBoard(b, teacher, p.id).notes.length, 0);
  denied(() => mutateStickyNote(b, teacher, input, now), 'OPERATION_CONFLICT');
});

test('COL-02 學生、唯讀、過期確認均不可整區刪除', () => {
  const { b, post, set, students: [one] } = classroom();
  const p = post();
  const cmd = () => action(p, { kind: 'removeBoard', baseRevision: p.revision, boardRevision: p.whiteboardRevision || 0 });
  const stale = cmd();
  mutateStickyNote(b, one, action(p), now);
  denied(() => mutateStickyNote(b, one, cmd(), now), 'FORBIDDEN');
  denied(() => mutateStickyNote(b, teacher, stale, now), 'NOTE_CONFLICT');
  denied(() => mutateStickyNote(b, teacher, { ...cmd(), boardRevision: 0 }, now), 'NOTE_CONFLICT');
  set('whiteboard', false);
  assert.throws(() => mutateStickyNote(b, teacher, cmd(), now));
  assert.equal(publicStickyBoard(b, teacher, p.id).notes.length, 1);
  set('whiteboard', true);
  assert.equal(mutateStickyNote(b, teacher, cmd(), now).removed, true);
  assert.equal(core.publicBoard(b, teacher).posts.find(x => x.id === p.id).title, p.title);
});
