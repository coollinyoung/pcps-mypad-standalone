import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as C from '../src/web/bundle.js';
import { shareSnapshot } from '../src/web/share-data.js';

import { pollVersion } from '../src/web/post-time.js';

const id = () => randomBytes(32).toString('hex');
const owner = { sub: 't', email: 't@example.test', name: '教師' };
const co = { sub: 'co', email: 'co@example.test', name: '協同教師' };
const pupil = { sub: 's', email: 's@example.test', name: '學生' };
const now = '2026-12-12T00:00:00.000Z';

const draft = () => ({ operationId: id(), sectionId: 'share', title: '下課揭曉', body: '解答內容' });
const startAt = '2026-12-12T00:01:00.000Z', endAt = '2026-12-12T00:02:00.000Z';
const displayWindow = { startAt, endAt };

test('scheduled posts open inclusively and close exclusively without mutating board data', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  const poll = { options: [{ id: id(), label: '甲' }, { id: id(), label: '乙' }] };
  const p = C.submitPost(b, owner, { ...draft(), displayWindow, poll, whiteboardEnabled: true }, now).post;
  const saved = structuredClone(b);
  const check = (visible, next) => {
    const teacher = C.publicBoard(b, owner), student = C.publicBoard(b, pupil);
    assert.equal(teacher.posts.length, 1);
    assert.equal(student.nextPostChangeAt, next);
    assert.equal(C.canReadPost(b, pupil, p), visible);
    assert.equal(C.boardUnchanged(b, pollVersion(student.version, next)), true);
    for (const view of [student, C.publicStudentBoard(b, owner), shareSnapshot(teacher)]) {
      assert.equal(view.posts.length, Number(visible));
      assert.equal(JSON.stringify(view).includes(p.body), visible);
    }
    if (!visible) {
      assert.throws(() => C.publicStickyBoard(b, pupil, p.id), { code: 'WHITEBOARD_UNAVAILABLE' });
      assert.throws(() => C.addComment(b, pupil, { operationId: id(), postId: p.id, body: '留言' }, now),
        { code: 'RESPONSE_UNAVAILABLE' });
      assert.throws(() => C.castVote(b, pupil, { operationId: id(), postId: p.id }), { code: 'POLL_UNAVAILABLE' });
    }
  };
  check(false, Date.parse(startAt));
  t.mock.timers.tick(60000);
  assert.equal(C.boardUnchanged(b, pollVersion(b.version, Date.parse(startAt))), false);
  check(true, Date.parse(endAt));
  t.mock.timers.tick(59999);
  check(true, Date.parse(endAt));
  t.mock.timers.tick(1);
  assert.equal(C.boardUnchanged(b, pollVersion(b.version, Date.parse(endAt))), false);
  check(false, null);
  assert.deepEqual(b, saved);
});

test('teacher scheduling supports either boundary, editing, legacy clients, clearing and replay', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  b.coTeachers = [{ sub: co.sub, email: co.email }];
  const input = { ...draft(), displayWindow: { startAt } };
  const p = C.submitPost(b, co, input, now).post;
  assert.equal(C.submitPost(b, co, input, now).changed, false);
  assert.throws(() => C.submitPost(b, co, { ...input, displayWindow }, now), { code: 'OPERATION_CONFLICT' });
  const edit = (changes) => C.updatePost(b, co, { ...draft(), postId: p.id, baseRevision: p.revision, ...changes }, now);
  edit({ title: '修改內容' });
  assert.equal(p.displayWindow.startAt, startAt);
  assert.equal(C.publicBoard(b, pupil).posts.length, 0);
  edit({ displayWindow: { endAt } });
  assert.equal(C.publicBoard(b, pupil).posts.length, 1);
  t.mock.timers.tick(120000);
  assert.equal(C.publicBoard(b, pupil).posts.length, 0);
  edit({ displayWindow: null });
  assert.equal(C.publicBoard(b, pupil).posts.length, 1);
  assert.equal(C.publicBoard(b, pupil).nextPostChangeAt, null);
  const studentPost = C.submitPost(b, pupil, draft(), now).post;
  assert.throws(() => C.updatePost(b, pupil, { ...draft(), postId: studentPost.id, baseRevision: 1, displayWindow }, now),
    { code: 'FORBIDDEN' });
});

test('student requests and invalid dates cannot set a display window', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  assert.throws(() => C.submitPost(b, pupil, { ...draft(), displayWindow }, now), { code: 'FORBIDDEN' });
  for (const bad of [true, {}, [], { startAt: 1 }, { startAt: '2026-02-30T09:30:00Z' },
    { startAt: endAt, endAt }, { startAt: endAt, endAt: startAt }, { endAt: 'bad' }]) {
    assert.throws(() => C.submitPost(b, owner, { ...draft(), displayWindow: bad }, now), { code: 'INVALID_INPUT' });
  }
  assert.equal(b.posts.length, 0);
});

test('copies and transferred courses retain both time limits', () => {
  const b = C.createBoard(owner, now);
  C.submitPost(b, owner, { ...draft(), displayWindow }, now);
  const copy = C.cloneTeachingBoard(b, owner, { operationId: id(), baseVersion: b.version, title: '副本' }, now);
  assert.deepEqual(copy.posts[0].displayWindow, displayWindow);
  const manifest = C.courseSnapshot(b, owner).manifest;
  assert.deepEqual(C.buildCourseBoard(manifest, b, owner, id(), '匯入', now).posts[0].displayWindow, displayWindow);
  manifest.posts[0].displayWindow = { startAt, endAt: startAt };
  assert.throws(() => C.buildCourseBoard(manifest, b, owner, id(), '錯誤', now));
});
