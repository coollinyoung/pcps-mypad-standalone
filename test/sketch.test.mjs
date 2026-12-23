import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneTeachingBoard } from '../src/web/board-copy.js';
import * as core from '../src/web/core.js';
import { courseSnapshot, buildCourseBoard } from '../src/web/course-package.js';
import { createCourseArchive, openCourseArchive } from '../src/web/course-archive.js';
import { createStudentLab } from '../src/web/student-lab.js';
import { sketchBounds } from '../src/web/sketch-board.js';
import { emptyInk } from '../src/web/wall-ink.js';

const teacher = { sub: 'teacher', name: '教師' },
  co = { sub: 'co', email: 'co@example.test', name: '協同' };
const [a, b, c] = ['a', 'b', 'c'].map((sub) => ({ sub, name: '模擬成員' + sub }));
const when = '2026-12-20T01:00:00Z';
let seq = 0;
const uid = () => 'sketch-test-action-' + ++seq;
const step = { type: 'step', a: '', w: 28, c: '#df3946', number: 1, points: [[25, 30]] };
function fixture() {
  const board = core.createBoard(teacher, when);
  board.coTeachers = [co];
  for (const m of [a, b, c]) core.joinBoard(board, m, when);
  board.studentGroups = {
    groups: [
      { id: 'one', name: '第一組' },
      { id: 'two', name: '第二組' },
    ],
    assignments: [a, b, c].map((m) => ({ key: 'sub:' + m.sub, groupId: m === c ? 'two' : 'one' })),
  };
  board.sections.find((s) => s.id === 'share').postingGroupId = 'one';
  const toggle = (user, enabled) =>
    core.setBoardSetting(board, user, {
      key: 'sketchBoard',
      enabled,
      operationId: uid(),
      baseRevision: core.settingRevision(board, 'sketchBoard'),
    });
  const postId = uid();
  const create = (user, height = 750, background) =>
    core.saveWallInk(board, user, {
      sketchAction: 'create',
      height, background,
      title: '分組討論',
      sectionId: 'share',
      operationId: postId,
      settingRevision: 2,
      mode: 'group',
      groupId: 'one',
      marks: [step],
    });
  const write = (user, options = {}) =>
    core.saveWallInk(board, user, {
      sketchAction: 'append',
      postId,
      epoch: 1,
      mark: step,
      operationId: uid(),
      settingRevision: 2,
      ...options,
    });
  const view = (user) => core.publicBoard(board, user).posts.find((p) => p.id === postId)?.sketch;
  return { board, toggle, create, write, view };
}
test('預設關閉且獨立於牆面畫筆，只有授課教師能切換和建立', () => {
  const { board, toggle, create, write, view } = fixture();
  assert.equal(core.publicBoard(board, teacher).settings.sketchBoard, false);
  assert.throws(() => create(teacher));
  for (const u of [a, co]) assert.throws(() => toggle(u, true), { code: 'FORBIDDEN' });
  toggle(teacher, true);
  for (const u of [a, co]) assert.throws(() => create(u), { code: 'FORBIDDEN' });
  assert.equal(create(teacher).saved, true);
  assert.equal(create(teacher).saved, false);
  assert.throws(() => core.saveWallInk(board, a, emptyInk()), { code: 'FORBIDDEN' });
  toggle(teacher, false);
  for (const u of [teacher, co, a, c]) {
    const paper = view(u);
    assert.equal(paper.write, false);
    assert.equal(paper.height, 750);
    assert.deepEqual(paper.marks.map((mark) => mark.points), [step.points]);
    assert.ok(!('by' in paper.marks[0]) && !('receipts' in paper));
    for (const sketchAction of ['append', 'erase', 'clear', 'scope']) {
      assert.throws(
        () => write(u, { sketchAction, settingRevision: 3, rev: 1, markId: paper.marks[0].id }),
        { code: 'FEATURE_DISABLED' },
      );
    }
  }
  assert.throws(() => create(teacher), { code: 'FEATURE_DISABLED' });
  toggle(teacher, true);
  assert.equal(view(a).marks.length, 1);
  assert.throws(() => write(a), { code: 'SETTINGS_CONFLICT' });
  write(a, { settingRevision: 4 });
});
test('關閉共作後保留白板與縮圖所需筆跡，仍遵守原貼文可見範圍', () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher, 1550);
  write(a, { mark: { ...step, points: [[100, 1400]] } });
  const original = view(a);
  toggle(teacher, false);
  assert.deepEqual(view(a), { ...original, write: false });
  assert.equal(core.publicStudentBoard(board, teacher).posts[0].sketch.write, false);
  board.sections.find((s) => s.id === 'share').hidden = true;
  assert.equal(view(a), undefined);
  board.sections.find((s) => s.id === 'share').hidden = false;
  board.posts[0].deletedAt = when;
  assert.equal(view(teacher), undefined);
  assert.equal(view(a), undefined);
});
test('同組增量合併與重送、學生只能擦自己的筆跡，關閉投稿、換組及移除均立即生效', () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher);
  assert.equal(view(a).write, true);
  assert.equal(view(c).write, false);
  assert.throws(() => write(c), { code: 'FORBIDDEN' });
  const first = uid();
  write(a, { operationId: first });
  write(b);
  assert.equal(write(a, { operationId: first }).saved, false);
  assert.deepEqual(
    view(a).marks.map((m) => m.number),
    [1, 2, 3],
  );
  assert.deepEqual(
    view(a).marks.map((m) => m.mine),
    [false, true, false],
  );
  assert.ok(!view(a).marks.some((m) => 'by' in m));
  assert.throws(() => write(b, { sketchAction: 'erase', markId: first }));
  write(a, { sketchAction: 'erase', markId: first });
  write(a, { operationId: first });
  assert.equal(view(a).marks.length, 2);
  board.locked = true;
  assert.throws(() => write(a));
  board.locked = false;
  board.studentGroups.assignments[0].groupId = 'two';
  assert.throws(() => write(a));
  board.sections.find((s) => s.id === 'share').postingGroupId = null;
  assert.throws(() => write(b));
  board.sections.find((s) => s.id === 'share').postingGroupId = 'one';
  board.members.find((m) => m.sub === b.sub).status = 'removed';
  assert.throws(() => write(b));
});
test('清空、調整範圍與封存後，過期筆畫不會寫回，拒絕非白板向量', () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher);
  assert.throws(() => write(a, { mark: { ...step, a: 'page' } }));
  assert.throws(() => write(a, { mark: { ...step, points: [[1000001, 0]] } }));
  assert.throws(() => write(a, { sketchAction: 'clear', rev: 1 }));
  assert.throws(() => write(co, { sketchAction: 'scope', mode: 'teacher' }));
  assert.throws(() => write(teacher, { sketchAction: 'scope', mode: 'class' }));
  write(b);
  assert.throws(() => write(teacher, { sketchAction: 'clear', rev: 1 }));
  write(teacher, { sketchAction: 'clear', rev: 2 });
  assert.throws(() => write(a));
  write(b, { epoch: 2 });
  write(teacher, { sketchAction: 'scope', epoch: 2, mode: 'teacher' });
  assert.equal(view(a).write, false);
  assert.throws(() => write(a, { epoch: 3 }));
  board.posts[0].deletedAt = when;
  assert.throws(() => write(teacher, { epoch: 3 }));
});
test('課程 ZIP 帶回白板及開關，跨班級不沿用原組別與作者身分', async () => {
  const { board, toggle, create, write } = fixture();
  toggle(teacher, true);
  create(teacher, 1550);
  write(a, { mark: { ...step, points: [[35, 1500]] } });
  const zip = await createCourseArchive(courseSnapshot(board, teacher), async () => {});
  const { manifest } = await openCourseArchive(zip);
  const next = buildCourseBoard(manifest, board, teacher, 'd'.repeat(64), '匯入', when);
  assert.equal(next.interactions.sketchBoard, true);
  const x = next.posts[0].sketch;
  assert.equal(x.mode, 'teacher');
  assert.equal(x.height, 1550);
  assert.deepEqual(x.marks[1].points, [[35, 1500]]);
  assert.equal(x.marks.length, 2);
  assert.ok(x.marks.every((m) => !m.by));
});

