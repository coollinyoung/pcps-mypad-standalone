import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoardMessage } from '../src/web/board-message.js';

function fixture() {
  const classes = new Set(['sr-only']);
  const status = { textContent: '' };
  const dismiss = { hidden: true };
  const tell = createBoardMessage({
    querySelector: (selector) => selector === 'button' ? dismiss : status,
    classList: {
      toggle(name, on) {
        if (on) classes.add(name);
        else classes.delete(name);
      },
    },
  });
  return { classes, status, dismiss, tell };
}

test('變更設定、儲存中與發布貼文只供輔助技術宣讀，畫面不顯示訊息列', () => {
  const { tell, classes, dismiss, status } = fixture();
  for (const message of ['已保存：留言關閉。', '正在儲存欄位變更…', '貼文與附件已保存並發布。']) {
    tell(message);
    assert.equal(status.textContent, message);
    assert.ok(classes.has('sr-only'));
    assert.equal(dismiss.hidden, true);
  }
});

test('操作失敗與需手動處理的訊息可見、可關閉，成功後不殘留錯誤', () => {
  const { tell, classes, dismiss, status } = fixture();
  tell('尚未確認保存，請重試。', true);
  assert.ok(classes.has('error'));
  assert.ok(!classes.has('sr-only'));
  assert.equal(dismiss.hidden, false);
  dismiss.onclick();
  assert.equal(status.textContent, '');
  assert.ok(classes.has('sr-only'));
  assert.equal(dismiss.hidden, true);

  tell('班級代碼：123456', false, { needsAction: true });
  assert.ok(!classes.has('sr-only'));
  assert.ok(!classes.has('error'));
  assert.equal(dismiss.hidden, false);
  tell('儲存未完成。', true);
  tell('已保存。');
  assert.ok(!classes.has('error'));
  assert.ok(classes.has('sr-only'));
  assert.equal(dismiss.hidden, true);
});
