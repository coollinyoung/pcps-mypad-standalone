import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Window } from 'happy-dom';
import * as C from '../src/web/core.js';
import { layoutCard } from '../src/web/board-layout.js';
import { setupDeletion } from '../src/web/delete-client.js';
import { setupResponses } from '../src/web/responses-client.js';

const id = () => randomBytes(32).toString('hex');
const teacher = { sub: 'owner', name: '老師', email: 'owner@example.test' };
const co = { sub: 'co', name: '協同教師', email: 'co@example.test' };
const student = { sub: 'student', name: '小安', email: 'student@example.test' };
const peer = { sub: 'peer', name: '小安', email: 'peer@example.test' };
const now = new Date().toISOString();
const request = (post, comment) => ({
  operationId: id(), postId: post.id, baseRevision: (comment || post).revision,
  ...(comment ? { commentId: comment.id } : {}),
});

function classroom() {
  const b = C.createBoard(teacher, now);
  C.joinBoard(b, student, now);
  C.joinBoard(b, peer, now);
  b.coTeachers = [{ email: co.email, sub: co.sub }];
  const publish = (user) => C.submitPost(b, user, {
    operationId: id(), title: '觀察紀錄', body: '原文', sectionId: 'share',
  }, now).post;
  const lesson = publish(teacher), post = publish(student);
  C.moderate(b, teacher, post.id, 'published', post.revision);
  const comment = id(), reply = id();
  C.addComment(b, peer, { operationId: comment, postId: post.id, body: '提問' }, now);
  C.addComment(b, student, { operationId: reply, parentId: comment, postId: post.id, body: '回答' }, now);
  return { b, post, lesson, publish };
}

for (const who of [teacher, co]) {
  test(who.name + '可移除學生貼文與留言，保留討論、作者與版號檢查', () => {
    const { b, post, lesson, publish } = classroom();
    const [comment, reply] = post.comments;
    const view = (user) => C.publicBoard(b, user).posts.find((p) => p.id === post.id);
    assert.equal(view(who).canDelete, true);
    assert.equal(view(peer).canDelete, false);
    assert.equal(C.publicStudentBoard(b, who).posts.find(p => p.id === post.id).canDelete, false);
    assert.equal(view(who).responses.comments.every(c => c.canManage && !c.isMine), true);
    const spoof = { ...request(post), canDelete: true, role: 'teacher', authorSub: peer.sub };
    assert.throws(() => C.deletePost(b, peer, spoof, now), { code: 'FORBIDDEN' });
    assert.throws(() => C.deletePost(b, { ...teacher, sub: 'outsider' }, spoof, now), { code: 'JOIN_REQUIRED' });
    assert.throws(() => C.updatePost(b, who, request(post), now), { code: 'FORBIDDEN' });
    assert.throws(() => C.updateComment(b, who, request(post, comment), now), { code: 'FORBIDDEN' });
    assert.throws(() => C.deleteComment(b, student, request(post, comment), now), { code: 'FORBIDDEN' });
    assert.throws(() => C.deletePost(b, co, request(lesson), now), { code: 'FORBIDDEN' });
    const pending = publish(student);
    C.setLocked(b, teacher, true);
    C.deletePost(b, who, request(pending), now);
    assert.ok(pending.deletedAt);
    const deletion = request(post, comment);
    C.deleteComment(b, who, deletion, now);
    assert.equal(C.deleteComment(b, who, deletion, now).changed, false);
    assert.equal(view(student).responses.comments[0].deleted, true);
    assert.equal(view(student).responses.comments[1].body, '回答');
    C.deleteComment(b, who, request(post, reply), now);
    assert.equal(view(who).responses.comments.length, 0);
    assert.equal(view(who).responses.deletedComments.length, 2);
    const input = request(post);
    assert.throws(() => C.deletePost(b, who, { ...input, baseRevision: 1 }, now), { code: 'POST_CONFLICT' });
    C.deletePost(b, who, input, now);
    assert.equal(C.deletePost(b, who, input, now).changed, false);
    assert.equal(view(who), undefined);
    assert.equal(view(student), undefined);
    assert.equal(C.publicBoard(b, who).trash.length, 0);
    assert.ok(C.publicBoard(b, student).trash.some(p => p.id === post.id));
    assert.equal(post.authorSub, student.sub);
    assert.throws(() => C.restorePost(b, who, request(post), now), { code: 'FORBIDDEN' });
    C.setLocked(b, teacher, false);
    C.restorePost(b, student, request(post), now);
    assert.equal(view(who).body, '原文');
    assert.equal(post.comments.length, 2);
  });
}

