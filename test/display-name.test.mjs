import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { readFileSync } from 'node:fs';
import { setupDisplayName, showAccountIdentity } from '../src/web/account-identity-client.js';
import { normalizeDisplayName } from '../src/web/core.js';
import { pollVersion } from '../src/web/post-time.js';

test('顯示名稱只允許 1 至 20 字，明確恢復原名，禁止空白、控制碼與標籤', () => {
  for (const value of ['', ' ', 'a\nb', '我\u202e師', '<b>姓名</b>', '名'.repeat(21), {sub:'other'}, 42, undefined]) {
    assert.throws(() => normalizeDisplayName(value), e => e.code === 'INVALID_INPUT');
  }
  assert.equal(normalizeDisplayName('   小夏   01  '), '小夏 01');
  assert.equal(normalizeDisplayName('🐬'.repeat(20)), '🐬'.repeat(20));
  assert.equal(normalizeDisplayName(null), '');
  assert.notEqual(pollVersion(7, 500, 'name-1'), pollVersion(7, 500, 'name-2'));
  assert.notEqual(pollVersion(7, 500, 'name-1'), pollVersion(7, 600, 'name-1'));
});

test('首頁與帳號共用表單，取消不送出，舊帳號的延遲回應不套用', async t => {
  const win = new Window({ settings: { disableJavaScriptEvaluation:true, disableCSSFileLoading:true } });
  t.after(() => win.happyDOM.close());
  const document = win.document, $ = id => document.getElementById(id);
  document.body.innerHTML = readFileSync(new URL('../src/web/Index.html', import.meta.url),'utf8').split('<body').pop().replace(/^[^>]*>/, '').split('</body>')[0];
  let user = {token:'A', identity:{sub:'A', name:'原名', displayName:'橘子'}}, pending;
  const names = [], calls = [];
  const ui = setupDisplayName({ document, context:()=>user, api:(...args) => {
    calls.push(args); return new Promise(resolve => {pending = resolve;});
  }, apply:v=>names.push(v), handle:assert.fail });
  showAccountIdentity($('accountName'), $('accountEmail'), user.identity);
  assert.equal($('accountName').textContent, '橘子');
  $('homeDisplayName').click();
  assert.equal($('displayNameInput').value, '橘子');
  $('displayNameCancel').click();
  assert.equal(calls.length, 0);
  $('drawerDisplayName').click();
  $('displayNameReset').click();
  assert.deepEqual(calls[0], ['setDisplayName','A',null]);
  pending({displayName:''});
  await Promise.resolve();
  assert.deepEqual(names,['']);
  $('homeDisplayName').click();
  $('displayNameInput').value='新名';
  $('displayNameSave').click();
  assert.deepEqual(calls[1], ['setDisplayName','A','新名']);
  user={token:'B',identity:{sub:'B',name:'乙'}};
  ui.close();
  pending({displayName:'新名'});
  await Promise.resolve();
  assert.deepEqual(names,['']);
  assert.equal($('displayNameInput').value,'');
});

import { fixture, post, operation, student, teacher, other } from './helpers.mjs';

test('SQLite 跨身分同步新舊貼文和回覆，不改會員、名冊、權限或原始作品', t => {
  const {call,store} = fixture(t);
  const {id:postId,status} = post(call,student);
  if (status === 'pending') call('moderatePost',[postId,'published',1],teacher);
  const parentId = operation();
  call('addComment',[{postId,operationId:parentId,body:'甲'}],student);
  call('addComment',[{postId,parentId,operationId:operation(),body:'乙'}],student);
  const before = store.board('').data;
  const read = actor => call('getBoard',[],actor);
  const item = b => b.posts.find(p=>p.id===postId);
  const original = read(student);
  assert.throws(()=>call('setDisplayName',[{sub:other.sub,name:'x'}],student));
  call('setDisplayName',['  小  風  ',other.sub],student);
  assert.deepEqual(store.board('').data,before);
  const view=call('getBoard',[original.version],other);
  assert.equal(item(view).authorName,'小 風');
  assert.deepEqual(item(view).responses.comments.map(c=>c.authorName),['小 風','小 風']);
  assert.equal(item(view).isMine,false);
  assert.equal(item(view).canDelete,false);
  assert.equal(item(read(student)).isMine,true);
  assert.equal(item(read(teacher)).authorName,'小 風');
  assert.equal(item(call('getStudentBoard',[],teacher)).authorName,'小 風');
  assert.equal(read(student).role,'student');
  assert.equal(call('listMyBoards',[],other).identity.displayName,undefined);
  assert.equal(call('listMyBoards',[],{...student}).identity.displayName,'小 風');
  assert.equal(call('listMyBoards',[],student).identity.name,student.name);
  const key=pollVersion(view.version,view.nextPostChangeAt,view.displayRevision);
  assert.equal(call('getBoard',[key],other).notModified,true);
  call('setDisplayName',[null],student);
  assert.equal(item(call('getBoard',[key],other)).authorName,student.name);
  assert.deepEqual(store.board('').data,before);
});
