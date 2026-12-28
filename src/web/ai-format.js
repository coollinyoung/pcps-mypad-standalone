// 匯入與兩個模型共用同一份格式。禁止將未知欄位當作看板指令執行。
import { vividNames } from './vivid-colors.js';
import { validMapPin } from './map-pin.js';
export const aiColors = {
  ink: '墨黑',
  white: '白色',
  rose: '玫瑰',
  amber: '明黃',
  mint: '薄荷',
  blue: '天空',
  violet: '粉紫',
  ...vividNames,
};
export const models = { gemini: 'gemini-4-hydrogen', openai: 'gpt-6.1-terra' };
export function aiError(message, code = 'AI_INPUT') {
  throw Object.assign(new Error(message), { code });
}
export function checkKeys(obj, allowed) {
  if (
    !obj ||
    typeof obj !== 'object' ||
    Array.isArray(obj) ||
    Object.keys(obj).some((k) => !allowed.includes(k))
  )
    aiError('資料含有不支援的欄位，請依範例調整。');
}
export function parseAiText(raw) {
  // 只解析可辨識的資料格式，不能把模型回傳文字當成 JavaScript 執行。解析後仍須檢查欄位及長度。
  if (typeof raw !== 'string' || raw.length > 64000) aiError('請提供 64,000 字以內的 JSON。');
  let data;
  try {
    data = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i, '$1'));
  } catch {
    aiError('無法讀取 JSON，請確認回覆完整，或減少篇數後重試。');
  }
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && ('posts' in data || 'sections' in data)) {
    checkKeys(data, ['sections', 'posts']);
    // 保留舊版只含貼文時回傳陣列的契約。
    if ('sections' in data) return data;
    if (!Array.isArray(data.posts)) aiError('posts 請使用貼文陣列。');
    return data.posts;
  }
  return [data];
}

// 無時區的日期時間一律按台北時間解讀，拒絕不存在的日期。
export function aiTime(raw) {
  if (raw == null || raw === '') return null;
  const match =
    typeof raw === 'string' &&
    raw.match(
      /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{3}))?)?(Z|[+-]\d\d:\d\d)?$/,
    );
  if (
    !match ||
    !Number.isFinite(Date.parse(match[1])) ||
    new Date(match[1]).toISOString().slice(0, 10) !== match[1]
  )
    aiError('時間請使用 YYYY-MM-DDTHH:mm 格式。');
  const date = new Date(raw + (match[6] ? '' : '+08:00'));
  if (!Number.isFinite(+date)) aiError('日期或時區不正確。');
  return date.toISOString();
}
export function aiPosts(items, sections, fallback) {
  if (
    !Array.isArray(items) ||
    !items.length ||
    items.length > 20 ||
    JSON.stringify(items).length > 64000
  )
    aiError('每次可匯入 1 至 20 篇，合計最多 64,000 字。');
  return items.map((p, i) => {
    try {
      checkKeys(p, [
        'title',
        'body',
        'content',
        'section',
        'sectionId',
        'color',
        'links',
        'mapPin',
        'publishAt',
        'hideAt',
      ]);
      const { title, body = p.content ?? '', color = 'ink', links = [], mapPin = null } = p;
      if (
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 120 ||
        typeof body !== 'string' ||
        body.length > 10000 ||
        (p.body !== undefined && p.content !== undefined)
      )
        aiError('請檢查標題（必填，最多 120 字）與內文（最多 10,000 字）。');
      if (typeof color !== 'string' || !Object.prototype.hasOwnProperty.call(aiColors, color))
        aiError('卡片顏色無效。');
      if (
        !Array.isArray(links) ||
        links.length > 20 ||
        links.some((l) => typeof l !== 'string' || !/^https?:\/\/[^\s]+$/i.test(l))
      )
        aiError('連結請使用 http 或 https 網址陣列。');
      if (!body.trim() && !links.length && !mapPin) aiError('請加入內文、連結或地圖圖釘。');
      let pin = null;
      if (mapPin !== null) {
        checkKeys(mapPin, ['lat', 'lng', 'color', 'label']);
        pin = { color: 'teal', label: '', ...mapPin };
        if (!validMapPin(pin)) aiError('請檢查圖釘的經緯度、顏色與地名。');
      }
      const publishAt = aiTime(p.publishAt),
        hideAt = aiTime(p.hideAt);
      if (publishAt && hideAt && publishAt >= hideAt) aiError('隱藏時間必須晚於發布時間。');
      if (p.sectionId !== undefined && typeof p.sectionId !== 'string')
        aiError('請使用有效的欄位識別碼。');
      const target = sections.filter(
        (s) =>
          !s.hidden &&
          (p.sectionId !== undefined
            ? s.id === p.sectionId
            : p.section !== undefined
              ? s.name === p.section
              : s.id === fallback),
      );
      if (target.length !== 1 || (p.section !== undefined && p.section !== target[0].name))
        aiError('找不到唯一且可見的目標欄位，請核對欄位名稱或 sectionId。');
      return {
        title: title.trim(),
        body: body.trim(),
        sectionId: target[0].id,
        color,
        links,
        mapPin: pin,
        publishAt,
        hideAt,
      };
    } catch (e) {
      aiError('第 ' + (i + 1) + ' 篇 · ' + e.message);
    }
  });
}
// 新欄位以名稱連結貼文。正整數僅供驗證時區分新欄，資料庫識別碼由 addSection 產生。
export function aiBatch(input, existing, fallback) {
  // 舊格式的貼文陣列與同時建立欄位的新格式共用驗證。新增欄位名稱要和既有目標一起核對。
  const batch = Array.isArray(input) ? { posts: input } : input;
  checkKeys(batch, ['sections', 'posts']);
  const { sections = [], posts = [] } = batch;
  if (!Array.isArray(sections) || !Array.isArray(posts) || JSON.stringify(batch).length > 64000)
    aiError('sections 和 posts 請使用陣列，合計最多 64,000 字。');
  if (sections.length > 50) aiError('每個看板最多 50 個欄位。');
  const names = sections.map((s, i) => {
    if (typeof s !== 'string') checkKeys(s, ['name']);
    const name = typeof s === 'string' ? s : s.name;
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f\x7f]/.test(name))
      aiError('第 ' + (i + 1) + ' 個欄位請填寫 1 至 80 字的單行名稱。');
    return name.trim();
  });
  if (new Set(names).size !== names.length) aiError('這一批有重複的欄名，請合併或更名。');
  const added = names.filter((name) => !existing.some((s) => s.name === name));
  if (existing.length + added.length > 50) aiError('新增後將超過看板的 50 欄上限。');
  if (existing.some((s) => s.hidden && names.includes(s.name)))
    aiError('欄名與隱藏欄位重複，請改名或先在看板工具調整。');
  if (!added.length && !posts.length)
    aiError(names.length ? '這些欄位都已存在，沒有要新增的內容。' : '請至少提供一個新欄位或一篇貼文。');
  const targets = existing.concat(added.map((name, i) => ({ id: i + 1, name })));
  const items = posts.length ? aiPosts(posts, targets, fallback) : [];
  return {
    sections: added,
    posts: items.map(({ sectionId, ...post }) =>
      typeof sectionId === 'number'
        ? { ...post, section: added[sectionId - 1] }
        : { ...post, sectionId },
    ),
  };
}

