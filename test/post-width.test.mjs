import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { orderedVisiblePosts } from '../src/web/post-viewer.js';
import * as C from '../src/web/bundle.js';
import { shareSnapshot } from '../src/web/share-data.js';
import { validateTeacherCourse, TEACHER_COURSE_FORMAT } from '../src/web/teacher-course.js';

const id = () => randomBytes(32).toString('hex');
const owner = { sub: 't', email: 't@example.test', name: '教師' };
const co = { sub: 'co', email: 'co@example.test', name: '協同教師' };
const pupil = { sub: 's', email: 's@example.test', name: '學生' };
const now = '2026-12-12T00:00:00.000Z';

const request = (b, postWidth) => ({
  title: b.title, description: b.description, backgroundId: b.backgroundId || null,
  baseRevision: b.appearanceRevision || b.appearance?.revision || 1, operationId: id(), postWidth,
});

test('width is a board setting with teacher permissions, conflict detection and idempotent retries', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  b.coTeachers = [{ sub: co.sub, email: co.email }];
  assert.equal(C.publicBoard(b, pupil).appearance.postWidth, 'standard');
  const original = structuredClone(b);
  const wide = request(b, 'wide');
  assert.throws(() => C.setBoardAppearance(b, pupil, wide), { code: 'FORBIDDEN' });
  for (const value of [null, 230, '340px', 'narrow', true, ['standard']]) {
    assert.throws(() => C.setBoardAppearance(b, owner, request(b, value)), { code: 'INVALID_INPUT' });
  }
  assert.equal(C.setBoardAppearance(b, owner, request(b, 'standard')).changed, false);
  assert.deepEqual(b, original);
  assert.equal(C.setBoardAppearance(b, co, wide).changed, true);
  assert.equal(C.setBoardAppearance(b, co, wide).changed, false);
  assert.equal(b.version, original.version + 1);
  assert.equal(C.publicBoard(b, pupil).appearance.postWidth, 'wide');
  assert.throws(() => C.setBoardAppearance(b, owner, { ...wide, postWidth: 'standard' }),
    { code: 'OPERATION_CONFLICT' });
  assert.throws(() => C.setBoardAppearance(b, owner, request(original, 'standard')),
    { code: 'APPEARANCE_CONFLICT' });
  assert.equal(C.setBoardAppearance(b, owner, request(b, 'standard')).changed, true);
  assert.equal(C.publicBoard(b, pupil).appearance.postWidth, 'standard');
  assert.deepEqual(b.sections, original.sections);
});

test('older boards retain 340px, older clients preserve either width, copies and transfers keep the choice', () => {
  const b = C.createBoard(owner, now);
  delete b.postWidth;
  assert.equal(C.publicBoard(b, owner).appearance.postWidth, 'wide');
  const legacy = C.courseSnapshot(b, owner).manifest;
  delete legacy.postWidth;
  assert.equal(C.buildCourseBoard(legacy, b, owner, id(), '匯入舊課程', now).postWidth, 'wide');
  for (const width of ['wide', 'standard']) {
    C.setBoardAppearance(b, owner, request(b, width));
    const oldSave = { ...request(b), title: '舊版更名 ' + width };
    delete oldSave.postWidth;
    assert.equal(C.setBoardAppearance(b, owner, oldSave).changed, true);
    assert.equal(C.setBoardAppearance(b, owner, oldSave).changed, false);
    const copy = C.cloneTeachingBoard(b, owner, { operationId: id(), baseVersion: b.version, title: '副本' }, now);
    const imported = C.buildCourseBoard(C.courseSnapshot(b, owner).manifest, b, owner, id(), '匯入', now);
    for (const board of [b, copy, imported]) {
      assert.equal(C.publicBoard(board, owner).appearance.postWidth, width);
    }
    assert.equal(shareSnapshot(C.publicBoard(b, owner)).appearance.postWidth, width);
  }
});

test('teacher ZIP validation preserves valid widths and rejects custom CSS values', () => {
  const board = C.createBoard(owner, now);
  const data = { format: TEACHER_COURSE_FORMAT, version: 1, board, files: [] };
  for (const value of ['standard', 'wide']) {
    board.postWidth = value;
    assert.equal(validateTeacherCourse(data).board.postWidth, value);
  }
  board.boardLayout = 'wall';
  assert.equal(validateTeacherCourse(data).board.boardLayout, 'wall');
  board.boardLayout = 'invalid';
  assert.throws(() => validateTeacherCourse(data));
  delete board.boardLayout;
  board.boardFont = 'kai';
  assert.equal(validateTeacherCourse(data).board.boardFont, 'kai');
  board.boardFont = 'other';
  assert.throws(() => validateTeacherCourse(data));
  delete board.boardFont;
  board.postWidth = '650px';
  assert.throws(() => validateTeacherCourse(data));
});

