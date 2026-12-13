import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import * as C from '../src/web/bundle.js';
import { aiBatch, aiPosts, buildAiPrompt, parseAiText } from '../src/web/ai-format.js';

const teacher = { sub: 'owner', name: '老師', email: 'owner@example.test' };
const student = { sub: 'learner', name: '學生', email: 'student@example.test' };
const item = {
  title: '踏查',
  body: '觀察變化',
  sectionId: 'notice',
  color: 'mint',
  publishAt: '2032-05-01T09:00',
  hideAt: '2032-05-02T17:00',
  mapPin: { lat: 25.04, lng: 121.5, color: 'teal', label: '臺北' },
};
const random = () => randomBytes(32).toString('hex');
const hash = (v) => createHash('sha256').update(v).digest('hex');
function start(mode = 'draft') {
  const b = C.createBoard(teacher, new Date().toISOString()),
    store = new Map();
  const env = {
    id: '',
    hash,
    random,
    endpoint: 'demo',
    get: (k) => store.get(k),
    set: (k, v) => store.set(k, v),
  };
  const rpc = (args, who = teacher) => C.teacherAi(b, who, args, env);
  const { key } = rpc({ action: 'issue', mode });
  const send = (action, args, requestId = random()) => {
    const { grant } = C.verifyAiKey(key, env.get, hash);
    return C.externalAi(b, grant, { action, args, requestId }, hash);
  };
  return { b, store, rpc, key, send };
}
test('AI · JSON、圖釘、台北時間與欄位驗證', () => {
  const { b } = start();
  const [p] = aiPosts(
    parseAiText('\x60\x60\x60json\n' + JSON.stringify({ posts: [item] }) + '\n\x60\x60\x60'),
    b.sections,
  );
  assert.equal(p.publishAt, '2032-05-01T01:00:00.000Z');
  assert.equal(p.mapPin.label, '臺北');
  for (const invalid of [
    { authorSub: 'who' },
    { mapPin: { lat: 91, lng: 0 } },
    { hideAt: '2030-01-01T09:00' },
    { publishAt: '2030-02-30T09:30' },
    { sectionId: 'unknown' },
    { links: ['javascript:1'] },
  ])
    assert.throws(() => aiPosts([{ ...item, ...invalid }], b.sections));
  assert.throws(() => aiPosts(Array(21).fill(item), b.sections));
});
test('AI · 只有教師可使用，撤銷、過期、別板及所有權變更會中止授權', () => {
  const { b, rpc, send, key, store } = start();
  assert.throws(() => rpc({ action: 'status' }, student), { code: 'FORBIDDEN' });
  assert.throws(() => C.verifyAiKey(key.replace('main', 'f'.repeat(64)), (k) => store.get(k), hash));
  assert.ok(!JSON.stringify(b).includes(key));
  assert.ok(!JSON.stringify([...store.values()]).includes(key));
  const grant = [...store.values()][0];
  grant.expires = 1;
  assert.throws(() => send('list_sections'));
  grant.expires = Date.now() + 5000;
  b.ownerSub = 'new';
  assert.throws(() => send('list_sections'));
  b.ownerSub = teacher.sub;
  assert.throws(() => send('getBoard'));
  rpc({ action: 'revoke' });
  assert.throws(() => send('list_sections'));
});
test('AI · 外部草稿不可見，審核可修改，重送不重複，撤回至回收區', () => {
  const { b, rpc, send } = start();
  const requestId = random();
  assert.throws(() => send('create_section', { name: '不准' }));
  const draft = send('create_posts', { posts: [item, item] }, requestId);
  assert.equal(send('create_posts', { posts: [item, item] }, requestId).draftId, draft.draftId);
  assert.throws(() => send('create_post', item, requestId));
  assert.equal(b.posts.length, 0);
  assert.equal(rpc({ action: 'status' }).drafts.length, 1);
  assert.ok(!JSON.stringify(C.publicStudentBoard(b, teacher)).includes('踏查'));
  const job = {
    action: 'publish',
    requestId: random(),
    draftId: draft.draftId,
    posts: [{ ...item, title: '核對過' }, item],
  };
  const receipt = rpc(job);
  assert.equal(receipt.batchId, rpc(job).batchId);
  assert.equal(b.posts.length, 2);
  assert.equal(b.posts[0].title, '核對過');
  assert.equal(b.aiInbox.length, 0);
  assert.equal(C.publicStudentBoard(b, teacher).posts.length, 0);
  rpc({ action: 'undo', batchId: receipt.batchId, requestId: random() });
  assert.ok(b.posts.every((p) => p.deletedAt));
  assert.equal(C.publicBoard(b, teacher).trash.length, 2);
});
test('AI · 直接發布限定本次金鑰與貼文版號，保留排程及圖釘，防止覆蓋人工編輯', () => {
  const { b, rpc, send } = start('direct');
  const sectionId = send('create_section', { name: '走讀' }).section.id;
  assert.ok(send('list_sections').sections.some((s) => s.id === sectionId));
  const {
    posts: [{ id: postId }],
    batchId,
  } = send('create_post', { ...item, sectionId });
  send('update_post', { postId, baseRevision: 1, title: '調整' });
  assert.throws(() => send('update_post', { postId, baseRevision: 1, title: '舊版' }));
  send('schedule_post', { postId, baseRevision: 2, publishAt: null, hideAt: null });
  send('set_map_pin', { postId, baseRevision: 3, mapPin: { lat: 22, lng: 121 } });
  assert.equal(b.posts[0].title, '調整');
  assert.equal(b.posts[0].displayWindow, null);
  assert.equal(b.posts[0].mapPin.lat, 22);
  assert.throws(() => rpc({ action: 'undo', batchId, requestId: random() }));
  b.posts[0].revision++;
  assert.throws(() => send('update_post', { postId, baseRevision: 5, title: '覆蓋' }));
});
test('AI · 任一篇無效不寫入，有互動不整批撤回', () => {
  const { b, send, rpc } = start('direct');
  b.sections[1].hidden = true;
  assert.ok(!send('list_sections').sections.some((s) => s.id === 'share'));
  assert.throws(() => send('create_posts', { posts: [item, { ...item, sectionId: 'share' }] }));
  assert.throws(() => send('create_posts', { posts: [item, { ...item, links: ['http://.'] }] }));
  assert.equal(b.posts.length, 0);
  const { batchId } = send('create_posts', { posts: [item, item] });
  b.posts[1].comments = [{ body: '互動' }];
  assert.throws(() => rpc({ action: 'undo', batchId, requestId: random() }));
  assert.ok(!b.posts.some((p) => p.deletedAt));
});
test('AI · 模型請求不傳看板內容，正確解讀兩種回覆且錯誤不洩漏金鑰', () => {
  const key = random(),
    output = JSON.stringify({ posts: [item] });
  for (const provider of ['gemini', 'openai']) {
    const request = C.aiProviderRequest({ provider, key, topic: '走讀', count: 1, posts: ['學生姓名'] });
    assert.ok(!request.url.includes(key));
    assert.ok(!JSON.stringify(request.payload).includes('學生姓名'));
    const response =
      provider === 'gemini'
        ? { candidates: [{ content: { parts: [{ text: output }] } }] }
        : { output: [{ type: 'message', content: [{ type: 'output_text', text: output }] }] };
    assert.deepEqual(C.aiProviderResult(provider, 200, JSON.stringify(response)), [item]);
    assert.throws(
      () => C.aiProviderResult(provider, 403, key),
      (e) => !e.message.includes(key),
    );
  }
});