export function buildAiPrompt(topic, count, sectionCount = 0) {
  // 提示詞用來引導模型產生可匯入的結構。若改變欄位名稱，需一起檢查 aiBatch 和預覽畫面。
  if (
    typeof topic !== 'string' ||
    !topic.trim() ||
    topic.length > 4000 ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 20 ||
    !Number.isInteger(sectionCount) ||
    sectionCount < 0 ||
    sectionCount > 50 ||
    !(count || sectionCount)
  )
    aiError('請填寫 4,000 字內的主題，選擇 1 至 50 欄或 1 至 20 篇貼文。');
  const format = sectionCount
    ? '請用繁體中文規劃 MyPad 教學看板，依教學順序建立 ' +
      sectionCount +
      ' 個欄位，欄名簡短、不重複，每個最多 80 字。' +
      (count
        ? '共寫 ' +
          count +
          ' 篇貼文，依主題分配到各欄。每篇的 section 必須與 sections 中的一個欄名完全相同。' +
          '只輸出 JSON，格式為 {"sections":["觀察","討論"],"posts":[{"section":"觀察","title":"標題","body":"教學內容與引導問題","color":"mint"}]}。'
        : '只建立欄位，請勿生成貼文。只輸出 JSON，格式為 {"sections":["觀察","討論"],"posts":[]}。')
    : '請用繁體中文製作 ' +
      count +
      ' 篇 MyPad 教學貼文。只輸出 JSON，格式為 ' +
      '{"posts":[{"title":"標題","body":"教學內容與引導問題","color":"mint"}]}。';
  if (!count) return format + '不要加入個資。教學需求如下\n' + topic.trim();
  return (
    format +
    'title 限 120 字，body 限 1000 字，color 可用 ' + Object.keys(aiColors).join('、') + '。' +
    '需要地圖時加入 mapPin，格式為 {"label":"台北車站","lat":25.0478,"lng":121.517,"color":"teal"}，圖釘色可用 coral、orange、gold、green、teal、blue、purple、pink。' +
    '只有明確指定時間才加入 publishAt、hideAt，使用 YYYY-MM-DDTHH:mm 台北時間。不要虛構連結或個資。教學需求如下\n' +
    topic.trim()
  );
}