test('the teacher font is shared, validated and carried by copies and courses', () => {
  const b = C.createBoard(owner, now);
  delete b.boardFont;
  C.joinBoard(b, pupil, now);
  const font = () => C.publicBoard(b, pupil).appearance.boardFont;
  const change = (boardFont) => ({ ...request(b, 'standard'), boardFont });
  assert.equal(font(), 'default');
  assert.throws(() => C.setBoardAppearance(b, pupil, change('hei')), { code: 'FORBIDDEN' });
  for (const invalid of ['KaiTi', 'url()', null, 0, ['kai'], {}]) {
    assert.throws(() => C.setBoardAppearance(b, owner, change(invalid)), { code: 'INVALID_INPUT' });
  }
  for (const value of ['kai', 'ming', 'hei', 'default']) {
    const edit = change(value);
    C.setBoardAppearance(b, owner, edit);
    assert.equal(font(), value);
    assert.equal(C.setBoardAppearance(b, owner, edit).changed, false);
    assert.throws(() => C.setBoardAppearance(b, owner, { ...edit, boardFont: value === 'hei' ? 'kai' : 'hei' }),
      { code: 'OPERATION_CONFLICT' });
    C.setBoardAppearance(b, owner, { ...request(b, 'standard'), description: '舊版更新說明 ' + value });
    assert.equal(font(), value);
    const copy = C.cloneTeachingBoard(b, owner, { operationId: id(), baseVersion: b.version, title: '副本' }, now);
    const manifest = C.courseSnapshot(b, owner).manifest;
    assert.equal(copy.boardFont, value);
    assert.equal(C.buildCourseBoard(manifest, b, owner, id(), '匯入', now).boardFont, value);
    assert.equal(shareSnapshot(C.publicBoard(b, owner)).appearance.boardFont, value);
    delete manifest.boardFont;
    assert.equal(C.buildCourseBoard(manifest, b, owner, id(), '舊課程', now).boardFont, 'default');
    assert.throws(() => C.buildCourseBoard({ ...manifest, boardFont: 'custom' }, b, owner, id(), '錯誤', now));
  }
});

test('layout is shared, revisioned and retained by copies, imports and older clients', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, pupil, now);
  delete b.boardLayout;
  const get = () => C.publicBoard(b, pupil).appearance.boardLayout;
  const set = (boardLayout) => ({ ...request(b, 'standard'), boardLayout });
  assert.equal(get(), 'columns');
  assert.throws(() => C.setBoardAppearance(b, pupil, set('wall')), { code: 'FORBIDDEN' });
  for (const invalid of ['custom', 0, null, ['wall'], '']) {
    assert.throws(() => C.setBoardAppearance(b, owner, set(invalid)), { code: 'INVALID_INPUT' });
  }
  const stale = set('table');
  const sections = structuredClone(b.sections);
  for (const value of ['wall', 'table', 'timeline', 'map', 'columns']) {
    const input = set(value);
    assert.equal(C.setBoardAppearance(b, owner, input).changed, true);
    assert.equal(get(), value);
    assert.equal(C.setBoardAppearance(b, owner, input).changed, false);
    assert.throws(() => C.setBoardAppearance(b, owner, { ...input, boardLayout: value === 'table' ? 'wall' : 'table' }),
      { code: 'OPERATION_CONFLICT' });
    assert.throws(() => C.setBoardAppearance(b, owner, stale), { code: 'APPEARANCE_CONFLICT' });
    C.setBoardAppearance(b, owner, { ...request(b, 'wide'), title: '更名 ' + value });
    assert.equal(get(), value);
    const copy = C.cloneTeachingBoard(b, owner, { operationId: id(), baseVersion: b.version, title: '副本' }, now);
    const manifest = C.courseSnapshot(b, owner).manifest;
    assert.equal(copy.boardLayout, value);
    assert.equal(C.buildCourseBoard(manifest, b, owner, id(), '匯入', now).boardLayout, value);
    assert.equal(shareSnapshot(C.publicBoard(b, owner)).appearance.boardLayout, value);
    delete manifest.boardLayout;
    assert.equal(C.buildCourseBoard(manifest, b, owner, id(), '舊課程', now).boardLayout, 'columns');
    assert.throws(() => C.buildCourseBoard({ ...manifest, boardLayout: 'bad' }, b, owner, id(), '錯誤', now));
  }
  assert.deepEqual(b.sections, sections);
});

test('timeline and viewer put pinned posts first, keep section order, omit hidden sections and never mutate post order', () => {
  const board = { sections: [{id: 'a'}, {id: 'b'}], appearance: {boardLayout: 'timeline'}, posts: [
    {id: 'late', sectionId: 'a', createdAt: '2026-12-12T12:00:00Z', pinned: true},
    {id: 'unknown', sectionId: 'a'},
    {id: 'hidden', sectionId: 'c'},
    {id: 'next', sectionId: 'b', createdAt: '2026-01-01T00:00:00Z'},
    {id: 'early', sectionId: 'a', createdAt: '2026-12-12T08:00:00+08:00'},
  ]};
  const original = structuredClone(board.posts);
  assert.deepEqual(orderedVisiblePosts(board).map(p => p.id), ['late', 'early', 'unknown', 'next']);
  board.appearance.boardLayout = 'columns';
  assert.deepEqual(orderedVisiblePosts(board).map(p => p.id), ['late', 'unknown', 'early', 'next']);
  assert.deepEqual(board.posts, original);
});
