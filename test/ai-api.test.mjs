import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { handle, httpBridge, send } from '../tools/mypad-mcp.mjs';

test('MCP · create_posts 可同時送審新欄名和對應貼文', async () => {
  const list = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const schema = list.result.tools.find((t) => t.name === 'create_posts').inputSchema;
  assert.equal(schema.properties.sections.items.type, 'string');
  assert.equal(schema.properties.posts.items.properties.section.type, 'string');
  const args = { sections: ['課程'], posts: [{ title: '觀察', body: '問題', section: '課程' }] };
  const requestId = 'plan-example-001';
  const r = await handle({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'create_posts', arguments: { requestId, ...args } },
  }, async (v) => v);
  assert.deepEqual(r.result, { action: 'create_posts', args, requestId });
});

test('MCP · 工具白名單與 HTTP 獨立授權', async (t) => {
  const secret = 'X'.repeat(44);
  const bridge = httpBridge(secret, async (req) => ({ content: [{ type: 'text', text: req.action }] }));
  bridge.listen(0, '127.0.0.1');
  await once(bridge, 'listening');
  t.after(() => bridge.close());
  const url = 'http://127.0.0.1:' + bridge.address().port + '/mcp';
  const post = (method, params, headers) =>
    fetch(url, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 42, method, params }),
    });
  assert.equal((await post('initialize', {}, { authorization: '' })).status, 401);
  assert.equal((await post('initialize', {}, { origin: 'https://example.org' })).status, 403);
  assert.equal((await (await post('initialize')).json()).result.serverInfo.name, 'mypad');
  assert.equal((await (await post('tools/list')).json()).result.tools.length, 8);
  assert.equal((await (await post('tools/call', { name: 'deleteBoard' })).json()).error.code, -32602);
  assert.equal(
    (await (await post('tools/call', { name: 'list_sections' })).json()).result.content[0].text,
    'list_sections',
  );
  assert.equal(
    (await (await post('tools/call', { name: 'create_post', arguments: { key: 'bad' } })).json()).error
      .code,
    -32602,
  );
});
test('MCP · 雲端重新導向只用 GET 取回結果', async () => {
  const endpoint = 'https://script.google.com/macros/s/demo/exec';
  const mock = async (url, opt) => {
    if (opt.method === 'POST')
      return new Response(null, {
        status: 302,
        headers: { location: 'https://script.googleusercontent.com/macros/echo' },
      });
    assert.equal(opt.body, undefined);
    assert.equal(opt.method, 'GET');
    return Response.json({ ok: true, value: 'success' });
  };
  const r = await send(endpoint, 'local-test', { action: 'list_sections' }, mock);
  assert.match(r.content[0].text, /success/);
  await assert.rejects(() => send('https://example.org/', 'local-test', {}, mock));
  await assert.rejects(() =>
    send(
      endpoint,
      'local-test',
      {},
      async () => new Response(null, { status: 302, headers: { location: 'https://example.org/' } }),
    ),
  );
});
import { startServer } from '../src/server/server.mjs';
import { temporary, teacher, student, vault } from './helpers.mjs';
import { randomId, hash } from '../src/server/database.mjs';
import { spawn } from 'node:child_process';
test('AI · 真實 HTTP、SQLite、stdio MCP，教師審核，學生與已撤銷金鑰遭拒', async (t) => {
  const service = await startServer({
    directory: temporary(),
    port: 0,
    host: '127.0.0.1',
    vault,
    dist: 'dist',
  });
  t.after(() => service.close());
  service.boards.initialize(teacher);
  const rpc = (input, identity = teacher) =>
    service.boards.call('', 'aiAssistant', [input], identity, service.localUrl);
  assert.throws(() => rpc({ action: 'issue', mode: 'direct' }, student));
  const { key } = rpc({ action: 'issue', mode: 'draft' }),
    { endpoint } = rpc({ action: 'status' });
  const args = { title: '測試', body: '教學', sectionId: 'notice', requestId: randomId() };
  const proc = spawn(process.execPath, ['tools/mypad-mcp.mjs'], {
    env: { ...process.env, MYPAD_API_KEY: key, MYPAD_API_URL: endpoint },
  });
  let text = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (s) => {
    text += s;
  });
  const done = once(proc, 'close');
  proc.stdin.end(
    JSON.stringify({
      jsonrpc: '2.0',
      method: 'tools/call',
      id: 1,
      params: { name: 'create_post', arguments: args },
    }) + '\n',
  );
  assert.equal((await done)[0], 0);
  assert.ok(!text.includes(key));
  assert.equal(JSON.parse(JSON.parse(text).result.content[0].text).status, 'awaiting_review');
  const d = rpc({ action: 'status' }).drafts[0];
  assert.equal(service.store.board('').data.posts.length, 0);
  rpc({ action: 'publish', requestId: randomId(), posts: d.posts, draftId: d.id });
  assert.equal(service.store.board('').data.posts.length, 1);
  const plan = {
    action: 'create_posts', requestId: randomId(),
    args: { sections: ['走讀任務'], posts: [{ title: '觀察', body: '看見了什麼？', section: '走讀任務' }] },
  };
  const response = await send(endpoint, key, plan);
  assert.equal(JSON.parse(response.content[0].text).status, 'awaiting_review');
  const draft = rpc({ action: 'status' }).drafts[0];
  assert.ok(!service.store.board('').data.sections.some(s => s.name === '走讀任務'));
  rpc({ action: 'publish', requestId: randomId(), sections: draft.sections, posts: draft.posts, draftId: draft.id });
  const saved = service.store.board('').data;
  assert.equal(saved.sections.at(-1).name, '走讀任務');
  assert.equal(saved.posts.at(-1).sectionId, saved.sections.at(-1).id);
  rpc({ action: 'revoke' });
  assert.equal((await send(endpoint, key, { action: 'list_boards' })).isError, true);
  const localFetch = globalThis.fetch,
    token = randomId();
  service.store.put('session', hash(token), { identity: teacher }, 600000);
  t.after(() => {
    globalThis.fetch = localFetch;
  });
  globalThis.fetch = (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.Authorization, 'Bearer mock-key-012345');
    return Response.json({
      output: [
        {
          type: 'message',
          content: [{ type: 'output_text', text: '{"posts":[{"title":"課堂","body":"生成範例"}]}' }],
        },
      ],
    });
  };
  const result = await localFetch(service.localUrl + 'api/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-MyPad-Request': '1' },
    body: JSON.stringify({
      name: 'aiAssistant',
      args: [
        token,
        { action: 'generate', provider: 'openai', key: 'mock-key-012345', topic: '課堂', count: 1 },
      ],
    }),
  });
  const reply = await result.json();
  assert.ok(reply.ok, JSON.stringify(reply.error));
  assert.equal(reply.value[0].body, '生成範例');
});