test('教師資格撤回後，舊畫面的按鈕不能繼續刪除', () => {
  const { b, post } = classroom();
  const input = request(post);
  b.coTeachers = [];
  C.joinBoard(b, co, now);
  assert.throws(() => C.deletePost(b, co, input, now), { code: 'FORBIDDEN' });
  assert.throws(() => C.deleteComment(b, co, request(post, post.comments[0]), now), { code: 'FORBIDDEN' });
});

test('五種版面直接顯示教師刪除鍵，留言和回覆各自確認，取消不送出', async (t) => {
  const w = new Window();
  const before = globalThis.document;
  globalThis.document = w.document;
  t.after(() => { globalThis.document = before; w.close(); });
  const { b, post } = classroom();
  const state = { token: 'test', identity: co, board: C.publicBoard(b, co) };
  const p = state.board.posts.find(p => p.id === post.id);
  const $ = key => document.getElementById(key);
  document.body.innerHTML = '<dialog id="deleteDialog"><h2 id="deleteTitle"></h2><p id="deleteDescription"></p>' +
    '<p id="deleteError"></p><button id="cancelDelete"></button><button id="confirmDelete"></button></dialog>';
  const calls = [], context = () => state;
  const deletion = setupDeletion({ $, id, context, removePost(input) {
    calls.push(['deletePost', input]);
    $('deleteDialog').close();
  } });
  const responses = setupResponses({
    id, context, askDelete: deletion.askDelete, store: { get() {}, set() {} },
    api: async (method, token, input) => { calls.push([method, input]); return { saved: true, board: state.board }; },
    render() {}, apply() {}, tell() {}, handle() {}, refresh() {},
  });
  function draw(layout, current = p) {
    const card = document.createElement('article');
    card.innerHTML = '<h3>觀察紀錄</h3>';
    deletion.decorate(card, current);
    responses.decorate(card, current);
    const node = layoutCard(layout, card, b.sections[1], current);
    document.body.append(node);
    return card;
  }
  for (const layout of ['columns', 'wall', 'table', 'timeline', 'map']) {
    const card = draw(layout);
    const button = card.querySelector('.post-delete');
    assert.equal(card.querySelectorAll('.comment-meta .comment-delete').length, 2);
    if (layout === 'table') assert.equal(button.parentNode, card.children[1]);
    button.click();
    assert.equal($('deleteDialog').open, true);
    assert.match($('deleteDescription').textContent, /原作者的回收區/);
    $('cancelDelete').click();
    assert.equal(calls.length, 0);
    card.remove();
  }
  const card = draw('columns');
  for (const [i, button] of [...card.querySelectorAll('.comment-delete')].entries()) {
    button.click();
    assert.equal($('confirmDelete').textContent, i ? '刪除回覆' : '刪除留言');
    $('cancelDelete').click();
    assert.equal(calls.length, i);
    button.click();
    $('confirmDelete').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(calls[i][0], 'deleteComment');
    assert.equal(calls[i][1].commentId, post.comments[i].id);
    assert.equal(calls[i][1].baseRevision, post.comments[i].revision);
  }
  card.querySelector('.post-delete').click();
  $('confirmDelete').click();
  assert.equal(calls[2][0], 'deletePost');
  assert.equal(calls[2][1].postId, post.id);
  assert.equal(calls[2][1].baseRevision, post.revision);
  state.board = C.publicStudentBoard(b, co);
  const preview = draw('columns', state.board.posts.find(item => item.id === post.id));
  assert.equal(preview.querySelector('.post-delete, .comment-delete'), null);
  state.board = C.publicBoard(b, peer);
  const peerCard = draw('columns', state.board.posts.find(item => item.id === post.id));
  assert.equal(peerCard.querySelector('.post-delete, .comment-replies .comment-delete'), null);
  assert.equal(peerCard.querySelectorAll('.comment-delete').length, 1);
});

import { fixture, post as submit, teacher as owner, student as author, other } from './helpers.mjs';

test('SQLite 重新讀取看板時，老師刪除的學生作品和留言已從公開區移除', (t) => {
  const { call } = fixture(t);
  const { id: postId, status } = submit(call, author);
  if (status === 'pending') call('moderatePost', [postId, 'published', 1], owner);
  const commentId = id();
  call('addComment', [{ postId, operationId: commentId, body: '測試' }], author);
  const read = user => call('getBoard', [], user);
  const p = read(owner).posts.find(p => p.id === postId);
  assert.equal(p.canDelete, true);
  const comment = request(p, p.responses.comments[0]);
  assert.throws(() => call('deleteComment', [comment], other), { code: 'FORBIDDEN' });
  call('deleteComment', [comment], owner);
  assert.equal(read(other).posts[0].responses.comments.length, 0);
  assert.throws(() => call('deletePost', [request(p)], other), { code: 'FORBIDDEN' });
  assert.equal(call('deletePost', [request(p)], owner).deleted, true);
  assert.equal(read(other).posts.length, 0);
  assert.equal(read(author).trash[0].id, postId);
});
