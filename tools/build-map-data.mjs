/**
 * 從 Natural Earth 與內政部村里界建立繁中離線底圖。來源與授權見 docs/MAP.md。
 * https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * node tools/build-map-data.mjs <下載的 geojson 目錄> <map-atlas.js 的路徑>
 */
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

const [, , dir, target] = process.argv;
function features(name) {
  return JSON.parse(fs.readFileSync(path.join(dir, name + '.geojson'), 'utf8')).features;
}
const short = {
  TWN: '臺灣',
  KOR: '南韓',
  PRK: '北韓',
  CHN: '中國',
  AUS: '澳洲',
  RUS: '俄羅斯',
  GBR: '英國',
  USA: '美國',
  VNM: '越南',
  NZL: '紐西蘭',
  CZE: '捷克',
  ARE: '阿拉伯聯合大公國',
  NLD: '荷蘭',
  IDN: '印尼',
  THA: '泰國',
  PHL: '菲律賓',
};
const polygons = [],
  labels = [];
const round = (n) => Math.round(n * 10000);
function geometry(g, level, name) {
  for (const polygon of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    const rings = polygon.map((ring) => {
      const deltas = [];
      let x = 0,
        y = 0;
      for (const [lng, lat] of ring) {
        const a = round(lng),
          b = round(lat);
        if (!deltas.length || a !== x || b !== y) deltas.push(a - x, b - y);
        x = a;
        y = b;
      }
      return deltas;
    });
    polygons.push([level, rings, name]);
  }
}
for (const { geometry: g, properties: p } of features('ne_50m_admin_0_countries')) {
  const name = short[p.ADM0_A3] || p.NAME_ZHT || p.NAME_ZH;
  if (name)
    labels.push([
      name,
      round(p.LABEL_X),
      round(p.LABEL_Y),
      p.ADM0_A3 === 'TWN' ? 0 : Math.max(0, p.LABELRANK - 2),
      0,
    ]);
  if (p.ADM0_A3 !== 'TWN') geometry(g, 0, name);
}
for (const { geometry: g, properties: p } of features('ne_10m_admin_1_states_provinces')) {
  if (p.adm0_a3 === 'TWN') geometry(g, 1, '臺灣');
}
for (const { geometry: g, properties: p } of features('ne_10m_populated_places')) {
  const name = p.NAME_ZHT;
  if (!name || !/[\u3400-\u9fff]/u.test(name)) continue;
  const [x, y] = g.coordinates;
  labels.push([name.replaceAll('台', '臺'), round(x), round(y), Math.max(2, p.SCALERANK), 1]);
}
for (const [name, x, y] of [
  ['板橋區', 121.459, 25.011],
  ['淡水區', 121.444, 25.168],
  ['新店區', 121.54, 24.967],
  ['三峽區', 121.37, 24.934],
  ['淡水河', 121.47, 25.12],
  ['澎湖', 119.58, 23.57],
  ['金門', 118.32, 24.43],
  ['馬祖', 119.94, 26.16],
  ['阿里山', 120.81, 23.51],
  ['玉山', 120.957, 23.47],
  ['日月潭', 120.92, 23.86],
  ['墾丁', 120.798, 21.944],
  ['蘭嶼', 121.55, 22.05],
  ['綠島', 121.49, 22.66],
]) {
  labels.push([name, round(x), round(y), 5, 1]);
}
// 只讀取 pdmaptw 2.7.0 內兩段 JSON，不執行下載的程式。使用原經緯度，保留離島位置與共用邊界。
const [, geometryLine, metaLine] = fs
  .readFileSync(path.join(dir, 'package/village.map.js'), 'utf8')
  .split(/\r?\n/);
const topo = JSON.parse(geometryLine.split(',meta:')[0]);
const meta = JSON.parse(metaLine.trim().slice(0, -3));
if (meta.source.file !== 'VILLAGE_NLSC_1150817') throw Error('請核對村里資料版本與授權');
const tw = (s) => s.replaceAll('台', '臺');
const zips = new Map(
  JSON.parse(fs.readFileSync(path.join(dir, 'towns.json'), 'utf8')).flatMap((city) =>
    city.AreaList.map((a) => [tw(city.CityName + a.AreaName), a.ZipCode]),
  ),
);
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let x = 0,
    y = 0;
  return arc.map(([a, b]) => [(x += a) * scale[0] + translate[0], (y += b) * scale[1] + translate[1]]);
});
// 在最大面的橫截線上取內點，避免凹形里或外島的搜尋結果落在海上。
function interior(rings) {
  // 行政區形狀可能凹陷或帶有孔洞，外框中心不一定落在區內。取數條水平線與邊界的交點，從區內線段估計標籤位置。
  const ys = rings[0].map((p) => p[1]);
  const min = Math.min(...ys),
    max = Math.max(...ys);
  let best = 0,
    point;
  for (const f of [0.5, 0.3, 0.7, 0.1, 0.9]) {
    const y = min + (max - min) * f,
      hits = [];
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1],
          [c, d] = ring[i];
        if (b > y !== d > y) hits.push(a + ((y - b) * (c - a)) / (d - b));
      }
    hits.sort((a, b) => a - b);
    for (let j = 1; j < hits.length; j += 2) {
      const width = hits[j] - hits[j - 1];
      if (width > best) {
        best = width;
        point = [(hits[j] + hits[j - 1]) / 2, y];
      }
    }
  }
  return { area: best * (max - min), point };
}
const towns = new Map();
for (const g of topo.objects.pdmaptw.geometries) {
  const [county, town, village] = ['c', 't', 'v'].map((k) => tw(meta.name[g.properties[k]] || ''));
  const key = county + town;
  if (!county || !town) continue;
  const parts = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  let biggest = 0,
    center;
  for (const part of parts) {
    const rings = part.map((ring) =>
      ring.flatMap((idx, i) => {
        const arc = idx < 0 ? arcs[~idx].slice().reverse() : arcs[idx];
        return i ? arc.slice(1) : arc;
      }),
    );
    const { area, point } = interior(rings);
    if (area > biggest) {
      biggest = area;
      center = point;
    }
    geometry({ type: 'Polygon', coordinates: rings }, 2, [county, town, village, zips.get(key) || '']);
  }
  if (!center || !village) continue;
  labels.push([key + village, ...center.map(round), 11, 3, village]);
  if (!towns.has(key)) towns.set(key, []);
  towns.get(key).push([...center, town]);
}
for (const [key, points] of towns) {
  const mean = (i) => points.reduce((sum, p) => sum + p[i], 0) / points.length;
  const x = mean(0),
    y = mean(1);
  const dist = ([a, b]) => (a - x) ** 2 + (b - y) ** 2;
  const [lng, lat, name] = points.sort((p, q) => dist(p) - dist(q))[0];
  labels.push([key, round(lng), round(lat), 8, 2, name]);
}
console.log(
  'towns',
  towns.size,
  'villages',
  labels.filter((p) => p[4] === 3).length,
  'missing zips',
  [...towns.keys()].filter((k) => !zips.has(k)),
);
labels.sort((a, b) => a[3] - b[3] || a[4] - b[4]);
const data = deflateSync(JSON.stringify({ polygons, labels }), { level: 9 }).toString('base64');
fs.writeFileSync(
  target,
  '// Natural Earth · 內政部 / 內政部國土測繪中心 (政府資料開放授權條款第 1 版) · Donma MIT · docs/MAP.md\nexport default ' +
    JSON.stringify(data) +
    ';\n',
);
console.log({ polygons: polygons.length, labels: labels.length, bytes: data.length });
