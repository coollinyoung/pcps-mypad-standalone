import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as C from '../src/web/bundle.js';
import { studentKey } from '../src/web/group-access.js';
import { fixture, student, post, teacher, png } from './helpers.mjs';

const id = () => randomBytes(32).toString('hex');
const owner = { sub: 't', email: 't@example.test', name: '教師' };
const co = { sub: 'co', email: 'co@example.test', name: '協同教師' };
const pupil = { sub: 's', email: 's@example.test', name: '學生' };
const now = '2026-12-12T00:00:00.000Z';
const change = (board, hiddenIds) => ({
  action: 'visibility', hiddenIds, operationId: id(), baseRevision: C.sectionsRevision(board),
});
const draft = () => ({ operationId: id(), sectionId: 'share', title: '尚未揭曉', body: '學習紀錄' });

test('only board teachers can change visibility, with retry, conflict and reorder protection', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  b.coTeachers = [{ sub: co.sub, email: co.email }];
  const hide = change(b, ['share']), before = structuredClone(b);
  assert.throws(() => C.manageSection(b, pupil, { ...hide, role: 'teacher' }, now), { code: 'FORBIDDEN' });
  for (const ids of [null, ['missing'], ['share', 'share'], [1]]) {
    assert.throws(() => C.manageSection(b, co, change(b, ids), now));
  }
  assert.deepEqual(b, before);
  C.manageSection(b, co, hide, now);
  assert.equal(b.version, before.version + 1);
  assert.equal(C.manageSection(b, co, hide, now).changed, false);
  assert.throws(() => C.manageSection(b, owner, { ...hide, hiddenIds: [] }, now), { code: 'OPERATION_CONFLICT' });
  assert.throws(() => C.manageSection(b, owner, change(before, []), now), { code: 'SECTION_CONFLICT' });
  C.manageSection(b, owner, { action: 'reorder', order: ['question', 'notice'],
    operationId: id(), baseRevision: C.sectionsRevision(b) }, now);
  assert.deepEqual(C.publicBoard(b, co).sections.map(s => s.id), ['question', 'notice']);
  C.manageSection(b, owner, change(b, b.sections.map(s => s.id)), now);
  assert.equal(C.publicBoard(b, pupil).sections.length, 0);
  assert.equal(C.publicBoard(b, co).sectionVisibility.length, 3);
  C.manageSection(b, co, change(b, []), now);
  assert.deepEqual(C.publicBoard(b, pupil).sections.map(s => s.id), ['question', 'share', 'notice']);
  assert.equal(C.manageSection(b, co, hide, now).changed, false);
  assert.equal(C.publicBoard(b, pupil).sections.length, 3);
});

test('hidden posts, trash, peer reviews and schedules disappear together and reappear intact', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  const poll = { options: [{ id: id(), label: '甲' }, { id: id(), label: '乙' }] };
  const p = C.submitPost(b, owner, { ...draft(), whiteboardEnabled: true, poll }, now).post;
  const vote = { operationId: id(), postId: p.id, optionId: poll.options[0].id, pollRevision: 1, baseRevision: 0 };
  const mine = C.submitPost(b, pupil, draft(), now).post;
  const deleted = C.submitPost(b, pupil, draft(), now).post;
  C.deletePost(b, pupil, { operationId: id(), postId: deleted.id, baseRevision: 1 }, now);
  C.addComment(b, pupil, { operationId: id(), postId: p.id, body: '學生留言' }, now);
  C.createPeerReview(b, owner, { operationId: id(), title: '互評', mode: 'individual',
    shareWithAuthor: true, assigneeIds: [studentKey(pupil)], postIds: [p.id] }, now);
  b.activitySchedules = { 'section:share': { revision: 1 }, ['whiteboard:' + p.id]: { revision: 1 } };
  const before = structuredClone(b.posts);
  C.manageSection(b, owner, change(b, ['share']), now);
  const studentView = C.publicBoard(b, pupil);
  for (const view of [studentView, C.publicStudentBoard(b, owner), C.publicBoard(b, owner)]) {
    assert.equal(view.sections.length, 2);
    assert.equal(view.posts.length, 0);
    assert.deepEqual(view.trash, []);
    assert.deepEqual(view.schedules, {});
  }
  assert.equal(studentView.sectionVisibility, undefined);
  assert.equal(C.publicStudentBoard(b, owner).sectionVisibility, undefined);
  assert.deepEqual(C.peerReviewState(b, pupil).activities, []);
  assert.equal(C.canReadPost(b, pupil, p), false);
  assert.equal(C.canReadPost(b, pupil, mine), false);
  assert.throws(() => C.publicStickyBoard(b, pupil, p.id), { code: 'WHITEBOARD_UNAVAILABLE' });
  assert.throws(() => C.submitPost(b, pupil, draft(), now));
  assert.throws(() => C.addComment(b, pupil, { operationId: id(), postId: p.id, body: '舊畫面' }, now));
  assert.throws(() => C.castVote(b, pupil, vote), { code: 'POLL_UNAVAILABLE' });
  assert.throws(() => C.deletePost(b, pupil, { operationId: id(), postId: mine.id, baseRevision: 1 }, now));
  assert.throws(() => C.movePost(b, pupil, { operationId: id(), postId: mine.id,
    targetSectionId: 'notice', baseRevision: 1, baseOrderRevision: C.postOrderRevision(b) }));
  C.manageSection(b, owner, change(b, []), now);
  assert.deepEqual(b.posts, before);
  assert.equal(C.publicBoard(b, pupil).posts.length, 2);
  assert.equal(C.publicBoard(b, pupil).trash.length, 1);
  assert.equal(C.peerReviewState(b, pupil).activities.length, 1);
  assert.equal(C.castVote(b, pupil, vote).changed, true);
});

test('board copy and course transfer preserve hidden content without displaying it', () => {
  const b = C.createBoard(owner, now);
  C.submitPost(b, owner, draft(), now);
  C.manageSection(b, owner, change(b, ['share']), now);
  const copy = C.cloneTeachingBoard(b, owner, { operationId: id(), baseVersion: b.version, title: '副本' }, now);
  const imported = C.buildCourseBoard(C.courseSnapshot(b, owner).manifest, b, owner, id(), '匯入', now);
  for (const board of [copy, imported]) {
    assert.equal(board.posts.length, 1);
    assert.equal(board.sections[1].hidden, true);
    assert.equal(C.publicBoard(board, owner).posts.length, 0);
    C.manageSection(board, owner, change(board, []), now);
    assert.equal(C.publicBoard(board, owner).posts[0].title, '尚未揭曉');
  }
});

test('SQLite persists the setting and rejects direct access to hidden attachments', (t) => {
  const { call, store } = fixture(t);
  const a = call('uploadAttachment', [{ id: id(), name: '示範.png', mime: 'image/png', base64: png.toString('base64') }]);
  const p = post(call, teacher, { attachmentIds: [a.id] });
  const hide = change(call('getBoard'), ['share']);
  call('manageSection', [hide]);
  assert.equal(store.board('').data.sections[1].hidden, true);
  assert.equal(call('getBoard', [], student).sections.length, 2);
  assert.equal(call('getStudentBoard').posts.length, 0);
  assert.equal(call('listMyBoards', [], student).boards[0].postCount, 0);
  assert.throws(() => call('manageSection', [hide], student), { code: 'FORBIDDEN' });
  assert.throws(() => call('getAttachment', [p.id, a.id], student), { code: 'FORBIDDEN' });
  call('manageSection', [change(call('getBoard'), [])]);
  assert.equal(call('getAttachment', [p.id, a.id], student).base64, png.toString('base64'));
});
