// Structure only. Never put a board, prompt, credential or student's answer in a schema.
import { aiColors } from './ai-format.js';
import { pinColors } from './map-pin.js';
import { categories } from './learning-rules.js';

const string = { type: 'string' };
const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const array = (items, size) => ({
  type: 'array',
  items,
  ...(size == null ? {} : { minItems: size, maxItems: size }),
});

// Strict outputs require every field. The existing preview accepts null for absent pins and dates.
export function postSchema(count, sectionCount) {
  const pin = object({
    label: string,
    lat: { type: 'number' },
    lng: { type: 'number' },
    color: { type: 'string', enum: Object.keys(pinColors) },
  });
  const date = { type: ['string', 'null'], description: '未指定時間時填 null' };
  const post = object({
    ...(sectionCount && count ? { section: string } : {}),
    title: string,
    body: string,
    color: { type: 'string', enum: Object.keys(aiColors) },
    links: { ...array(string), description: '沒有提供網址時填空陣列' },
    mapPin: { ...pin, type: ['object', 'null'], description: '不需要地圖時填 null' },
    publishAt: date,
    hideAt: date,
  });
  return object({
    ...(sectionCount ? { sections: array(string, sectionCount) } : {}),
    posts: array(post, count),
  });
}

export function assessmentSchema() {
  const parts = array({ type: 'integer', minimum: 1, maximum: 10 }, 4);
  return object({
    items: array(
      object({
        id: { type: 'integer' },
        parts: { ...parts, type: ['array', 'null'] },
        reason: string,
        flags: array({ type: 'string', enum: categories }),
      }),
    ),
    praise: string,
    advice: string,
    challenge: string,
  });
}
