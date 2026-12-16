import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createBoard, joinBoard, publicBoard, submitPost, updatePost, sectionsRevision } from '../src/web/core.js';
import { groupRoster, groupRevision, manageGroups } from '../src/web/groups.js';
import { mayPostToSection, studentKey } from '../src/web/group-access.js';
import { getLotteryState } from '../src/web/lottery.js';

const teacher = { sub: 'teacher', email: 'teacher@example.test', name: '老師' };
const id = () => randomBytes(32).toString('hex');
const post = sectionId => ({ operationId: id(), title: '課堂練習', body: '作答', sectionId });
function setup(n) {
  const b = createBoard(teacher, 'now');
  b.moderationRequired = false;
  const people = Array.from({length: n}, (_, i) => ({
    sub: 'person' + i, name: '學生' + (n - i), email: i % 2 ? '' : i + '@example.test',
  }));
  for (const [i, person] of people.entries()) joinBoard(b, person, new Date(1700000000000 + i).toISOString());
  const input = (action, extra) => ({ operationId: id(), baseRevision: groupRevision(b), action, ...extra });
  const auto = extra => input('auto', { count: 6, method: 'sequential', joinedCount: n,
    createSections: true, sectionsRevision: sectionsRevision(b), ...extra });
  const run = data => manageGroups(b, teacher, data);
  return { b, people, input, auto, run };
}
const denied = (fn, code = 'GROUP_POST_FORBIDDEN') => assert.throws(fn, e => e.code === code);

test('分組總表依首次加入順序，36 位分 6 組，保留原欄位、既有課堂與未加入名單', () => {
  const { b, people, auto, run } = setup(36);
  b.members.reverse();
  b.members.push({ ...teacher, status: 'active' }, { sub: 'removed', status: 'removed' });
  b.classroomRoster = { students: [{ name: '尚未加入', email: 'pending@example.test' }, people[2]] };
  b.sections[1].name = '第一組';
  const old = submitPost(b, people[8], post('share'), 'now').post;
  const op = auto();
  assert.equal(run(op).changed, true);
  const data = groupRoster(b, teacher);
  assert.equal(data.groups.length, 6);
  assert.equal(data.students.length, 37);
  assert.equal(data.students.at(-1).groupId, null);
  assert.equal(b.sections.length, 8);
  assert.equal(data.sections.find(s => s.id === 'share').groupId, data.groups[0].id);
  assert.equal(b.posts[0].id, old.id);
  for (const [i, person] of people.entries()) {
    const index = Math.floor(i / 6);
    assert.equal(data.students[i].key, studentKey(person));
    assert.equal(data.students[i].groupName, '第' + (index + 1) + '組');
    const view = publicBoard(b, person);
    assert.ok(!JSON.stringify(view).includes('assignments'));
    assert.equal(view.sections.filter(s => s.postingGroupId && mayPostToSection(view, s.id)).length, 1);
    assert.ok(mayPostToSection(view, 'notice'));
  }
  const group2 = b.sections.find(s => s.postingGroupId === data.groups[1].id);
  const before = JSON.stringify(b);
  denied(() => submitPost(b, people[0], post(group2.id), 'now'));
  denied(() => submitPost(b, people[8], post('share'), 'now'));
  denied(() => updatePost(b, people[8], { ...post('share'), postId: old.id, baseRevision: 1 }, 'now'));
  denied(() => groupRoster(b, people[0]), 'FORBIDDEN');
  denied(() => manageGroups(b, people[0], auto()), 'FORBIDDEN');
  assert.equal(run(op).changed, false);
  assert.equal(JSON.stringify(b), before);
  assert.ok(submitPost(b, people[0], post('share'), 'now').changed);
  assert.ok(submitPost(b, teacher, post(group2.id), 'now').changed);
  const lottery = getLotteryState(b, teacher);
  assert.equal(lottery.joinedGroups[lottery.joinedNames.indexOf(people[0].name)], '第1組');
});

test('亂數分組人數平均，重送不重抽，重分組不新增重複欄位', () => {
  const { b, auto, run } = setup(37);
  run(auto());
  const previous = groupRoster(b, teacher), ids = b.sections.map(s => s.id);
  const op = auto({ method: 'random' });
  const original = Math.random;
  try {
    Math.random = () => 0;
    run(op);
  } finally { Math.random = original; }
  const data = groupRoster(b, teacher);
  assert.deepEqual(data.groups.map(g => data.students.filter(s => s.groupId === g.id).length), [7,6,6,6,6,6]);
  assert.notDeepEqual(data.students, previous.students);
  assert.deepEqual(b.sections.map(s => s.id), ids);
  assert.equal(run(op).changed, false);
  assert.deepEqual(groupRoster(b, teacher), data);
  denied(() => run({ ...op, count: 3 }), 'OPERATION_CONFLICT');
});

test('手動分組、舊版同名欄位、明確開放和未分組者均套用同一權限', () => {
  const { b, people, input, run } = setup(3);
  const group = input('create', { name: '第 1 組' });
  run(group);
  run(input('assign', { groupId: group.operationId, studentKeys: [studentKey(people[0])] }));
  b.sections[0].name = '第一組';
  const view = publicBoard(b, people[1]);
  assert.equal(view.sections[0].canPost, false);
  delete view.sections[0].canPost;
  assert.equal(mayPostToSection(view, 'notice'), false);
  denied(() => submitPost(b, people[1], post('notice'), 'now'));
  run(input('rename', { name: '藍隊', groupId: group.operationId }));
  denied(() => submitPost(b, people[2], post('notice'), 'now'));
  run(input('restrict', { groupId: null, sectionId: 'notice' }));
  b.sections[0].name = '藍隊';
  assert.ok(submitPost(b, people[2], post('notice'), 'now').changed);
});

test('無效組數、名單或欄位過期、欄位額度不足時整筆不寫入', () => {
  const { b, auto, run } = setup(6);
  const before = JSON.stringify(b);
  for (const count of [0, -1, 2.5, 7, 51, '6']) denied(() => run(auto({ count })), 'INVALID_INPUT');
  denied(() => run(auto({ method: 'other' })), 'INVALID_INPUT');
  denied(() => run(auto({ joinedCount: 5 })), 'INVALID_STUDENT');
  denied(() => run(auto({ sectionsRevision: 0 })), 'GROUP_CONFLICT');
  assert.equal(JSON.stringify(b), before);
  while (b.sections.length < 49) b.sections.push({ id: id(), name: '共用' + b.sections.length });
  const full = JSON.stringify(b);
  denied(() => run(auto()), 'SECTION_LIMIT');
  assert.equal(JSON.stringify(b), full);
  run(auto({ createSections: false }));
  assert.equal(b.sections.length, 49);
  assert.equal(b.studentGroups.groups.length, 6);
});