test('測試學生只寫入獨立練習副本，教師的唯讀學生檢視不取得書寫權', async () => {
  const { board, toggle, create, view } = fixture();
  toggle(teacher, true);
  const bg = { ...uploadBackground(board), zoom: 249 };
  create(teacher, 750, bg);
  const source = core.publicStudentBoard(board, teacher);
  assert.equal(source.posts[0].sketch.write, false);
  const state = { token: 'mock-owner', identity: teacher, board: core.publicBoard(board, teacher) };
  const lab = createStudentLab(async (name) => assert.fail('不得連到正式資料 ' + name));
  lab.enter(state, 0, 'one', source);
  const boardView = await lab.call('getBoard', state.token);
  const p = boardView.posts[0];
  assert.equal(p.sketch.write, true);
  assert.deepEqual(p.sketch.background, bg);
  assert.equal(p.attachments.length, 0);
  const response = await lab.call('saveWallInk', state.token, {
    sketchAction: 'append',
    mark: step,
    epoch: p.sketch.epoch,
    operationId: uid(),
    postId: p.id,
    settingRevision: boardView.settingRevisions.sketchBoard,
  });
  assert.equal(response.sketch.marks.length, 2);
  assert.deepEqual(response.sketch.background, bg);
  lab.leave(state);
  assert.equal(view(teacher).marks.length, 1);
});
test('全班共作需明確選擇，協同教師仍受原有畫筆設定限制', () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher);
  board.wallInk = { ...emptyInk(), co: false };
  assert.equal(view(co).write, false);
  assert.throws(() => write(co), { code: 'FORBIDDEN' });
  board.sections.find((s) => s.id === 'share').postingGroupId = null;
  assert.equal(view(c).write, false);
  write(teacher, { sketchAction: 'scope', mode: 'class' });
  write(c, { epoch: 2 });
  assert.equal(view(b).marks.length, 2);
  board.sections.find((s) => s.id === 'share').hidden = true;
  assert.throws(() => write(c, { epoch: 2 }));
});

