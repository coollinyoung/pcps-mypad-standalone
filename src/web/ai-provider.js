// 只傳老師填寫的主題與數量。金鑰只用於這次請求，不進入看板、網址或紀錄。
import { aiError, buildAiPrompt, parseAiText, models } from './ai-format.js';
export function aiProviderRequest({ provider, key, model, topic, count, sectionCount }, assessmentPrompt) {
  const input = assessmentPrompt ?? buildAiPrompt(topic, count, sectionCount);
  if (
    !['gemini', 'openai'].includes(provider) ||
    typeof key !== 'string' ||
    key.startsWith('mp1.') ||
    !/^[\x21-\x7e]{10,512}$/.test(key)
  )
    aiError('請輸入選定服務的 API 金鑰。');
  model = model || models[provider];
  if (typeof model !== 'string' || !/^[a-zA-Z0-9._-]{2,90}$/.test(model)) aiError('請確認模型名稱。');
  if (provider === 'openai')
    return {
      url: 'https://api.openai.com/v1/responses',
      headers: { Authorization: 'Bearer ' + key },
      payload: {
        model,
        input,
        store: false,
        text: { format: { type: 'json_object' } },
        max_output_tokens: 16000,
      },
    };
  return {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    headers: { 'x-goog-api-key': key },
    payload: {
      contents: [{ role: 'user', parts: [{ text: input }] }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 16000 },
    },
  };
}
export function aiProviderResult(provider, status, response, assessment = false) {
  // 供應者的回覆結構不同，先在這裡取出模型文字。後續格式驗證由 ai-format.js 處理。
  if (status !== 200)
    aiError(
      status === 429
        ? '已達用量或速率限制，請稍後重試。'
        : status === 401 || status === 403
          ? '服務拒絕授權，請確認金鑰與模型權限。'
          : '模型服務未完成請求，請確認模型名稱與網路後重試。',
      'AI_PROVIDER',
    );
  let data;
  try {
    data = JSON.parse(response);
  } catch {
    aiError('模型服務未傳回正確資料。');
  }
  const text =
    provider === 'openai'
      ? data?.output
          ?.filter((m) => m.type === 'message')
          .flatMap((m) => m.content)
          .filter((c) => c.type === 'output_text')
          .map((c) => c.text)
          .join('')
      : data?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text)
          .join('');
  if (
    !text ||
    data.status === 'incomplete' ||
    (provider === 'gemini' &&
      data.candidates?.[0]?.finishReason &&
      data.candidates[0].finishReason !== 'STOP')
  )
    aiError('沒有完整的生成結果，請減少篇數或調整主題。');
  return assessment ? text : parseAiText(text);
}
