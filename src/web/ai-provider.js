// Only send the teacher's request or the previously reviewed assessment packet.
import { aiError, buildAiPrompt, parseAiText, models } from './ai-format.js';
import { postSchema, assessmentSchema } from './ai-schema.js';

export function aiProviderRequest(
  { provider, key, model, topic, count, sectionCount },
  assessmentPrompt,
) {
  const input = assessmentPrompt ?? buildAiPrompt(topic, count, sectionCount);
  if (
    !['gemini', 'openai'].includes(provider) ||
    typeof key !== 'string' ||
    key.startsWith('mp1.') ||
    (provider === 'gemini' ? key.startsWith('sk-') : /^(AIza|AQ\.)/.test(key)) ||
    !/^[\x21-\x7e]{10,512}$/.test(key)
  )
    aiError('請輸入選定服務的 API 金鑰。');
  if (model != null && typeof model !== 'string') aiError('請確認模型名稱。');
  model = model?.trim() || models[provider];
  if (provider === 'gemini') model = model.replace(/^models\//, '');
  if (
    !/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,89}$/.test(model) ||
    model === key ||
    /^(sk-|AIza|AQ\.|mp1\.)/.test(model)
  )
    aiError('請確認模型名稱。');
  const assessment = assessmentPrompt != null;
  const schema = () => (assessment ? assessmentSchema() : postSchema(count, sectionCount));
  if (provider === 'openai') {
    // Older tabs may still submit the retired default. Do not silently bill a different model.
    if (/^gpt-5-mini(?:-2025-08-07)?$/i.test(model))
      aiError('OpenAI 已停用 gpt-5-mini，請改填 ' + models.openai + ' 或專案可用的模型。');
    const structured = /^gpt-(?:6[.-]|5\.4-mini(?:-|$))/.test(model);
    return {
      url: 'https://api.openai.com/v1/responses',
      headers: { Authorization: 'Bearer ' + key },
      payload: {
        model,
        input,
        store: false,
        ...(model === models.openai && !assessment ? { reasoning: { effort: 'low' } } : {}),
        text: {
          format: structured
            ? {
                type: 'json_schema',
                name: assessment ? 'learning' : 'board_posts',
                strict: true,
                schema: schema(),
              }
            : { type: 'json_object' },
        },
        max_output_tokens: 16000,
      },
    };
  }
  const gemini4 = /^gemini-4-(?:hydrogen|neon|carbon)$/.test(model);
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    headers: { 'x-goog-api-key': key },
    payload: {
      contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        ...(gemini4 || model === 'gemini-3.5-flash-lite' ? { responseJsonSchema: schema() } : {}),
        ...(gemini4 ? { thinkingConfig: { thinkingLevel: assessment ? 'medium' : 'low' } } : {}),
        maxOutputTokens: 16000,
      },
    },
  };
}

// Provider messages and free-form fields may echo a key, a topic or student work.
function providerFailure(provider, status, error) {
  const openai = provider === 'openai';
  const codes = [error?.code, error?.type, error?.status];
  if (Array.isArray(error?.details)) for (const detail of error.details) codes.push(detail?.reason);
  const has = (...names) => names.some((name) => codes.includes(name));
  const http = Number.isInteger(status) && status !== 200 ? '（HTTP ' + status + '）' : '';
  const reject = (message) =>
    aiError((openai ? 'OpenAI' : 'Gemini') + http + ' · ' + message, 'AI_PROVIDER');
  if (status === 401 || has('API_KEY_INVALID', 'API_KEY_EXPIRED', 'invalid_api_key', 'UNAUTHENTICATED'))
    reject('金鑰無效或已失效，請清除共用金鑰並重新設定。');
  if (!openai && has('SERVICE_DISABLED')) reject('請在金鑰所屬專案啟用 Gemini API。');
  if (
    has('insufficient_quota', 'billing_hard_limit_reached', 'BILLING_DISABLED', 'FAILED_PRECONDITION') ||
    status === 402
  )
    reject('請核對專案的 API 額度、計費設定與服務可用地區。');
  if (
    status === 403 ||
    has(
      'PERMISSION_DENIED',
      'API_KEY_SERVICE_BLOCKED',
      'API_KEY_HTTP_REFERRER_BLOCKED',
      'API_KEY_IP_ADDRESS_BLOCKED',
    )
  )
    reject(
      openai
        ? '請核對金鑰的 Responses API 寫入權限與模型存取權限。'
        : '請核對 Google AI Studio 金鑰的 API 權限與限制，須允許伺服器呼叫 Gemini API。',
    );
  if (
    status === 404 ||
    has('model_not_found', 'NOT_FOUND') ||
    (status === 400 && error?.param === 'model')
  )
    reject('模型不存在、已停用或專案無權使用。請在模型欄選擇或輸入專案可用的型號。');
  if (status === 429 || has('RESOURCE_EXHAUSTED', 'rate_limit_exceeded'))
    reject('已達速率或用量限制，請核對專案額度後再試。');
  if (status >= 500 || status === 408 || has('server_error')) reject('服務暫時無法回應，請稍後再試。');
  if (has('context_length_exceeded') || status === 413) reject('輸入過長，請縮短內容。');
  if (has('invalid_prompt', 'content_policy_violation')) reject('請求遭拒絕，請檢查內容。');
  if (!openai && status === 400)
    reject(
      '請求未獲接受。請核對 Google AI Studio 金鑰與專案，再確認模型支援 generateContent 和 JSON 輸出。',
    );
  reject('請求未獲接受，請核對模型名稱及是否支援結構化輸出。');
}

export function aiProviderResult(provider, status, response, assessment = false) {
  let data;
  try {
    data = JSON.parse(response);
  } catch {
    if (status !== 200) providerFailure(provider, status);
    aiError('模型服務未傳回正確資料。', 'AI_PROVIDER');
  }
  if (status !== 200 || data?.error || data?.status === 'failed')
    providerFailure(provider, status, data?.error);

  const openai = provider === 'openai';
  const candidate = data?.candidates?.[0];
  const parts = openai
    ? (Array.isArray(data?.output) ? data.output : [])
        .filter((m) => m?.type === 'message' && Array.isArray(m.content))
        .flatMap((m) => m.content)
    : candidate?.content?.parts;
  const reason = openai ? data?.incomplete_details?.reason : candidate?.finishReason;
  const name = openai ? 'OpenAI' : 'Gemini';
  if (reason === 'max_output_tokens' || reason === 'MAX_TOKENS')
    aiError(name + ' 回覆超過輸出上限，請減少篇數或縮短內容。', 'AI_PROVIDER');
  if (
    data?.promptFeedback?.blockReason ||
    ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'content_filter'].includes(reason) ||
    (Array.isArray(parts) && parts.some((p) => p?.type === 'refusal'))
  )
    aiError(name + ' 拒絕生成，請檢查內容與安全限制。', 'AI_PROVIDER');
  if (
    !Array.isArray(parts) ||
    (openai ? data?.status && data.status !== 'completed' : reason && reason !== 'STOP')
  )
    aiError(name + ' 未傳回完整結果，請檢查主題與篇數。', 'AI_PROVIDER');
  const text = parts
    .filter((p) => typeof p?.text === 'string' && (openai ? p.type === 'output_text' : !p.thought))
    .map((p) => p.text)
    .join('');
  if (!text.trim()) aiError(name + ' 未傳回完整資料，請檢查主題與篇數。', 'AI_PROVIDER');
  return assessment ? text : parseAiText(text);
}
