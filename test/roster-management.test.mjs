import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as core from '../src/web/core.js';
import { groupRoster, manageGroups } from '../src/web/groups.js';
import { createStudentLab } from '../src/web/student-lab.js';

const id = () => randomBytes(32).toString('hex');
const teacher = { sub:'t', name:'老師', email:'teacher@example.test' };
const student = { sub:'s', name:'真實名冊學生' };
const at = new Date().toISOString();
const post = sectionId => ({ sectionId, operationId:id(), title:'分組作業', body:'保留作品' });
function fixture() {
  const board = core.createBoard(teacher, at);
  core.joinBoard(board, student, at);
  const roster = () => groupRoster(board, teacher);
  const input = fields => ({operationId:id(), baseRevision:roster().revision, ...fields});
  const change = fields => manageGroups(board, teacher, input(fields));
  return { board, roster, input, change };
}
const remove = row => ({action:'removeStudent', studentKey:row.key, studentStatus:row.status});
const restore = row => ({action:'restoreStudent', studentKey:row.key, studentStatus:'removed'});
const auto = (data, count, method = 'sequential') => ({
  action:'auto', method, count, joinedCount:data.students.length,
  createSections:true, sectionsRevision:data.sectionsRevision,
});

test('測試學生獨立分組，進入後按名冊限制投稿，移除及還原不寫入正式看板', async () => {
  const {board} = fixture();
  const state = { token:'original', identity:teacher, board:core.publicBoard(board, teacher) };
  const view = core.publicStudentBoard(board, teacher);
  const before = JSON.stringify(board);
  const lab = createStudentLab(async name => assert.fail('不應寫入正式看板 ' + name));
  let data = lab.openGroups(state, view);
  function change(fields) {
    data = lab.updateGroups(state, {operationId:id(), baseRevision:data.revision, ...fields}).roster;
  }
  assert.equal(data.students.length, 12);
  assert.ok(data.students.every(s => s.status === 'joined' && s.name.startsWith('測試學生')));
  change(auto(data, 3));
  assert.deepEqual(data.students.map(s=>s.groupId), data.groups.flatMap(g=>Array(4).fill(g.id)));
  const sections = data.groups.map(g=>data.sections.find(s=>s.groupId===g.id));
  lab.enter(state, 11, undefined, view);
  const active = await lab.call('getBoard', state.token);
  assert.deepEqual(sections.map(x=>active.sections.find(s=>s.id===x.id).canPost), [false,false,true]);
  await assert.rejects(lab.call('submitPost',state.token,post(sections[0].id)), {code:'GROUP_POST_FORBIDDEN'});
  await lab.call('submitPost',state.token,post(sections[2].id));
  lab.leave(state);
  const row = data.students[11];
  change(remove(row));
  assert.equal(data.students.length, 11);
  assert.throws(()=>lab.enter(state,11,undefined,view), {code:'INVALID_STUDENT'});
  change(auto(data, 3, 'random'));
  assert.deepEqual(data.groups.map(g=>data.students.filter(s=>s.groupId===g.id).length), [4,4,3]);
  change(restore(row));
  assert.equal(data.students[11].groupId,null);
  change({action:'assign',groupId:data.groups[1].id,studentKeys:[row.key]});
  lab.enter(state,11,data.groups[0].id,view);
  assert.equal(lab.group, data.groups[0].name);
  lab.leave(state);
  lab.enter(state,11,undefined,view);
  assert.equal(lab.group, data.groups[1].name);
  lab.leave(state);
  lab.clear(state);
  assert.equal(lab.openGroups(state,view).groups.length,0);
  assert.equal(JSON.stringify(board),before);
});

test('只有教師可移除及還原，撤銷入班資格與組別，保留作品及其他學生', () => {
  const {board, roster, input, change} = fixture();
  const other = {sub:'other',name:'同學'};
  core.joinBoard(board,other,at);
  const work = core.submitPost(board,student,post('share'),at).post;
  change(auto(roster(),2));
  const [row, peer] = roster().students;
  const req = input(remove(row));
  assert.throws(()=>manageGroups(board,student,req), {code:'FORBIDDEN'});
  assert.throws(()=>change({...remove(row),studentKey:'sub:t'}), {code:'INVALID_STUDENT'});
  assert.ok(manageGroups(board,teacher,req).changed);
  assert.equal(manageGroups(board,teacher,req).changed,false);
  assert.deepEqual(roster().students,[peer]);
  assert.equal(roster().removedStudents[0].key,row.key);
  assert.equal(board.studentGroups.assignments.some(a=>a.key===row.key),false);
  assert.ok(board.posts.some(p=>p.id===work.id));
  assert.throws(()=>core.joinBoard(board,student,at), {code:'MEMBER_REMOVED'});
  assert.throws(()=>core.submitPost(board,student,post('share'),at), {code:'JOIN_REQUIRED'});
  assert.throws(()=>manageGroups(board,other,input(restore(row))),{code:'FORBIDDEN'});
  change(restore(row));
  assert.equal(roster().students.find(s=>s.key===row.key).groupId,null);
  assert.equal(roster().removedStudents.length,0);
  core.requireMember(board,student);
  assert.throws(()=>change(restore(row)),{code:'INVALID_STUDENT'});
});

test('只從本板移除尚未加入的匯入學生，名單狀態有變動時拒絕舊操作', () => {
  const {board,roster,change} = fixture();
  board.classroomRoster = {revision:1,students:[{email:'other@example.test',name:'待加入'}]};
  const row = roster().students.find(s=>s.status==='pending');
  assert.throws(()=>change({...remove(row),studentStatus:'joined'}),{code:'INVALID_STUDENT'});
  change(remove(row));
  assert.equal(board.classroomRoster.students.length,0);
  assert.equal(board.classroomRoster.revision,2);
  assert.equal(roster().students.length,1);
  assert.equal(roster().removedStudents.length,0);
});
