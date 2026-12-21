import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as core from '../src/web/core.js';
import { highlightRevision } from '../src/web/post-highlights.js';
import { courseSnapshot, buildCourseBoard } from '../src/web/course-package.js';
import { createCourseArchive, openCourseArchive } from '../src/web/course-archive.js';
import { cloneTeachingBoard } from '../src/web/board-copy.js';
import { copyItem } from '../src/web/copying.js';
import { shareSnapshot } from '../src/web/share-data.js';
import { createPostClock } from '../src/web/post-time-client.js';
import { mutateStickyNote, publicStickyBoard } from '../src/web/sticky-board.js';
import { orderedVisiblePosts } from '../src/web/post-viewer.js';

const teacher = { sub: 'teacher', name: '教師', email: 'teacher@example.test' };
const author = { sub: 'student', name: '作者', email: 'author@example.test' };
const reader = { sub: 'reader', name: '同學', email: 'reader@example.test' };
const now = '2026-12-21T03:10:00.000Z';
const uid = () => randomBytes(32).toString('hex');
const visibility = (p, value) => ({
  postId: p.id, operationId: uid(), kind: 'hiddenByTeacher', value, baseRevision: highlightRevision(p),
});

function fixture() {
  const b = core.createBoard(teacher, now);
  for (const who of [author, reader]) core.joinBoard(b, who, now);
  const input = { operationId: uid(), title: '練習題答案', body: '隱藏測試內容', sectionId: b.sections[0].id };
  const { post: p } = core.submitPost(b, author, { ...input, hiddenByTeacher: true }, now);
  assert.notEqual(p.hiddenByTeacher, true);
  p.status = 'published';
  core.submitPost(b, teacher, { ...input, operationId: uid(), title: '題目', body: '公開內容' }, now);
  return { b, p, input };
}

test('教師隱藏後保留原卡，學生、作者、學生檢視和分享不回傳內容，再按恢復原順序及標記', () => {
  const { b, p } = fixture();
  p.pinned = true;
  const before = core.publicBoard(b, reader).posts;
  const version = b.version;
  const request = visibility(p, true);
  core.setPostHighlight(b, teacher, request);
  assert.equal(core.boardUnchanged(b, version), false);
  assert.equal(core.setPostHighlight(b, teacher, request).changed, false);
  assert.equal(core.boardContentCounts(b, teacher).postCount, 2);
  assert.equal(core.boardContentCounts(b, reader).postCount, 1);
  assert.equal(core.boardContentCounts(b, author).postCount, 1);
  const view = core.publicBoard(b, teacher);
  assert.equal(view.posts[0].hiddenByTeacher, true);
  const clock = createPostClock(() => view, () => {});
  clock.receive(view);
  clock.stop();
  assert.equal(view.posts.length, 2);
  assert.deepEqual(view.scheduledPosts, []);
  assert.deepEqual(orderedVisiblePosts(view).map(x => x.title), ['題目']);
  assert.deepEqual(shareSnapshot(view).posts.map(x => x.title), ['題目']);
  for (const projection of [core.publicBoard(b, reader), core.publicBoard(b, author), core.publicStudentBoard(b, teacher)]) {
    assert.deepEqual(projection.posts.map(x => x.title), ['題目']);
    assert.doesNotMatch(JSON.stringify(projection), /隱藏測試內容|練習題答案/);
  }
  core.setPostHighlight(b, teacher, visibility(p, false));
  const restored = core.publicBoard(b, reader).posts;
  const content = ({ highlightRevision, ...post }) => post;
  assert.deepEqual(restored.map(content), before.map(content));
});

test('學生不能切換隱藏，也不能利用舊卡片讀取附件、編輯、刪除、移動或複製', () => {
  const { b, p, input } = fixture();
  const request = visibility(p, true);
  assert.throws(() => core.setPostHighlight(b, author, request), { code: 'FORBIDDEN' });
  core.setPostHighlight(b, teacher, request);
  assert.throws(() => core.setPostHighlight(b, teacher, { ...request, operationId: uid(), value: false }),
    { code: 'HIGHLIGHT_CONFLICT' });
  assert.equal(core.canReadPost(b, teacher, p), true);
  assert.equal(core.canReadPost(b, author, p), false);
  assert.equal(core.canReadPost(b, reader, p), false);
  const update = { ...input, operationId: uid(), baseRevision: p.revision, postId: p.id };
  for (const method of ['updatePost', 'deletePost', 'movePost']) {
    assert.throws(() => core[method](b, author, { ...update, targetSectionId: p.sectionId,
      beforePostId: null, baseOrderRevision: core.postOrderRevision(b) }, now), { code: 'NOT_FOUND' });
  }
  assert.throws(() => copyItem(b, author, { ...update, kind: 'post', sourceId: p.id }, now), { code: 'NOT_FOUND' });
  assert.throws(() => core.submitPost(b, author, input, now), { code: 'OPERATION_CONFLICT' });
});

