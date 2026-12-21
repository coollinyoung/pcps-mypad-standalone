#!/usr/bin/env node
/**
 * MyPad MCP 轉接器。預設採本機 stdio，HTTP 模式只監聽回環位址並另驗 Bearer。
 * 看板金鑰只從執行環境取得，絕不放進工具描述、模型參數或 URL。
 */
import { vividPaper } from '../src/web/vivid-colors.js';
import readline from 'node:readline';
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const str = { type: 'string' };
const object = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const position = object(
  {
    lat: { type: 'number', minimum: -90, maximum: 90 },
    lng: { type: 'number', minimum: -180, maximum: 180 },
    label: str,
    color: {
      type: 'string',
      enum: ['coral', 'orange', 'gold', 'green', 'teal', 'blue', 'purple', 'pink'],
    },
  },
  ['lat', 'lng'],
);
const time = { type: ['string', 'null'], description: 'YYYY-MM-DDTHH:mm 台北時間，null 解除' };
const edit = {
  sectionId: str,
  title: str,
  body: str,
  color: { type: 'string', enum: ['ink', 'white', 'rose', 'amber', 'mint', 'blue', 'violet', ...Object.keys(vividPaper)] },
  links: { type: 'array', items: str },
};
const fields = { ...edit, mapPin: position, publishAt: time, hideAt: time };
const post = object(fields, ['sectionId', 'title', 'body']);
const target = { postId: str, baseRevision: { type: 'integer', minimum: 1 } };
function tool(name, description, schema, read = false) {
  if (!read)
    schema = object(
      {
        ...schema.properties,
        requestId: {
          type: 'string',
          pattern: '^[A-Za-z0-9_-]{12,80}$',
          description: '每次新操作產生唯一值，重試沿用原值。',
        },
      },
      [...schema.required, 'requestId'],
    );
  return {
    name,
    description,
    inputSchema: schema,
    annotations: {
      readOnlyHint: read,
      destructiveHint: !read,
      idempotentHint: true,
      openWorldHint: false,
    },
  };
}
export const tools = [
  tool(
    'list_boards',
    '查詢本次授權看板名稱與模式。draft 需教師審核，direct 會直接發布。',
    object({}),
    true,
  ),
  tool('list_sections', '列出此看板可見欄位與 sectionId。', object({}), true),
  tool('create_post', '建立一篇教學貼文。送出前先核對授權模式及教師意願。', post),
  tool(
    'create_posts',
    '按順序建立欄位與最多 20 篇貼文。同名可見欄位會沿用。每篇以 section 指定欄名或用既有 sectionId。只建欄時傳 posts: []。draft 需教師審核，direct 立即發布。',
    object(
      {
        sections: {
          type: 'array',
          items: { type: 'string', minLength: 1, maxLength: 80 },
          uniqueItems: true,
          maxItems: 50,
        },
        posts: {
          type: 'array',
          maxItems: 20,
          items: {
            ...object({ ...fields, section: str }, ['title', 'body']),
            anyOf: [{ required: ['section'] }, { required: ['sectionId'] }],
          },
        },
      },
      ['posts'],
    ),
  ),
  tool('create_section', '直接發布模式下新增欄位。', object({ name: str }, ['name'])),
  tool(
    'update_post',
    '只可修改本次直接授權發布的貼文。',
    object({ ...target, ...edit }, Object.keys(target)),
  ),
  tool(
    'schedule_post',
    '設定本次直接發布貼文的顯示時段。',
    object({ ...target, publishAt: time, hideAt: time }, Object.keys(target)),
  ),
  tool(
    'set_map_pin',
    '設定本次直接發布貼文的圖釘，null 移除。',
    object({ ...target, mapPin: { anyOf: [position, { type: 'null' }] } }, [
      ...Object.keys(target),
      'mapPin',
    ]),
  ),
];

