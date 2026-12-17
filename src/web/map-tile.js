// 圖磚底圖直接使用 Web Mercator 空間；道路距離、地名與門牌保留實際經緯度。
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { clamp, wrap, mapY } from './map-geo.js';
import { metres, usableName } from './map-address.js';

const rad = Math.PI / 180;
const north = (y, n) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / rad;
const tileY = (lat, n) =>
  clamp(
    Math.floor((n * (1 - Math.asinh(Math.tan(clamp(lat, -85.051128, 85.051128) * rad)) / Math.PI)) / 2),
    0,
    n - 1,
  );
export function tileRange(center, lonRadius, latRadius, z) {
  const n = 2 ** z,
    x = wrap(center.lng) + 180;
  if (Math.abs(center.lat) - latRadius > 85.051128) return [];
  const rows = [];
  const top = tileY(center.lat + latRadius, n),
    bottom = tileY(center.lat - latRadius, n);
  for (
    let i = Math.floor(((x - lonRadius) * n) / 360);
    i <= Math.floor(((x + lonRadius) * n) / 360);
    i++
  ) {
    const col = (i + n) % n;
    for (let j = top; j <= bottom; j++) rows.push({ x: col, y: j, z, key: z + '/' + col + '/' + j });
  }
  return rows;
}
const landmarkRadius = 550;
export function nearbyTiles(point) {
  // 跨圖磚也要找到附近校園。高緯度的圖磚較小，超過 16 張時退一級。
  const lat = landmarkRadius / 111195;
  const lng = lat / Math.cos(point.lat * rad);
  const tiles = tileRange(point, lng, lat, 14);
  return tiles.length > 16 ? tileRange(point, lng, lat, 13) : tiles;
}
const zone = {
  park: '#d8edda',
  garden: '#d8edda',
  grass: '#deefda',
  wood: '#cde6d2',
  forest: '#cde6d2',
  farmland: '#ebeeda',
  school: '#f9edce',
  university: '#f9edce',
  education: '#f9edce',
  kindergarten: '#f9edce',
  hospital: '#fae4e2',
  stadium: '#d7ebd8',
  playground: '#d7ebd8',
  pitch: '#c5e6d4',
  industrial: '#e5e8eb',
  commercial: '#ece8e7',
};
const roadWeight = {
  motorway: 7,
  trunk: 6,
  primary: 5,
  secondary: 4,
  tertiary: 3,
  minor: 2,
  service: 1,
  path: 0,
  track: 0,
  rail: -1,
  transit: -1,
};
const types = {
  school: '學校',
  university: '學校',
  college: '學校',
  kindergarten: '學校',
  attraction: '景點',
  museum: '景點',
  park: '公園',
  library: '圖書館',
  stadium: '體育場',
  railway: '車站',
  harbor: '碼頭',
  airport: '機場',
  hospital: '醫院',
  town_hall: '機關',
  police: '警局',
  post: '郵局',
  place_of_worship: '地標',
  shop: '商店',
  grocery: '商店',
  bus: '公車站',
  restaurant: '餐廳',
  cafe: '咖啡店',
};
function placeName(p) {
  const native = usableName(p.name);
  return (
    usableName(p['name:zh-Hant']) ||
    (/[\u3400-\u9fff]/.test(native) ? native : usableName(p['name:zh'])) ||
    native
  );
}
export function decodeTile(bytes, { x, y, z }) {
  const n = 2 ** z,
    west = (x * 360) / n - 180,
    top = north(y, n);
  const layers = new VectorTile(new PbfReader(bytes)).layers;
  const shapes = new Map(),
    roads = [],
    places = [],
    numbers = [];
  function pathFor(key) {
    if (!shapes.has(key)) shapes.set(key, new Path2D());
    return shapes.get(key);
  }
  for (const layer of [
    'landcover',
    'landuse',
    'park',
    'water',
    'waterway',
    'building',
    'transportation',
    'transportation_name',
    'poi',
    'housenumber',
  ]) {
    const l = layers[layer];
    if (!l) continue;
    const extent = n * l.extent,
      side = 360 / extent;
    const coord = (p) => [p.x * side, top - north(y + p.y / l.extent, n)];
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i),
        p = f.properties,
        c = p.class;
      if (layer === 'poi' || layer === 'housenumber') {
        if (f.type !== 1) continue;
        const label = layer === 'poi' ? placeName(p) : usableName(p.housenumber);
        if (!label) continue;
        const pos = f.loadGeometry()[0]?.[0];
        if (!pos || pos.x < 0 || pos.x >= l.extent || pos.y < 0 || pos.y >= l.extent) continue;
        const [u, v] = coord(pos);
        const kind = types[c] || types[p.subclass] || '地標';
        const priority =
          kind === '學校'
            ? 0
            : ['公園', '車站', '景點', '醫院', '圖書館', '體育場'].includes(kind)
              ? 1
              : ['商店', '餐廳', '咖啡店', '公車站'].includes(kind)
                ? 4
                : 3;
        (layer === 'poi' ? places : numbers).push({
          label,
          kind,
          lng: west + u,
          lat: top - v,
          priority,
        });
        continue;
      }
      const weight = roadWeight[c] ?? 1;
      if (layer === 'transportation_name') {
        const label = placeName(p);
        if (!label || f.type !== 2 || weight < 0) continue;
        for (const line of f.loadGeometry())
          if (line.length > 1) roads.push({ label, weight, line: line.map(coord) });
        continue;
      }
      let key;
      if (layer === 'transportation') {
        if (f.type !== 2) continue;
        key = weight;
      } else if (layer === 'waterway') key = 'stream';
      else if (layer === 'water') key = '#b6dff1';
      else if (layer === 'building') key = 'building';
      else if (layer === 'park') key = zone.park;
      else key = Object.hasOwn(zone, c) ? zone[c] : null;
      if (key == null) continue;
      const path = pathFor(key);
      for (const line of f.loadGeometry()) {
        for (let j = 0; j < line.length; j++) {
          const u = line[j].x * side, v = line[j].y * side;
          if (j) path.lineTo(u, v);
          else path.moveTo(u, v);
        }
        if (f.type === 3) path.closePath();
      }
    }
  }
  return { west, top, width: 360 / n, height: 360 / n, shapes, roads, places, numbers };
}

