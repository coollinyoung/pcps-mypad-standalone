import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/web/bundle.js';
import { nextPostChangeAt } from '../src/web/post-time.js';
const teacher = { sub: 't', name: '教師' },
  a = { sub: 'a', name: '阿甲' },
  b = { sub: 'b', name: '阿乙' };
const time = new Date().toISOString();
function make() {
  const board = C.createBoard(teacher, time);
  board.moderationRequired = false;
  board.members = [a, b].map((m) => ({ ...m, status: 'active' }));
  board.classroomRoster = { students: [{ name: '未加入', email: 'none@example.invalid' }] };
  return board;
}
function call(x, action, extra = {}, user = teacher) {
  return C.lessonControl(x, user, { action, rev: x.lesson?.rev || 0, ...extra }, new Set(['a']));
}
function submit(x, u, id = 'share') {
  return C.submitPost(
    x,
    u,
    { sectionId: id, title: 'test-' + u.sub, body: '作答', operationId: 'test-submit-000000' + u.sub + id },
    time,
  ).post;
}
const view = (x, u) => C.publicBoard(x, u);
test('C01 進度排除未加入、依欄位與連線狀態提醒', () => {
  const x = make();
  submit(x, a);
  const data = call(x, 'read');
  assert.deepEqual(data.rows.map((r) => r.state).sort(), ['未交', '已交', '未加入'].sort());
  assert.equal(data.rows.find((r) => r.name === a.name).recent, true);
  assert.ok(!JSON.stringify(data).includes('@'));
  call(x, 'remind', { column: 'share' });
  assert.equal(view(x, b).lesson.notices.length, 1);
  assert.equal(view(x, a).lesson.notices.length, 0);
  assert.throws(() => call(x, 'read', {}, b));
  submit(x, b);
  assert.equal(view(x, b).lesson.notices.length, 0);
});
test('C02 同欄投稿才可閱讀，其他欄、教師作品與本人例外', () => {
  const x = make();
  const p = submit(x, a);
  submit(x, teacher);
  submit(x, a, 'question');
  call(x, 'visibility', { column: 'share', mode: 'first' });
  assert.equal(view(x, b).posts.length, 2);
  assert.equal(C.canReadPost(x, b, p), false);
  assert.equal(view(x, a).posts.length, 3);
  submit(x, b);
  assert.equal(view(x, b).posts.length, 4);
  call(x, 'visibility', { column: 'share', mode: 'inherit' });
  call(x, 'visibility', { mode: 'private' });
  assert.equal(view(x, b).posts.length, 2);
  assert.equal(view(x, teacher).posts.length, 4);
  assert.throws(
    () => C.addComment(x, b, { operationId: 'op-000000000000001', postId: p.id, body: 'test' }, time),
    (e) => e.code === 'RESPONSE_UNAVAILABLE',
  );
});
test('C02 交齊、定時切換、審核後編輯重新送審', () => {
  const x = make();
  const p = submit(x, a);
  call(x, 'visibility', { mode: 'all' });
  assert.equal(view(x, b).posts.length, 0);
  submit(x, b);
  assert.equal(view(x, b).posts.length, 2);
  const at = Date.now() + 30000;
  call(x, 'visibility', { mode: 'timed', at });
  assert.equal(view(x, b).posts.length, 1);
  assert.equal(nextPostChangeAt(x), at);
  call(x, 'visibility', { mode: 'review' });
  assert.equal(C.canReadPost(x, b, p), false);
  call(x, 'approve', { post: p.id, revision: p.revision });
  assert.equal(C.canReadPost(x, b, p), true);
  C.updatePost(
    x,
    a,
    {
      postId: p.id,
      baseRevision: p.revision,
      operationId: 'edit-000000000000001',
      sectionId: 'share',
      title: '改',
      body: '改',
    },
    time,
  );
  assert.equal(p.status, 'pending');
  assert.equal(C.canReadPost(x, b, p), false);
});
test('C03 跨組貼文、搜尋、匯出、白板、互評與附件隔離', () => {
  const x = make();
  x.sections[1].postingGroupId = 'g';
  x.studentGroups = { groups: [{ id: 'g', name: 'A組' }], assignments: [{ key: 'sub:a', groupId: 'g' }] };
  const p = submit(x, a);
  p.whiteboardEnabled = true;
  x.peerReviews = [{ id: 'task', tasks: [{ postId: p.id, memberKeys: ['sub:b'] }] }];
  call(x, 'groups', { enabled: true });
  assert.equal(view(x, b).sections.length, 2);
  assert.equal(view(x, a).posts.length, 1);
  assert.equal(C.canReadPost(x, b, p), false);
  assert.equal(C.shareSnapshot(view(x, b)).posts.length, 0);
  assert.equal(C.peerReviewState(x, b).activities.length, 0);
  assert.throws(() => C.publicStickyBoard(x, b, p.id));
  assert.throws(() => submit(x, b));
  call(x, 'groups', { enabled: false });
  assert.equal(view(x, b).posts.length, 1);
});
test('C04 階段自訂、指定互評、復原與過期畫面保護', () => {
  const x = make();
  x.peerReviews = [{ id: 'r', open: false, revision: 1, tasks: [] }];
  const old = C.boardSettings(x);
  call(x, 'phase', { phase: 'explain' });
  assert.equal(x.locked, true);
  assert.throws(() => submit(x, a));
  assert.throws(() => call(x, 'undo', { rev: 0 }));
  call(x, 'undo');
  assert.deepEqual(C.boardSettings(x), old);
  call(x, 'phase', {
    phase: 'answer',
    custom: { mode: 'first', comments: true, posting: true, groups: false, peer: false },
  });
  assert.equal(C.boardSettings(x).comments, true);
  call(x, 'phase', { phase: 'peer', task: 'r' });
  assert.equal(x.peerReviews[0].open, true);
  call(x, 'undo');
  assert.equal(x.peerReviews[0].open, false);
  for (const phase of ['share', 'end', 'prepare', 'discuss', 'reflect']) call(x, 'phase', { phase });
});
test('C07 原文、原因、重交與最後評分限本人及教師', () => {
  const x = make(),
    p = submit(x, a);
  const req = { post: p.id, revision: p.revision, reason: '缺少證據', advice: '請補照片' };
  call(x, 'return', req);
  assert.ok(JSON.stringify(view(x, a)).includes(req.reason));
  assert.ok(!JSON.stringify(view(x, b)).includes(req.reason));
  assert.throws(() => call(x, 'history', req, a));
  C.updatePost(
    x,
    a,
    {
      postId: p.id,
      baseRevision: p.revision,
      operationId: 'updated-000000000000',
      sectionId: 'share',
      title: '補交',
      body: '新證據',
    },
    time,
  );
  const result = call(x, 'history', { ...req, revision: p.revision });
  assert.deepEqual(
    result.versions.map((v) => v.body),
    ['作答', '新證據'],
  );
  call(x, 'final', { ...req, revision: p.revision, score: 9 });
  assert.match(view(x, a).lesson.notices[0].text, /9 分/);
  assert.equal(view(x, b).lesson.notices.length, 0);
});
test('C08 暫停、續時、延長、指定活動到期及解除', () => {
  const x = make();
  call(x, 'timer', { op: 'start', target: 'posting', seconds: 60 });
  call(x, 'timer', { op: 'pause' });
  assert.ok(x.lesson.timer.paused > 0);
  call(x, 'timer', { op: 'extend' });
  assert.ok(x.lesson.timer.paused > 60000);
  call(x, 'timer', { op: 'resume' });
  call(x, 'timer', { op: 'stop' });
  assert.throws(
    () => submit(x, a),
    (e) => e.code === 'ACTIVITY_CLOSED',
  );
  assert.equal(view(x, a).locked, true);
  submit(x, teacher);
  call(x, 'timer', { op: 'clear' });
  submit(x, a);
});
test('C12 匿名、記名、去重、截止與跨輪隔離', () => {
  const x = make();
  call(x, 'openExit', { anonymous: true });
  const msg = { id: x.lesson.exit.id, learned: '光合作用', level: 4, question: '葉綠素', unclear: '' };
  call(x, 'respond', msg, a);
  call(x, 'respond', msg, a);
  assert.deepEqual(call(x, 'read').exit.answers, [
    { learned: '光合作用', level: 4, question: '葉綠素', unclear: '' },
  ]);
  assert.ok(!JSON.stringify(view(x, b)).includes(msg.learned));
  call(x, 'closeExit');
  call(x, 'openExit', { anonymous: false });
  assert.throws(() => call(x, 'respond', msg, b));
  call(x, 'respond', { ...msg, id: x.lesson.exit.id }, b);
  assert.equal(call(x, 'read').exit.answers[0].name, b.name);
  call(x, 'timer', { op: 'start', target: 'exit', seconds: 60 });
  call(x, 'timer', { op: 'stop' });
  assert.throws(() => call(x, 'respond', { ...msg, id: x.lesson.exit.id }, a));
});

