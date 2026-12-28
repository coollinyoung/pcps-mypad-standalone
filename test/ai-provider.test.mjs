// ACT-08 · Synthetic requests and provider responses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { aiBatch, models } from '../src/web/ai-format.js';
import { aiProviderRequest, aiProviderResult } from '../src/web/ai-provider.js';
import { finishLearning } from '../src/web/learning.js';

const key = 'synthetic-teacher-credential';
const input = { topic: '觀察校園', key, count: 1 };
const post = {
  title: '校園',
  body: '看見什麼？',
  color: 'mint',
  links: [],
  mapPin: null,
  publishAt: null,
  hideAt: null,
};
function reply(provider, data) {
  const text = JSON.stringify(data);
  return JSON.stringify(
    provider === 'openai'
      ? {
          status: 'completed',
          output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }],
        }
      : {
          candidates: [
            { finishReason: 'STOP', content: { parts: [{ thought: true, text: '隱藏' }, { text }] } },
          ],
        },
  );
}
function schemaOf(payload) {
  return payload.text?.format.schema ?? payload.generationConfig?.responseJsonSchema;
}

for (const provider of ['openai', 'gemini']) {
  test(provider + ' 預設請求只傳教學需求，欄位、貼文與混合預覽均可驗證', () => {
    for (const [count, sectionCount] of [
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const { url, payload, headers } = aiProviderRequest({
        ...input,
        provider,
        count,
        sectionCount,
        board: '機密',
      });
      assert.doesNotMatch(url + JSON.stringify(payload), /synthetic-teacher-credential|機密/);
      if (provider === 'openai') {
        assert.equal(url, 'https://api.openai.com/v1/responses');
        assert.equal(headers.Authorization, 'Bearer ' + key);
        assert.equal(payload.model, 'gpt-6.1-terra');
        assert.equal(payload.store, false);
        assert.equal(payload.text.format.type, 'json_schema');
        assert.equal(payload.text.format.strict, true);
      } else {
        assert.equal(
          url,
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
        );
        assert.equal(headers['x-goog-api-key'], key);
        assert.equal(payload.generationConfig.responseMimeType, 'application/json');
        assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel, 'low');
      }
      const schema = schemaOf(payload);
      assert.equal(schema.additionalProperties, false);
      assert.equal(!!schema.properties.sections, !!sectionCount);
      assert.equal(!!schema.properties.posts.items.properties.section, !!sectionCount && !!count);
      assert.equal(schema.properties.posts.maxItems, count);
      const data = sectionCount
        ? { sections: ['觀察'], posts: count ? [{ ...post, section: '觀察' }] : [] }
        : { posts: [post] };
      const result = aiProviderResult(provider, 200, reply(provider, data));
      const plan = aiBatch(result, [{ id: 'old', name: '原欄' }], 'old');
      assert.equal(plan.posts.length, count);
      assert.equal(plan.sections.length, sectionCount);
      if (count)
        assert.equal(plan.posts[0].section ?? plan.posts[0].sectionId, sectionCount ? '觀察' : 'old');
    }
  });

  test(provider + ' 評量使用獨立格式，保留證據不足與安全診斷', () => {
    const { payload } = aiProviderRequest({ provider, key }, '只回覆 JSON');
    const schema = schemaOf(payload);
    assert.deepEqual(schema.required, ['items', 'praise', 'advice', 'challenge']);
    if (provider === 'gemini')
      assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel, 'medium');
    const packet = { items: [{ id: 2 }] };
    const result = {
      items: [{ id: 2, parts: null, flags: [], reason: '證據不足' }],
      praise: '觀察',
      advice: '補充',
      challenge: '延伸',
    };
    assert.equal(finishLearning({ provider, packet }, 200, reply(provider, result)).score, null);
    assert.throws(() => finishLearning({ provider, packet }, 404, '{}'), /404.*模型/);
  });

  test(provider + ' 服務錯誤只顯示安全提示，禁止回傳原文、金鑰或作品', () => {
    const errors = [
      [400, {}, /請求/],
      [401, {}, /金鑰/],
      [403, {}, /權限/],
      [404, { code: 'model_not_found' }, /模型/],
      [429, {}, /速率/],
      [503, {}, /稍後/],
      ...(provider === 'openai'
        ? [[429, { code: 'insufficient_quota' }, /額度/]]
        : [
            [400, { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] }, /金鑰/],
            [403, { details: [{ reason: 'SERVICE_DISABLED' }] }, /啟用/],
          ]),
    ];
    for (const [status, fields, hint] of errors) {
      const raw = JSON.stringify({ error: { message: key, param: '私密作品', ...fields } });
      assert.throws(
        () => aiProviderResult(provider, status, raw),
        (e) => {
          assert.equal(e.code, 'AI_PROVIDER');
          assert.match(e.message, new RegExp(provider, 'i'));
          assert.match(e.message, new RegExp(String(status)));
          assert.match(e.message, hint);
          assert.doesNotMatch(e.message, /synthetic-teacher-credential|私密作品/);
          return true;
        },
      );
    }
    assert.throws(() => aiProviderResult(provider, 502, '<html>' + key), /502.*稍後/);
    const stopped =
      provider === 'openai'
        ? { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }
        : { candidates: [{ finishReason: 'MAX_TOKENS' }] };
    const refused =
      provider === 'openai'
        ? { output: [{ type: 'message', content: [{ type: 'refusal', refusal: key }] }] }
        : { promptFeedback: { blockReason: 'SAFETY' } };
    assert.throws(() => aiProviderResult(provider, 200, JSON.stringify(stopped)), /上限/);
    assert.throws(() => aiProviderResult(provider, 200, JSON.stringify(refused)), /安全|拒絕/);
    assert.throws(() => aiProviderResult(provider, 200, '{"output":{}}'), /完整|資料/);
  });
}

