// 等距圓柱投影。儲存經緯度，與視窗寬高及當時的縮放無關。
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const wrap = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;

// 邊界及地名與繪圖共用同一份座標。命中判斷只看落點，與縮放、畫布尺寸無關。
export function readPlaces(data) {
  const shapes = data.polygons.map(([local, rings, name]) => {
    let left = 180,
      right = -180,
      top = 90,
      bottom = -90;
    for (const ring of rings) {
      let x = 0,
        y = 0;
      for (let i = 0; i < ring.length; i += 2) {
        x += ring[i];
        y -= ring[i + 1];
        const a = (ring[i] = x / 10000),
          b = (ring[i + 1] = y / 10000);
        left = Math.min(left, a);
        right = Math.max(right, a);
        top = Math.min(top, b);
        bottom = Math.max(bottom, b);
      }
    }
    return { rings, local, name, left, right, top, bottom };
  });
  const names = data.labels.map(([label, x, y, level, city, short]) => ({
    label,
    lng: x / 10000,
    lat: y / 10000,
    level,
    city,
    short,
  }));
  return { shapes, names };
}

function contains(s, x, y) {
  if (x < s.left || x > s.right || y < s.top || y > s.bottom) return false;
  let inside = false;
  for (const r of s.rings)
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (
        r[i + 1] > y !== r[j + 1] > y &&
        x < r[i] + ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1])
      )
        inside = !inside;
    }
  return inside;
}

// 行政區是包含該點的面，附近城市與地標另標距離，不能拿鄰近城市冒充地址。
export function nearbyPlaces({ shapes, names }, point) {
  const { lng, lat } = point;
  const rows = [],
    seen = new Set();
  function add(label, hint) {
    if (!label || seen.has(label) || label.length > 60) return;
    rows.push({ label, hint });
    seen.add(label);
  }
  const hits = shapes.filter((s) => contains(s, lng, -lat));
  const area = hits.find((s) => s.local === 2)?.name;
  if (area) {
    const [county, town, vil, zip] = area;
    const full = (zip ? zip + ' ' : '') + '臺灣' + county + town;
    if (vil) add(full + vil, '村里');
    add(full, '鄉鎮市區');
    add('臺灣' + county, '縣市');
  }
  const country = area ? '臺灣' : hits.find((s) => s.local === 1)?.name || hits[0]?.name;
  const rad = Math.PI / 180,
    cos = Math.cos(lat * rad),
    near = [];
  for (const p of names) {
    if (!p.city || Math.abs(p.lat - lat) > 1) continue;
    if (area) {
      const [county, town, village] = area;
      if ([county, town, county + town, county + town + village].includes(p.label)) continue;
    }
    const a =
      Math.sin(((p.lat - lat) * rad) / 2) ** 2 +
      cos * Math.cos(p.lat * rad) * Math.sin((wrap(p.lng - lng) * rad) / 2) ** 2;
    const km = 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
    if (km > (p.city === 3 ? 2 : p.city === 2 ? 9 : 90)) continue;
    near.push({ p, km });
  }
  let count = 0;
  for (const { p, km } of near.sort((a, b) => a.km - b.km)) {
    if (seen.has(p.label)) continue;
    add(
      p.label,
      km < 0.1 ? '附近' : '約 ' + (km < 1 ? Math.round(km * 1000) + ' 公尺' : +km.toFixed(1) + ' 公里'),
    );
    if (++count === (area ? 2 : 3)) break;
  }
  add(country, '國家或地區');
  return rows;
}
export function projection(width, height, view) {
  const size = Math.min(width, height * 2.25) * Math.pow(2, view.zoom);
  const unit = size / 360;
  const dx = width / 2 - view.lng * unit,
    dy = height / 2 + view.lat * unit;
  return {
    unit,
    dx,
    dy,
    size,
    point(lng, lat) {
      return [width / 2 + wrap(lng - view.lng) * unit, dy - lat * unit];
    },
    location(x, y) {
      return { lng: wrap((x - dx) / unit), lat: (dy - y) / unit };
    },
  };
}

// 顯示地圖中心緯度的東西向距離，刻度固定選用 1、2、5。
export function scaleAt(lat, unit) {
  const mPerPx = (111195 * Math.cos((clamp(lat, -89.999, 89.999) * Math.PI) / 180)) / unit;
  const max = mPerPx * 92;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const meters = [5, 2, 1].find((n) => n * magnitude <= max) * magnitude;
  return {
    width: meters / mPerPx,
    text: meters >= 1000 ? meters / 1000 + ' 公里' : +meters.toPrecision(3) + ' 公尺',
  };
}