export async function send(endpoint, key, input, transport = fetch) {
  // 本機 API 與 Apps Script 部署有不同的網址限制。雲端回應可能重新導向，必須驗證目的地，避免把原始授權內容交給其他網站。
  const url = new URL(endpoint);
  const cloud =
    url.origin === 'https://script.google.com' && /^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname);
  const local =
    ['http:', 'https:'].includes(url.protocol) &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    url.pathname === '/api/ai';
  if ((!cloud && !local) || url.username || url.password || url.search || url.hash || !key)
    throw Error('設定無效');
  const signal = AbortSignal.timeout(45000);
  let res = await transport(url, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, key }),
    signal,
  });
  // Apps Script ContentService 只允許以 GET 取回 Google 的結果，不轉送金鑰。
  if (cloud && [302, 303].includes(res.status)) {
    const next = new URL(res.headers.get('location'));
    if (next.origin !== 'https://script.googleusercontent.com' || next.username || next.password)
      throw Error('重新導向不符');
    res = await transport(next, { method: 'GET', redirect: 'error', signal });
  }
  const reply = await res.json();
  if (!reply.ok)
    return { isError: true, content: [{ type: 'text', text: reply.error?.message || '請求未完成。' }] };
  return { content: [{ type: 'text', text: JSON.stringify(reply.value) }] };
}

export async function handle(msg, call) {
  // 工具呼叫的 requestId 會跟著整次寫入。逾時後重試要沿用原值，避免第一次已成功時又新增一份欄位或貼文。
  const { id, method, params } = msg || {};
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const error = (code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') return error(-32600, 'Invalid Request');
  if (id == null) return null;
  if (method === 'initialize') {
    const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
    return ok({
      protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
      capabilities: { tools: {} },
      serverInfo: { name: 'mypad', version: '1.0.0' },
    });
  }
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools });
  if (method !== 'tools/call') return error(-32601, 'Method not found');
  const def = tools.find((t) => t.name === params?.name),
    input = params?.arguments ?? {};
  if (
    !def ||
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input) ||
    def.inputSchema.required.some((k) => !Object.hasOwn(input, k)) ||
    Object.keys(input).some((k) => !Object.hasOwn(def.inputSchema.properties, k))
  )
    return error(-32602, 'Invalid tool arguments');
  const { requestId, ...args } = input;
  try {
    return ok(await call({ action: def.name, requestId, args }));
  } catch {
    return ok({
      isError: true,
      content: [{ type: 'text', text: '連線未確認，請核對網址、憑證與授權。重試請沿用 requestId。' }],
    });
  }
}
async function parse(text, call) {
  try {
    return await handle(JSON.parse(text), call);
  } catch {
    return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } };
  }
}
export function httpBridge(secret, call) {
  // 此通行碼只驗證連進 MCP 的呼叫端，和送給看板的 API 金鑰分開。先驗證請求再處理內容，瀏覽器跨來源請求不在允許範圍內。
  if (!secret || !/^[\w-]{32,128}$/.test(secret)) throw Error('需要獨立的隨機 MCP 通行碼');
  const expected = Buffer.from('Bearer ' + secret);
  return createServer(async (req, res) => {
    const deny = (code) => {
      res.writeHead(code);
      res.end();
    };
    if (req.url !== '/mcp') return deny(404);
    if (req.headers.origin) return deny(403);
    const token = Buffer.from(req.headers.authorization || '');
    if (token.length !== expected.length || !timingSafeEqual(token, expected)) return deny(401);
    if (req.method !== 'POST') return deny(405);
    if (!/^application\/json\b/i.test(req.headers['content-type'])) return deny(415);
    try {
      let text = '';
      req.setEncoding('utf8');
      for await (const part of req) {
        text += part;
        if (text.length > 70000) return deny(413);
      }
      const data = await parse(text, call);
      if (!data) return deny(202);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    } catch {
      deny(400);
    }
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { MYPAD_API_URL: url, MYPAD_API_KEY: key, MYPAD_MCP_SECRET: secret } = process.env;
  if (!url || !key) throw Error('請設定 MYPAD_API_URL 和 MYPAD_API_KEY');
  const call = (input) => send(url, key, input);
  if (process.argv.includes('--http')) {
    httpBridge(secret, call).listen(43190, '127.0.0.1');
  } else {
    for await (const line of readline.createInterface({ input: process.stdin })) {
      const reply = await parse(line, call);
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
    }
  }
}
