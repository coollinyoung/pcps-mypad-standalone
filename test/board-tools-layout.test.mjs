import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { Window } from 'happy-dom';
import {setupSections} from '../src/web/section-client.js';
import {setupPeerReview} from '../src/web/peer-review-client.js';

test('看板工具：互評身分與隱藏欄數同步時保留圖示及按鈕名稱', async t => {
  const win = new Window({settings:{disableJavaScriptEvaluation:true,disableCSSFileLoading:true}});
  const previous = globalThis.document;
  globalThis.document = win.document;
  t.after(async () => {
    if (previous) globalThis.document = previous;
    else delete globalThis.document;
    await win.happyDOM.close();
  });
  document.body.innerHTML = readFileSync(new URL('../src/web/Index.html', import.meta.url),'utf8').split('<body').pop().replace(/^[^>]*>/, '').split('</body>')[0];
  const buttons = [...document.querySelectorAll('#drawerBoardActions .drawer-action-grid button')];
  assert.equal(buttons.length, 9);
  const icons = buttons.map(b => b.querySelector('svg[aria-hidden="true"]'));
  assert.ok(icons.every(icon => icon?.querySelector('path')));
  const board = {role:'teacher', sections:[{hidden:true},{hidden:false}]};
  const context = () => ({board, identity:{sub:'demo'}});
  const sections = setupSections({context});
  const peer = setupPeerReview({context});
  const review = document.getElementById('peerReviewButton');
  const hidden = document.getElementById('sectionVisibilityButton');
  for (const teacher of [true, false, true]) {
    board.role = teacher ? 'teacher' : 'student';
    peer.sync();
    sections.sync();
    assert.equal(review.textContent.trim(), teacher ? '指定同儕互評' : '我的互評與回饋');
    assert.equal(hidden.hidden, !teacher);
    assert.equal(hidden.textContent.trim(), teacher ? '欄位顯示設定（隱藏 1 欄）' : '欄位顯示設定');
    buttons.forEach((b,i) => assert.equal(b.querySelector('svg'), icons[i]));
  }
});