test('C01 各欄進度不計取消的讚，教師名冊不含學生識別鍵', () => {
  const x = make(),
    p = submit(x, a);
  p.likes = [{ sub: b.sub, liked: false }];
  const r = call(x, 'read');
  assert.equal(r.totals.find((t) => t.id === 'share').sent, 1);
  assert.equal(r.rows.find((t) => t.name === b.name).likes, 0);
  assert.ok(r.rows.every((v) => !Object.hasOwn(v, 'sub')));
});
test('C03 教師學生預覽仍可見一般欄，指定組及預覽便利貼隔離', () => {
  const x = make();
  x.sections[1].postingGroupId = 'g';
  x.studentGroups = { groups: [{ id: 'g', name: '第 1 組' }], assignments: [{ key: 'sub:a', groupId: 'g' }] };
  const p = submit(x, a);
  p.whiteboardEnabled = true;
  submit(x, b, 'question');
  call(x, 'groups', { enabled: true });
  const student = C.publicStudentBoard(x, teacher);
  assert.equal(student.sections.length, 2);
  assert.equal(student.posts.length, 1);
  assert.throws(() => C.publicStickyBoard(x, teacher, p.id, true));
});
test('C08 未重新載入也強制截止，其他活動不被停止', () => {
  const x = make(),
    p = submit(x, a);
  call(x, 'timer', { op: 'start', target: 'interaction', seconds: 1 });
  x.lesson.timer.end = Date.now() - 10;
  assert.throws(
    () => C.addComment(x, b, { operationId: 'comment-00000000001', postId: p.id, body: '試' }, time),
    (e) => e.code === 'ACTIVITY_CLOSED',
  );
  submit(x, b);
});
test('C12 歷次匿名回饋由教師查詢，禁止跨身分取回', () => {
  const x = make();
  call(x, 'openExit', { anonymous: true });
  const id = x.lesson.exit.id;
  call(x, 'respond', { id, learned: '光', unclear: '', question: '', level: 5 }, a);
  call(x, 'closeExit');
  call(x, 'openExit', { anonymous: false });
  assert.throws(() => call(x, 'round', { id }, b));
  const e = call(x, 'round', { id });
  assert.equal(e.answers.length, 1);
  assert.ok(!('name' in e.answers[0]) && !('sub' in e.answers[0]));
});