test('AI · 規劃欄位與貼文，預覽不寫入、同名欄重用、重試不重複、撤回不刪舊欄', () => {
  const { b, rpc } = start();
  const before = structuredClone(b);
  const input = parseAiText(JSON.stringify({
    sections: [b.sections[0].name, ' 探索 ', { name: '討論' }, '空欄'],
    posts: [
      { title: '預告', body: '說明', section: b.sections[0].name },
      { title: '走讀', body: '觀察', section: '探索' },
      { title: '分享', body: '討論', section: '討論' },
      { title: '問題', body: '提問', section: '探索' },
    ],
  }));
  const plan = aiBatch(input, b.sections);
  assert.deepEqual(b, before);
  assert.deepEqual(plan.sections, ['探索', '討論', '空欄']);
  assert.equal(plan.posts[0].sectionId, b.sections[0].id);
  assert.equal(plan.posts[1].section, '探索');
  const request = { action: 'publish', requestId: random(), ...plan };
  assert.throws(() => rpc(request, student), { code: 'FORBIDDEN' });
  const result = rpc(request);
  assert.deepEqual(rpc(request), result);
  assert.equal(b.sections.length, before.sections.length + 3);
  assert.deepEqual(b.sections.slice(-3), result.sections);
  assert.deepEqual(b.posts.map((p) => p.sectionId),
    [before.sections[0].id, result.sections[0].id, result.sections[1].id, result.sections[0].id]);
  assert.equal(rpc({ action: 'status' }).history[0].sectionCount, 3);
  rpc({ action: 'undo', requestId: random(), batchId: result.batchId });
  assert.deepEqual(b.sections, before.sections);
  assert.equal(b.deletedSections.length, 3);
  assert.ok(b.posts.every((p) => p.deletedAt && b.sections.some((s) => s.id === p.sectionId)));
});