function uploadBackground(board, digit = 'a', who = teacher) {
  const assetId = digit.repeat(64);
  (board.assets ||= []).push({ id: assetId, name: '底圖.jpg', source: 'upload', mime: 'image/jpeg',
    status: 'ready', size: 4, ownerSub: who.sub });
  return { assetId, zoom: 100, x: 0, y: 0 };
}
test('COL-07 底圖與筆跡獨立並行，教師才可更換、縮放及移除，關閉後唯讀', () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  const bg = uploadBackground(board);
  const change = (user, background, backgroundRevision = 0) =>
    write(user, { sketchAction: 'background', backgroundRevision, background });
  create(teacher, 750, bg);
  assert.deepEqual(view(a).background, bg);
  assert.equal(core.publicBoard(board, teacher).posts[0].attachments.length, 0);
  for (const who of [a, co]) assert.throws(() => change(who, null));
  for (const zoom of [9, 501, 1.5, Infinity]) assert.throws(() => change(teacher, { ...bg, zoom }));
  write(a);
  const large = { ...bg, zoom: 500, x: -125, y: 17 };
  change(teacher, large);
  assert.throws(() => change(teacher, null), { code: 'OPERATION_CONFLICT' });
  assert.deepEqual(view(a).background, large);
  assert.equal(view(a).marks.length, 2);
  const other = uploadBackground(board, 'b', a);
  assert.throws(() => change(teacher, other, 1));
  const next = { ...uploadBackground(board, 'c'), zoom: 10 };
  change(teacher, next, 1);
  assert.deepEqual(view(a).background, next);
  toggle(teacher, false);
  assert.equal(view(a).write, false);
  assert.deepEqual(view(a).background, next);
  toggle(teacher, true);
  write(teacher, { sketchAction: 'background', settingRevision: 4, backgroundRevision: 2, background: null });
  assert.equal(view(a).background, undefined);
  assert.equal(view(a).marks.length, 2);
});
test('COL-07 舊白板加底圖、修改貼文與課程 ZIP 往返，保留縮放並重建附件識別碼', async () => {
  const { board, toggle, create, write } = fixture();
  toggle(teacher, true);
  create(teacher);
  const bg = { ...uploadBackground(board), zoom: 185, y: -20 };
  write(teacher, { sketchAction: 'background', background: bg, backgroundRevision: 0 });
  const p = board.posts[0];
  core.updatePost(board, teacher, { title: '新標題', body: p.body, sectionId: p.sectionId,
    postId: p.id, baseRevision: p.revision, operationId: uid() }, when);
  assert.equal(p.attachments[0].id, bg.assetId);
  const copy = cloneTeachingBoard(board, teacher, {
    operationId: '8'.repeat(64), baseVersion: board.version, title: '共作副本',
  }, when);
  const copied = core.publicBoard(copy, teacher).posts[0];
  assert.notEqual(copied.sketch.background.assetId, bg.assetId);
  assert.deepEqual(copied.sketch.background, { ...bg, assetId: copy.posts[0].attachments[0].id });
  const zip = await createCourseArchive(courseSnapshot(board, teacher), async id => {
    assert.equal(id, bg.assetId);
    return Uint8Array.of(255, 216, 255, 217);
  });
  const { manifest } = await openCourseArchive(zip);
  const next = buildCourseBoard(manifest, board, teacher, 'f'.repeat(64), '底圖匯入', when);
  const result = core.publicBoard(next, teacher).posts[0];
  assert.equal(result.attachments.length, 0);
  assert.equal(result.sketch.marks.length, 1);
  const newId = next.posts[0].attachments[0].id;
  assert.notEqual(newId, bg.assetId);
  assert.deepEqual(result.sketch.background, { ...bg, assetId: newId });
});