test('解除隱藏不改變審核結果及排程', () => {
  const { b, p } = fixture();
  p.status = 'pending';
  core.setPostHighlight(b, teacher, visibility(p, true));
  assert.equal(core.publicBoard(b, author).posts.length, 1);
  core.setPostHighlight(b, teacher, visibility(p, false));
  assert.equal(core.publicBoard(b, author).posts.length, 2);
  assert.equal(core.publicBoard(b, reader).posts.length, 1);
  p.status = 'published';
  p.displayWindow = { startAt: '2098-01-01T00:00:00.000Z', endAt: null };
  core.setPostHighlight(b, teacher, visibility(p, true));
  assert.equal(core.postVisibleAt(p, Date.parse('2099-01-01')), false);
  core.setPostHighlight(b, teacher, visibility(p, false));
  assert.equal(core.publicBoard(b, reader).posts.length, 1);
  assert.equal(core.postVisibleAt(p, Date.parse('2099-01-01')), true);
});

test('課程 ZIP、複製看板和複製貼文保留隱藏狀態，舊貼文維持可見', async () => {
  const { b, p } = fixture();
  core.setPostHighlight(b, teacher, visibility(p, true));
  const zip = await createCourseArchive(courseSnapshot(b, teacher), async () => {});
  const { manifest } = await openCourseArchive(zip);
  const restored = buildCourseBoard(manifest, b, teacher, uid(), '匯入', now);
  const copy = cloneTeachingBoard(b, teacher, { operationId: uid(), title: '副本', baseVersion: b.version }, now);
  for (const board of [restored, copy]) {
    assert.equal(board.posts.length, 2);
    assert.equal(board.posts[0].hiddenByTeacher, true);
    assert.deepEqual(core.publicStudentBoard(board, teacher).posts.map(x => x.title), ['題目']);
  }
  const result = copyItem(b, teacher, { kind: 'post', sourceId: p.id, operationId: uid(), baseRevision: p.revision }, now);
  assert.equal(b.posts.find(x => x.id === result.postId).hiddenByTeacher, true);
  assert.deepEqual(core.publicBoard(b, reader).posts.map(x => x.title), ['題目']);
});

test('隱藏白板貼文時，學生直接開啟便利貼和學生預覽均受限，解除後保留原便利貼', () => {
  const { b } = fixture();
  const { post } = core.submitPost(b, teacher, { operationId: uid(), title: '小組共作',
    sectionId: b.sections[0].id, body: '', whiteboardEnabled: true }, now);
  mutateStickyNote(b, teacher, { operationId: uid(), postId: post.id, kind: 'add',
    x: 40, y: 50, width: 320, height: 280, body: '小組作品', color: 'yellow' }, now);
  const before = publicStickyBoard(b, reader, post.id).notes;
  assert.equal(before[0].body, '小組作品');
  core.setPostHighlight(b, teacher, visibility(post, true));
  assert.throws(() => publicStickyBoard(b, reader, post.id), { code: 'WHITEBOARD_UNAVAILABLE' });
  assert.throws(() => publicStickyBoard(b, teacher, post.id, true), { code: 'WHITEBOARD_UNAVAILABLE' });
  core.setPostHighlight(b, teacher, visibility(post, false));
  assert.deepEqual(publicStickyBoard(b, reader, post.id).notes, before);
});

test('教師課程包保存隱藏狀態並拒絕錯誤欄位型別', async () => {
  const { TEACHER_COURSE_FORMAT, validateTeacherCourse } = await import('../src/web/teacher-course.js');
  const { b, p } = fixture();
  core.setPostHighlight(b, teacher, visibility(p, true));
  const data = { format: TEACHER_COURSE_FORMAT, version: 1, board: b, files: [] };
  assert.equal(validateTeacherCourse(data).board.posts[0].hiddenByTeacher, true);
  p.hiddenByTeacher = 'false';
  assert.throws(() => validateTeacherCourse(data));
});
