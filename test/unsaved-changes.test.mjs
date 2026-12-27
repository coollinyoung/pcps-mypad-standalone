import test from 'node:test';
import assert from 'node:assert/strict';
import { installLeaveGuard, postSnapshot } from '../src/web/unsaved-changes.js';

function session() {
  const browser = new EventTarget();
  const prompts = [], tasks = [];
  browser.accept = false;
  browser.confirm = text => { prompts.push(text); return browser.accept; };
  browser.setTimeout = fn => tasks.push(fn);
  const guard = installLeaveGuard(browser, () => browser.reason);
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    Object.defineProperty(event, 'returnValue', { value: false, writable: true });
    browser.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { browser, guard, unload, prompts, tasks };
}

test('空白不攔截，等待或儲存失敗仍保護，確認完成才解除', () => {
  const { browser, unload, prompts } = session();
  assert.equal(unload(), false);
  browser.reason = '貼文尚未送出';
  assert.equal(unload(), true);
  assert.equal(unload(), true);
  browser.reason = '';
  assert.equal(unload(), false);
  assert.equal(prompts.length, 0);
});

test('取消不導覽也不解除保護，確認後同一次導覽只提醒一次', () => {
  const { browser, guard, prompts, tasks, unload } = session();
  let moved = 0;
  browser.reason = '照片尚未上傳';
  guard.navigate('返回我的看板', () => moved++);
  assert.equal(moved, 0);
  assert.equal(unload(), true);
  assert.match(prompts[0], /照片尚未上傳/);
  browser.accept = true;
  guard.navigate('返回我的看板', () => { moved++; assert.equal(unload(), false); });
  assert.equal(moved, 1);
  assert.equal(prompts.length, 2);
  tasks.shift()();
  assert.equal(unload(), true);
});

test('只關閉乾淨的貼文框時不因其他草稿誤報，登出時仍提醒', () => {
  const { browser, guard, prompts } = session();
  browser.reason = '回覆尚未送出';
  assert.equal(guard.confirmLeave('關閉貼文框', ''), true);
  assert.equal(prompts.length, 0);
  assert.equal(guard.confirmLeave('登出'), false);
  assert.equal(prompts.length, 1);
});

test('時間、操作碼及連結暫編號不影響判斷，內容還原可消除提醒', () => {
  const draft = { title:'測試', body:'', attachments:[{kind:'link',url:'https://example.org',id:'a'}],
    poll:{options:[{label:'一'}]}, photoLayout:'list', whiteboardDraft:[], operationId:'a', at:1 };
  const baseline = postSnapshot(draft);
  draft.at++; draft.operationId = 'b'; draft.attachments[0].id = 'b';
  assert.equal(postSnapshot(draft),baseline);
  for (const [key,value] of Object.entries({body:'新增',attachments:[],photoLayout:'album',whiteboardDraft:[{body:'便利貼'}]}))
    assert.notEqual(postSnapshot({...draft,[key]:value}),baseline);
  draft.poll.options[0].label = '二';
  assert.notEqual(postSnapshot(draft),baseline);
  draft.poll.options[0].label = '一';
  assert.equal(postSnapshot(draft),baseline);
});

test('非同步導覽僅豁免一次，未離開時重新輸入、逾時或失敗都會恢復保護', () => {
  const { browser, guard, tasks, unload } = session();
  browser.reason = '留言未儲存';
  browser.accept = true;
  guard.navigate('切換看板', () => {});
  assert.equal(unload(), false);
  assert.equal(unload(), true);
  guard.navigate('切換看板', () => {});
  tasks.shift()();
  browser.dispatchEvent(new Event('input'));
  assert.equal(unload(), true);
  guard.navigate('切換看板', () => {});
  tasks.splice(0).forEach(task => task());
  assert.equal(unload(), true);
  assert.throws(() => guard.navigate('返回我的看板', () => { throw new Error('blocked'); }));
  assert.equal(unload(), true);
});
