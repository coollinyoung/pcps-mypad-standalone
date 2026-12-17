import { wrap } from './map-geo.js';

// 貼文只存使用者選取的標籤及原落點。地址只取同一筆資料的路名和門牌，不以鄰近道路推測。
export const usableName = (v) =>
  typeof v === 'string' && v.trim().length <= 60 && !/[\x00-\x1f\x7f]/.test(v) ? v.trim() : '';
const rad = Math.PI / 180;
export function metres(a, b) {
  const x =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((wrap(b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(x, 1)));
}

export function formatAddress(p) {
  const street = usableName(p.street),
    number = usableName(p.housenumber);
  if (!street || !number || !/\d/.test(number)) return '';
  if (p.countrycode === 'TW') {
    const city = usableName(p.city) || usableName(p.county);
    const district = usableName(p.district);
    const area = city + (district && !city.endsWith(district) ? district : '');
    const suffix = /號/.test(number) ? '' : '號';
    return usableName(area + street + number + suffix);
  }
  return (
    usableName([number, street, p.city].map(usableName).filter(Boolean).join(' ')) ||
    usableName(number + ' ' + street)
  );
}

export function nearbyAddresses(data, point) {
  const rows = new Map();
  if (!Array.isArray(data?.features)) throw Error('資料格式錯誤');
  for (const f of data.features.slice(0, 50)) {
    if (f?.geometry?.type !== 'Point' || !Array.isArray(f.geometry.coordinates) || !f.properties)
      continue;
    const [lng, lat] = f.geometry.coordinates;
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90)
      continue;
    const distance = metres(point, { lat, lng });
    if (distance > 260) continue;
    const label = formatAddress(f.properties);
    if (!label || rows.get(label)?.distance <= distance) continue;
    rows.set(label, { label, distance, kind: '門牌' });
  }
  return [...rows.values()].sort((a, b) => a.distance - b.distance).slice(0, 5);
}

// 僅由使用者按鈕觸發。小範圍重查沿用本分頁快取，不在拖曳或打字時請求第三方服務。
const saved = new Map();
let nextAllowed = 0;
export async function lookupAddresses(point, signal) {
  // 快取以四位小數的經緯度為鍵。使用者微調圖釘時可以重用查詢結果，
  // 但附近門牌仍按這一次實際落點計算，避免沿用上一個點的距離或排序。
  const lat = point.lat.toFixed(4),
    lon = point.lng.toFixed(4);
  const key = lat + ',' + lon;
  const entry = saved.get(key);
  if (entry && Date.now() - entry.at < 600000) return nearbyAddresses(entry.data, point);
  if (Date.now() < nextAllowed) throw Error('請稍候再查詢門牌。');
  nextAllowed = Date.now() + 2000;
  const q = new URLSearchParams({ lat, lon, limit: '30', radius: '0.25', lang: 'default' });
  const response = await fetch('https://photon.komoot.io/reverse?' + q, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!response.ok) throw Error('無法取得門牌');
  const data = await response.json();
  const rows = nearbyAddresses(data, point);
  if (saved.size >= 32) saved.delete(saved.keys().next().value);
  saved.set(key, { data, at: Date.now() });
  return rows;
}