test('六款圖章按鈕沿用原編號，組員可連續蓋印，關閉共作仍可檢視', () => {
  const { toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher);
  const order = [0, 1, 2, 3, 3, 4, 5];
  const stamp = (badge, i) => ({ type: 'stamp', a: '', w: 88, c: '#df3946', badge, points: [[70 + i * 110, 120]] });
  order.forEach((badge, i) => write(i % 2 ? teacher : a, { mark: stamp(badge, i) }));
  const badges = (user) => view(user).marks.filter((m) => m.type === 'stamp').map((m) => m.badge);
  assert.deepEqual(badges(b), order);
  assert.throws(() => write(c, { mark: stamp(0, 1) }));
  toggle(teacher, false);
  assert.deepEqual(badges(a), order);
  assert.throws(() => write(a, { mark: stamp(5, 1), settingRevision: 3 }), { code: 'FEATURE_DISABLED' });
});

test('組員在原框兩側共作，投影、縮圖與課程 ZIP 保留座標，視角不存入作品', async () => {
  const { board, toggle, create, write, view } = fixture();
  toggle(teacher, true);
  create(teacher);
  const points = [[-2400.25, -1250], [3500, 2450.75]];
  for (const [i, member] of [a, b].entries())
    write(member, { mark: { ...step, points: [points[i]] } });
  assert.throws(() => write(c));
  for (const member of [a, b, teacher]) {
    const projection = view(member);
    assert.deepEqual(projection.marks.slice(1).map(m => m.points[0]), points);
    assert.equal('offsetX' in projection || 'zoom' in projection, false);
    const [x, y, w, h] = sketchBounds(projection);
    assert.ok(x < -2400 && y < -1250 && x + w > 3500 && y + h > 2450);
  }
  const zip = await createCourseArchive(courseSnapshot(board, teacher), async () => {});
  const { manifest } = await openCourseArchive(zip);
  const copy = buildCourseBoard(manifest, board, teacher, 'd'.repeat(64), '匯入', when);
  assert.deepEqual(copy.posts[0].sketch.marks.slice(1).map(m => m.points[0]), points);
});
