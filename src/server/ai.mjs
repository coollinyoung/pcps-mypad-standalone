// 教師的模型金鑰只送到指定供應商。HTTP 等待不佔用 SQLite 寫入交易。
import { fail } from '../web/core.js';
import { aiProviderRequest, aiProviderResult } from '../web/ai-provider.js';
import { verifyAiKey, externalAi } from '../web/ai-posts.js';
import { hash } from './database.mjs';

export async function generateAi(input) {
  // 外部模型回覆仍需按 AI 格式驗證。生成與寫入看板分開，避免把未確認的回覆直接變成教材。
  const r = aiProviderRequest(input);
  let status, text;
  try {
    const res = await fetch(r.url, {
      method: 'POST',
      headers: { ...r.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(r.payload),
      redirect: 'error',
      signal: AbortSignal.timeout(75000),
    });
    status = res.status;
    text = await res.text();
  } catch {
    fail('AI_PROVIDER', '模型服務連線失敗或逾時，請稍後重試。');
  }
  return aiProviderResult(input.provider, status, text);
}
export function aiEndpoint(app, boards, store, errorReply) {
  // 外部 API 走專用金鑰與動作清單。不要把一般教師工作階段或整個看板物件交給外部呼叫者。
  let minute = 0,
    calls = 0;
  app.post('/api/ai', (req, res) => {
    try {
      if (
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
        req.get('Origin') ||
        !req.is('application/json') ||
        JSON.stringify(req.body || {}).length > 68000
      )
        fail('AI_DENIED', '僅開放教師電腦的本機 JSON 串接。');
      const slot = Math.floor(Date.now() / 60000);
      if (slot !== minute) {
        minute = slot;
        calls = 0;
      }
      const value = store.transaction(() => {
        const { id, grant } = verifyAiKey(req.body?.key, (k) => store.record('ai-grant', k), hash);
        if (++calls > 30) fail('BUSY', '請降低請求頻率。');
        const row = boards.entry(id),
          version = row.data.version;
        const result = externalAi(row.data, grant, req.body, hash);
        if (version !== row.data.version) store.saveBoard(row);
        return result;
      });
      res.json({ ok: true, value });
    } catch (e) {
      errorReply(res, e);
    }
  });
}