test('C01 座號限教師修改，名冊異動後拒絕舊索引', () => {
  const x = make(),
    info = call(x, 'read'),
    i = info.rows.findIndex((r) => r.name === a.name);
  const request = { name: a.name, index: i, number: '03', version: info.version };
  assert.throws(() => call(x, 'seat', request, b));
  call(x, 'seat', request);
  assert.equal(call(x, 'read').rows[i].number, '03');
  assert.throws(() => call(x, 'seat', request));
  assert.ok(!JSON.stringify(view(x, b)).includes('seats'));
});
test('C07 學習評量依重交版本留存，其他學生不得讀取教師評語', () => {
  const x = make(),
    p = submit(x, a);
  call(x, 'return', { post: p.id, revision: p.revision, reason: '補充', advice: '描述細節' });
  C.updatePost(
    x,
    a,
    {
      postId: p.id,
      baseRevision: p.revision,
      operationId: 'resubmit-00000000001',
      sectionId: 'share',
      title: '補交',
      body: '增加有關太陽位置和樹木影子之間的關係。',
    },
    time,
  );
  const v = C.learning(x, teacher, { action: 'read', scope: { kind: 'all', post: p.id } });
  C.learning(x, teacher, {
    action: 'save',
    score: 8,
    confirmed: true,
    comment: '細節完整',
    shared: false,
    index: 0,
    tag: v.rows[0].tag,
    version: v.version,
    scope: v.scope,
  });
  assert.equal(call(x, 'history', { post: p.id, revision: p.revision }).versions.at(-1).assessment.score, 8);
  assert.ok(!JSON.stringify(view(x, b)).includes('細節完整'));
});
import { Store } from '../src/web/../server/database.mjs';
import { BoardService } from '../src/web/../server/boards.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('C 課堂 RPC 實際 SQLite 交易、重新讀取及看板隔離', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mypad-lesson-'));
  const db = new Store(dir);
  try {
    const api = new BoardService(db);
    const board = make();
    submit(board, a);
    db.saveBoard({ id: '', data: board, meta: { status: 'ready', revision: 1, joinCode: '123456' } });
    const rpc = (who, name, p) => api.call('', name, [p], who, 'http://localhost');
    rpc(b, 'getBoard');
    assert.equal(
      rpc(teacher, 'lessonControl', { action: 'read' }).rows.find((r) => r.name === b.name).recent,
      true,
    );
    rpc(teacher, 'lessonControl', { action: 'visibility', rev: 0, mode: 'first' });
    assert.equal(rpc(b, 'getBoard').posts.length, 0);
    assert.equal(db.board('').data.lesson.rule.mode, 'first');
    assert.throws(() => rpc(b, 'lessonControl', { action: 'read' }));
    assert.equal(db.board('').meta.joinCode, '123456');
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
