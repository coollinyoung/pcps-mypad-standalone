import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createModelSession, modelKeyLinks } from '../src/web/model-key.js';

test('ACT-08 共用金鑰圖解與官方申請連結對應同一服務，直接開啟正確章節', () => {
  const html = readFileSync(new URL('../docs/MyPad-AI-API.html', import.meta.url), 'utf8');
  for (const [provider, page, account, title] of [
    ['gemini', 'p2', 'https://aistudio.google.com/apikey', '取得 Gemini API 金鑰'],
    ['openai', 'p4', 'https://platform.openai.com/api-keys', '取得 OpenAI API 金鑰'],
  ]) {
    const links = modelKeyLinks(provider);
    assert.equal(links.account, account);
    assert.equal(links.guide, 'https://coollinyoung.github.io/mypad/MyPad-AI-API.html#' + page);
    const section = html.split('id="' + page + '"')[1]?.split('</section>')[0];
    assert.ok(section?.includes(title), '缺少對應的教師圖解章節 ' + page);
  }
});

const teacher = {token:'test-session', identity:{sub:'teacher-a'}, boardId:'test-board', board:{role:'teacher'}};
const assessment = {token:teacher.token, subject:'teacher-a', boardId:teacher.boardId, board:{role:'teacher'}};
for (const service of ['gemini','openai']) {
  test('ACT-08 ' + service + ' 共用金鑰，雙向與重複使用，禁止跨服務或分頁', () => {
    const session = createModelSession();
    for (const [a,b] of [[teacher,assessment],[assessment,teacher]]) {
      assert.equal(session.apply(a,service,'  simulated-key  '),true);
      assert.equal(session.read(b,service),'simulated-key');
      assert.equal(session.read(a,service),'simulated-key');
      assert.equal(session.read(a,service === 'openai' ? 'gemini' : 'openai'),'');
      assert.equal(session.read(a,'ollama'),'');
      assert.equal(createModelSession().read(a,service),'');
      assert.equal(JSON.stringify(session).includes('simulated-key'),false);
      session.clear();
      assert.equal(session.read(a,service),'');
    }
  });
}
test('ACT-08 切換教師、登入、看板或權限即失效，回到原帳號不復用', () => {
  for (const patch of [{subject:'teacher-b'},{token:'another'},{boardId:'another'},{inactive:true},
    {board:{role:'student'}},{board:{role:'teacher',studentView:true}},{board:{role:'teacher',deleted:true}}]) {
    const session=createModelSession();
    session.apply(teacher,'gemini','simulated-key');
    assert.equal(session.read({...assessment,...patch},'gemini'),'');
    assert.equal(session.read(teacher,'gemini'),'');
  }
});
test('ACT-08 不收取學生、已登出、空白或本機模型的金鑰', () => {
  const session=createModelSession();
  assert.equal(session.apply({...teacher,board:{role:'student'}},'openai','simulated-key'),false);
  assert.equal(session.apply({...teacher,token:''},'openai','simulated-key'),false);
  for (const service of ['', 'ollama', 'other']) assert.equal(session.apply(teacher,service,'simulated-key'),false);
  assert.equal(session.apply(teacher,'gemini','  '),false);
  for (const [service, key] of [['gemini','sk-test-only'],['openai','AIza-test-only'], ['openai','mp1.test-only']])
    assert.equal(session.apply(teacher,service,key),false);
  assert.equal(session.provider(teacher),'');
});