// 量至道路線段的最短距離；門牌數字不與相鄰道路自行拼接。
export function nearestStreetItems(tiles, point) {
  // 一條街可能跨越多張圖磚。這裡整理落點附近的候選項目，地圖上實際顯示的圖層則由 drawStreetTiles 處理。
  const seen = new Map();
  function add(label, kind, distance) {
    if (seen.has(label) && seen.get(label).distance <= distance) return;
    seen.set(label, { label, kind, distance });
  }
  const k = 111195 * Math.cos(point.lat * rad);
  for (const tile of tiles) {
    for (const p of tile.places) {
      const d = metres(point, p);
      if (d <= (p.priority <= 1 ? landmarkRadius : 180)) add(p.label, p.kind, d);
    }
    const u = wrap(point.lng - tile.west),
      v = tile.top - point.lat;
    for (const r of tile.roads) {
      let best = Infinity;
      for (let i = 1; i < r.line.length; i++) {
        const a = r.line[i - 1],
          b = r.line[i];
        const x = (a[0] - u) * k,
          y = (a[1] - v) * 111195,
          dx = (b[0] - a[0]) * k,
          dy = (b[1] - a[1]) * 111195;
        const t = clamp(-(x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
        best = Math.min(best, (x + dx * t) ** 2 + (y + dy * t) ** 2);
      }
      if (best <= 300 ** 2) add(r.label, '道路', Math.sqrt(best));
    }
  }
  const sorted = [...seen.values()].sort((a, b) => a.distance - b.distance);
  const roads = sorted.filter((p) => p.kind === '道路').slice(0, 3);
  const places = sorted
    .filter((p) => p.kind !== '道路')
    .sort((a, b) => (a.kind !== '學校') - (b.kind !== '學校') || a.distance - b.distance);
  const nearby = places.filter((p) => p.kind !== '學校');
  const schools = places.filter((p) => p.kind === '學校').slice(0, 2);
  return [...roads, ...schools, ...nearby.slice(0, 4 - schools.length)];
}

function drawBase(ctx, tile, x, y, unit, detail) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  ctx.beginPath();
  ctx.rect(-0.35 / unit, -0.35 / unit, tile.width + 0.7 / unit, tile.height + 0.7 / unit);
  ctx.clip();
  ctx.fillStyle = '#f2f3f3';
  ctx.fillRect(-1, -1, 2, 2);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [key, path] of tile.shapes) {
    if (typeof key !== 'string') continue;
    if (key === 'stream') {
      ctx.strokeStyle = '#b6dff1';
      ctx.lineWidth = 2 / unit;
      ctx.stroke(path);
    } else if (key === 'building') {
      if (detail < 15.2) continue;
      ctx.fillStyle = '#e1e5e7';
      ctx.fill(path);
      ctx.lineWidth = 0.55 / unit;
      ctx.strokeStyle = '#d6dcdf';
      ctx.stroke(path);
    } else {
      ctx.fillStyle = key;
      ctx.fill(path);
    }
  }
  const multiplier = clamp(2 ** ((detail - 16) * 0.63), 0.33, 3.6);
  for (const outline of [true, false])
    for (let weight = -1; weight <= 7; weight++) {
      const path = tile.shapes.get(weight);
      if (!path || (weight === 0 && detail < 15.5)) continue;
      const w = (weight < 0 ? 2 : [1.6, 3.2, 5, 6, 7, 8, 9, 10][weight]) * multiplier;
      ctx.strokeStyle = outline ? '#cfd6da' : weight < 0 ? '#a9b6c2' : weight >= 5 ? '#ffdf9c' : '#fff';
      ctx.lineWidth = (w + (outline ? 1.25 : 0)) / unit;
      ctx.stroke(path);
    }
  ctx.restore();
}
const colors = {
  學校: '#2265aa',
  公園: '#2f835a',
  醫院: '#bc4251',
  車站: '#7954a6',
  景點: '#c76a2c',
  圖書館: '#2265aa',
};
function icon(ctx, kind) {
  ctx.fillStyle = colors[kind] || '#487d8c';
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'white';
  if (kind === '學校') {
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(0, -4);
    ctx.lineTo(6, -1);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-3, 2, 6, 2);
    ctx.fillRect(4, -1, 1, 5);
  } else if (kind === '醫院') {
    ctx.fillRect(-4, -1.2, 8, 2.4);
    ctx.fillRect(-1.2, -4, 2.4, 8);
  } else if (kind === '公園') {
    ctx.beginPath();
    ctx.arc(0, -1, 3.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1, 0, 2, 5);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// 合併可見圖磚的標籤，避免學校、地標與跨圖磚的路名互相遮蓋。
export function drawStreetTiles(ctx, tiles, geo, w, h) {
  const unit = geo.unit,
    detail = Math.log2(geo.size / 256);
  const labels = [],
    used = [],
    seen = new Set();
  for (const tile of tiles) {
    const [x, y] = geo.point(tile.west, tile.top);
    drawBase(ctx, tile, x, y, unit, detail);
    for (const p of tile.places) {
      if ((p.priority > 1 && detail < 16.5) || (p.priority === 4 && detail < 17)) continue;
      if (detail < 16.5 && p.kind === '醫院' && /診所|牙醫|藥局/.test(p.label)) continue;
      const [px, py] = geo.point(p.lng, p.lat);
      if (px < 0 || py < 0 || px > w || py > h) continue;
      labels.push({
        name: p.label,
        x: px,
        y: py,
        kind: p.kind,
        rank: [0, 2, 5, 5, 7][p.priority],
        size: p.priority === 0 ? 14 : 12,
      });
    }
    if (detail >= 17.6)
      for (const p of tile.numbers) {
        const [px, py] = geo.point(p.lng, p.lat);
        if (px > 0 && px < w && py > 0 && py < h)
          labels.push({ name: p.label, x: px, y: py, rank: 9, size: 10 });
      }
    for (const r of tile.roads) {
      if (detail < 15.5 && r.weight < 2) continue;
      let best = 0,
        anchor;
      for (let i = 1; i < r.line.length; i++) {
        const a = r.line[i - 1],
          b = r.line[i],
          dx = (b[0] - a[0]) * unit,
          dy = (mapY(tile.top - a[1]) - mapY(tile.top - b[1])) * unit;
        const ax = x + a[0] * unit,
          ay = y + (mapY(tile.top) - mapY(tile.top - a[1])) * unit;
        if (
          Math.max(ax, ax + dx) < 0 ||
          Math.max(ay, ay + dy) < 0 ||
          Math.min(ax, ax + dx) > w ||
          Math.min(ay, ay + dy) > h
        )
          continue;
        const t = clamp(((w / 2 - ax) * dx + (h / 2 - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const len = Math.hypot(dx, dy);
        if (len > best) {
          best = len;
          anchor = {
            x: ax + t * dx,
            y: ay + t * dy,
            angle: Math.atan2(dx < 0 ? -dy : dy, Math.abs(dx)),
          };
        }
      }
      if (best > 10)
        labels.push({
          ...anchor,
          name: r.label,
          size: r.weight > 2 ? 13 : 12,
          rank: r.weight >= 3 ? 1 : r.weight === 2 ? 3 : 6,
          road: true,
        });
    }
  }
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const a of labels.sort((a, b) => a.rank - b.rank)) {
    const { x, y, kind, name, size, angle = 0 } = a;
    if (seen.has(name) && a.rank !== 9) continue;
    ctx.font = (a.rank < 3 ? '600 ' : '500 ') + size + 'px "Microsoft JhengHei",system-ui,sans-serif';
    const length = ctx.measureText(name).width;
    const rx = (Math.abs(Math.cos(angle)) * length) / 2 + 9,
      ry = (Math.abs(Math.sin(angle)) * length) / 2 + 10;
    const mid = kind ? x + length / 2 + 5 : x;
    if (
      mid - rx < 0 ||
      mid + rx > w ||
      y - ry < 0 ||
      y + ry > h ||
      used.some((p) => Math.abs(mid - p.x) < rx + p.rx && Math.abs(y - p.y) < ry + p.ry)
    )
      continue;
    used.push({ x: mid, y, rx, ry });
    seen.add(name);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (kind) icon(ctx, kind);
    ctx.fillStyle = kind ? colors[kind] || '#315c69' : a.road ? '#4e606a' : '#737879';
    ctx.strokeStyle = '#ffffffed';
    ctx.lineWidth = 3.3;
    const ox = kind ? length / 2 + 12 : 0;
    ctx.strokeText(name, ox, 0);
    ctx.fillText(name, ox, 0);
    ctx.restore();
  }
  ctx.restore();
}