test('AI · 只建欄位、欄位全部隱藏、舊版 JSON 及草稿審核', () => {
  const { b, rpc, send } = start();
  b.sections.forEach((s) => { s.hidden = true; });
  const previous = structuredClone(b.sections);
  const requestId = random();
  const draft = send('create_posts', { sections: ['學習單'], posts: [] }, requestId);
  assert.equal(draft.status, 'awaiting_review');
  assert.equal(draft.sectionCount, 1);
  assert.deepEqual(b.sections, previous);
  assert.equal(rpc({ action: 'status' }).drafts[0].sections[0], '學習單');
  assert.equal(rpc({ action: 'status' }).history[0].count, 0);
  assert.throws(() => send('create_section', { name: '直接寫入' }));
  rpc({ action: 'publish', sections: ['小組學習單'], draftId: draft.draftId, requestId: random() });
  assert.equal(b.aiInbox.length, 0);
  assert.equal(b.sections.at(-1).name, '小組學習單');
  assert.deepEqual(b.sections.slice(0, -1), previous);
  const json = parseAiText('{"title":"標題","body":"任務"}');
  assert.equal(aiBatch(json, b.sections, b.sections.at(-1).id).posts[0].sectionId, b.sections.at(-1).id);
});

test('AI · 整批檢查欄名、數量、隱藏欄位、無效貼文及多餘指令，失敗時不殘留新欄', () => {
  const { b, send } = start('direct');
  b.sections[1].hidden = true;
  const before = structuredClone(b);
  for (const args of [
    { sections: ['欄', ' 欄 '] }, { sections: [''] }, { sections: ['x'.repeat(81)] },
    { sections: ['換\n行'] }, { sections: [b.sections[1].name], posts: [item] },
    { sections: [{ name: '一', hidden: true }] }, { sections: ['新欄'], delete: true },
    { sections: ['新欄'], posts: [{ ...item, sectionId: 1 }] },
    { sections: ['新欄'], posts: [{ ...item, sectionId: 'share' }] },
    { sections: ['新欄'], posts: [{ title: '錯誤', body: '內容', section: '無' }] },
    { sections: ['新欄'], posts: [item, { ...item, links: ['http://.'] }] },
    { sections: Array.from({ length: 50 }, (_, i) => '分組' + i) },
    { sections: ['新欄'], posts: Array(21).fill(item) }, { sections: [], posts: [] },
  ]) {
    assert.throws(() => send('create_posts', args));
    assert.deepEqual(b, before);
  }
});

test('AI · 直接發布後新增的欄位被沿用，整批撤回不移動他人貼文', () => {
  const { b, send, rpc } = start('direct');
  const args = { sections: ['新欄'], posts: [{ title: '問題', body: '回答', section: '新欄' }] };
  const requestId = random();
  const result = send('create_posts', args, requestId);
  assert.equal(send('create_posts', args, requestId).batchId, result.batchId);
  assert.equal(b.posts[0].sectionId, result.sections[0].id);
  assert.equal(b.posts[0].aiOrigin.revision, 1);
  send('create_post', { ...item, sectionId: result.sections[0].id });
  const before = structuredClone(b);
  assert.throws(() => rpc({ action: 'undo', batchId: result.batchId, requestId: random() }));
  assert.deepEqual(b, before);
});

test('AI · Gemini、OpenAI 及複製提示詞支援欄位規劃和只建欄位，不傳既有課程', () => {
  const plan = { sections: ['探索', '討論'], posts: [{ title: '問題', body: '說明', section: '探索' }] };
  for (const provider of ['gemini', 'openai']) {
    const request = C.aiProviderRequest({
      provider, key: random(), topic: '生態', sectionCount: 2, count: 1, sections: ['班級機密'],
    });
    const prompt = request.payload.input ?? request.payload.contents[0].parts[0].text;
    assert.equal(prompt, buildAiPrompt('生態', 1, 2));
    assert.ok(!prompt.includes('班級機密'));
    assert.match(prompt, /2 個欄位/);
    const text = JSON.stringify(plan);
    const result = provider === 'gemini'
      ? { candidates: [{ content: { parts: [{ text }] } }] }
      : { output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
    assert.deepEqual(C.aiProviderResult(provider, 200, JSON.stringify(result)), plan);
  }
  assert.match(buildAiPrompt('分組', 0, 3), /只建立欄位/);
  assert.throws(() => buildAiPrompt('分組', 0, 0));
  assert.throws(() => buildAiPrompt('分組', 1, 51));
});