test('停用型號在送出前提示，保留自訂模型且不混用各家參數', () => {
  for (const model of ['gpt-5-mini', 'gpt-5-mini-2025-08-07']) {
    assert.throws(
      () => aiProviderRequest({ ...input, provider: 'openai', model }),
      /停用.*gpt-6\.1-terra/,
    );
  }
  const openai = aiProviderRequest({ ...input, provider: 'openai', model: 'other-model' });
  assert.equal(openai.payload.model, 'other-model');
  assert.equal(openai.payload.reasoning, undefined);
  const custom = aiProviderRequest({ ...input, provider: 'gemini', model: 'models/test-model' });
  assert.match(custom.url, /\/models\/test-model:generateContent$/);
  assert.equal(custom.payload.generationConfig.thinkingConfig, undefined);
  assert.throws(() => aiProviderRequest({ ...input, provider: 'gemini', model: 'models/../other' }));
  assert.throws(() => aiProviderRequest({ ...input, provider: 'gemini', model: key }));
  assert.throws(() => aiProviderRequest({ ...input, provider: 'gemini', key: 'sk-wrong-service' }));
  assert.throws(() => aiProviderRequest({ ...input, provider: 'openai', key: 'AIza-wrong-service' }));
  assert.equal(
    aiProviderRequest({ ...input, provider: 'openai', model: '' }).payload.model,
    models.openai,
  );
});

test('ACT-08 地圖圖釘和時間在預覽保留，兩個備選模型使用指定服務，不自動更換型號', () => {
  const pin = { label: '圖書館', lat: 25.04, lng: 121.51, color: 'teal' };
  const item = { ...post, mapPin: pin, publishAt: '2030-06-03T08:30' };
  for (const [provider, model] of [
    ['gemini', 'gemini-3.5-flash-lite'],
    ['openai', 'gpt-5.4-mini'],
  ]) {
    const { url, payload } = aiProviderRequest({ ...input, provider, model });
    if (provider === 'openai') assert.equal(payload.model, model);
    else assert.ok(url.endsWith('/' + model + ':generateContent'));
    assert.ok(
      schemaOf(payload).properties.posts.items.properties.mapPin.properties.color.enum.includes(
        pin.color,
      ),
    );
    const result = aiProviderResult(provider, 200, reply(provider, { posts: [item] }));
    const batch = aiBatch(result, [{ id: 'old', name: '原欄' }], 'old');
    assert.deepEqual(batch.posts[0].mapPin, pin);
    assert.equal(batch.posts[0].publishAt, '2030-06-03T00:30:00.000Z');
  }
});
