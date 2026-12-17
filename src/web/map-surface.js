import { unzlibSync, strFromU8 } from 'fflate';
import atlasBytes from './map-atlas.js';
import { pinColors } from './map-pin.js';
import { createStreets } from './map-streets.js';
import tileLicenses from './map-licenses.js';
import { clamp, latitude, mapY, worldSize, projection, scaleAt, wrap, readPlaces, nearbyPlaces } from './map-geo.js';

let cached;
function atlas() {
  if (cached) return cached;
  const data = JSON.parse(
    strFromU8(unzlibSync(Uint8Array.from(atob(atlasBytes), (c) => c.charCodeAt(0)))),
  );
  cached = readPlaces(data);
  return cached;
}

function shapePath(s) {
  if (s.path) return s.path;
  const path = new Path2D();
  for (const ring of s.rings) {
    for (let i = 0; i < ring.length; i += 2) {
      if (i === 0) path.moveTo(ring[i], mapY(ring[i + 1]));
      else path.lineTo(ring[i], mapY(ring[i + 1]));
    }
    path.closePath();
  }
  s.path = path;
  return path;
}

function draw(ctx, w, h, geo, zoom, neutral) {
  const { unit, dx, dy, size } = geo;
  const { shapes, names } = atlas();
  const top = -geo.location(0, 0).lat, bottom = -geo.location(0, h).lat;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.fillStyle = neutral ? '#f8f8f8' : '#f7f6eb';
  // 寬螢幕在換日線接續繪圖，不為重複的陸地複製貼文或資料。
  for (let origin = dx - Math.round(dx / size) * size; origin < w + size / 2; origin += size) {
    if (origin + size / 2 < 0 || origin - size / 2 > w) continue;
    ctx.save();
    ctx.translate(origin, dy);
    ctx.scale(unit, unit);
    ctx.lineJoin = 'round';
    for (const s of shapes) {
      if (s.local === 2 && unit < 1150) break;
      if (
        s.left * unit + origin > w ||
        s.right * unit + origin < 0 ||
        s.top > bottom ||
        s.bottom < top
      )
        continue;
      if ((s.right - s.left) * unit < 0.35 && (s.bottom - s.top) * unit < 0.35) continue;
      if (s.local === 2) {
        ctx.strokeStyle = '#bed0c9';
        ctx.lineWidth = 0.52 / unit;
        ctx.stroke(shapePath(s));
        continue;
      }
      ctx.strokeStyle = neutral ? '#e4e4e4' : s.local ? '#a9bbb1' : '#a2b8b1';
      ctx.lineWidth = (s.local ? 0.7 : 0.88) / unit;
      ctx.fill(shapePath(s), 'evenodd');
      ctx.stroke(s.path);
    }
    ctx.restore();
  }
  const occupied = [];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  function labelAt(label, lng, lat, city, sea = false) {
    const [left, y] = geo.point(lng, lat);
    if (y < 8 || y > h - 8) return;
    for (let x = left - Math.floor(left / size) * size; x < w; x += size)
      drawLabel(label, x, y, city, sea);
  }
  function drawLabel(label, x, y, city, sea) {
    const font = sea ? 13 : city ? 12 : zoom > 1 ? 15 : 13;
    const cy = y + (city ? 11 : 0),
      rw = (label.length * font) / 2 + 5;
    if (
      x < rw ||
      x + rw > w ||
      occupied.some((b) => Math.abs(x - b.x) < rw + b.rw && Math.abs(cy - b.cy) < 21)
    )
      return;
    occupied.push({ x, cy, rw });
    ctx.font = (city || sea ? '500 ' : '650 ') + font + 'px "Microsoft JhengHei",system-ui,sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = neutral ? (sea ? '#cdcdcd' : '#fafafad9') : sea ? '#cde5ed' : '#fffff2e6';
    ctx.fillStyle = neutral ? (sea ? '#747474' : '#575757') : sea ? '#487d97' : city ? '#485d63' : '#374f54';
    if (city) {
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();
    }
    ctx.strokeText(label, x, cy);
    ctx.fillText(label, x, cy);
  }
  if (zoom < 3)
    for (const args of [
      ['太 平 洋', -144, 6],
      ['大 西 洋', -33, 12],
      ['印 度 洋', 77, -19],
      ['北 冰 洋', 70, 80],
    ])
      labelAt(...args, false, true);
  const detail = zoom + Math.log2(Math.max(360, geo.size / 2 ** zoom) / 950) + 1.15;
  for (const place of names) {
    if (place.level > detail) break;
    if (!place.city && zoom >= 6) continue;
    labelAt(place.short || place.label, place.lng, place.lat, place.city);
  }
  ctx.restore();
}

export function make(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = text;
  return el;
}
export function button(cls, label, fn) {
  const el = make('button', cls, label);
  el.type = 'button';
  el.onclick = fn;
  return el;
}
export function pinIcon(color) {
  const el = make('span', 'map-drop');
  el.style.setProperty('--pin', pinColors[color][1]);
  el.setAttribute('aria-hidden', 'true');
  return el;
}
export const coords = (p) => p.lat.toFixed(4) + '°, ' + p.lng.toFixed(4) + '°';
const initial = { lat: 8, lng: 0, zoom: 0 };

// 看板及編輯器共用投影與手勢。遠端街道圖可關閉，裝置本身不需要定位。
export function createMap({
  view = { ...initial },
  markers = [],
  onPoint,
  onSelect,
  reveal,
  editing = false,
  selected = null,
}) {
  const root = make('div', 'map-surface');
  const canvas = make('canvas', 'map-canvas'),
    layer = make('div', 'map-markers');
  canvas.tabIndex = 0;
  canvas.setAttribute(
    'aria-label',
    '世界地圖，方向鍵平移，加減鍵縮放' + (onPoint ? '，Enter 選取中心' : ''),
  );
  const scale = make('div', 'map-scale'),
    toolbar = make('div', 'map-toolbar');
  const search = make('input', 'map-search');
  search.type = 'search';
  search.placeholder = '搜尋地名、村里';
  search.autocomplete = 'off';
  search.setAttribute('aria-label', '搜尋中文地名');
  const results = make('div', 'map-results');
  results.hidden = true;
  const zoomBar = make('div', 'map-zoom'),
    range = make('input', 'map-range');
  range.type = 'range';
  range.min = '0';
  range.max = '18';
  range.step = '0.05';
  range.setAttribute('aria-label', '地圖縮放');
  const minus = button('', '−', () => zoomTo(view.zoom - 1)),
    plus = button('', '＋', () => zoomTo(view.zoom + 1));
  minus.setAttribute('aria-label', '縮小地圖');
  plus.setAttribute('aria-label', '放大地圖');
  zoomBar.append(minus, range, plus);
  toolbar.append(
    search,
    results,
    button('map-shortcut', '臺灣', () =>
      focus(
        { lat: 23.75, lng: 120.95 },
        Math.log2((Math.min((h * 0.73) / 4.45, (w - inset) / 4.5) * 360) / worldSize(w - inset, h)),
      ),
    ),
    button('map-shortcut', '世界', () => focus(initial, 0)),
  );
  const credit = make('details', 'map-credit');
  credit.append(
    make('summary', '', '圖資來源'),
    make(
      'div',
      '',
      'Natural Earth · 內政部 / 內政部國土測繪中心（政府資料開放授權條款第 1 版） · 郵遞區號 © 2016 Donma (MIT)',
    ),
  );
  credit.append(
    make(
      'small',
      '',
      '本專案採用 MIT 授權。\n\n版權所有 (c) 2016 Donma\n\n茲授權任何取得本軟體及相關文件副本之人，得不受限制地使用本軟體，包括但不限於使用、複製、修改、合併、出版、散布、再授權及販售本軟體之副本，並允許接受本軟體之人為上述行為，但須符合下列條件：\n\n上述版權聲明及本授權聲明，應包含於本軟體之所有副本或重要部分中。\n\n本軟體係依現況提供，不附任何明示或默示之保證，包括但不限於適售性、特定用途適用性及不侵權之保證。在任何情況下，無論係因契約行為、侵權行為或其他原因所生之任何請求、損害或其他責任，著作權人或版權所有人均不負任何責任，即使該等責任係因本軟體或本軟體之使用或其他交易而起。',
    ),
  );
  credit.append(make('small', '', tileLicenses));
  const streetToggle = button('map-street-toggle', '街道');
  streetToggle.setAttribute('aria-label', '線上街道圖');
  toolbar.append(streetToggle);
  const attribution = make('div', 'map-attribution');
  for (const [text, url] of [
    ['OpenFreeMap', 'https://openfreemap.org/'],
    ['© OpenMapTiles', 'https://openmaptiles.org/'],
    ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  ]) {
    const link = make('a', '', text);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer noopener';
    attribution.append(link);
  }
  const status = button('map-tile-status', '');
  attribution.hidden = status.hidden = true;
  const streets = createStreets({
    toggle: streetToggle,
    status,
    credit: attribution,
    requestDraw: schedule,
    closePoint: dismiss,
  });
  root.append(canvas, layer, toolbar, scale, zoomBar, credit, attribution, status);
  const center = make('span', 'map-center', '＋');
  center.title = '選取地圖中心';
  center.setAttribute('aria-label', center.title);
  center.tabIndex = -1;
  if (editing) root.append(center);
  let inset = 0,
    w = 0,
    h = 0,
    geo,
    frame = 0,
    dirty = true;
  const ctx = canvas.getContext('2d');
  const drawn = [];
  function pins() {
    const groups = [];
    for (const m of markers) {
      const [x, y] = geo.point(m.pin.lng, m.pin.lat);
      if (x < -10 || x > w + 10 || y < 0 || y > h + 30) continue;
      let group = groups.find((g) => Math.abs(g.x - x) < 24 && Math.abs(g.y - y) < 32);
      if (!group) {
        group = { x, y, list: [] };
        groups.push(group);
      }
      group.list.push(m);
    }
    while (drawn.length > groups.length) drawn.pop().remove();
    groups.forEach(({ list }, idx) => {
      const active = list.findIndex((m) => m.id === selected),
        m = list[Math.max(0, active)];
      const [x, y] = geo.point(m.pin.lng, m.pin.lat);
      let b = drawn[idx];
      if (!b) {
        b = button('map-marker', '');
        drawn.push(b);
        layer.append(b);
        if (editing) b.tabIndex = -1;
      }
      b.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
      const title =
        m.title +
        (m.pin.label ? ' · ' + m.pin.label : '') +
        (list.length > 1 ? '，共 ' + list.length + ' 篇，點選切換' : '');
      b.title = title;
      b.setAttribute('aria-label', title);
      b.setAttribute('aria-pressed', String(active >= 0));
      b.replaceChildren(pinIcon(m.pin.color));
      if (list.length > 1) b.append(make('span', 'map-count', String(list.length)));
      b.onclick = () => {
        if (editing) return;
        endPlacement();
        onSelect?.(list[(active + 1) % list.length].id);
      };
    });
  }
  function render() {
    frame = 0;
    if (w <= inset || !h || !geo) return;
    if (dirty) {
      draw(ctx, w, h, geo, view.zoom, !editing);
      streets.paint(ctx, geo, w, h);
      const ruler = scaleAt(view.lat, geo.unit);
      scale.replaceChildren(make('span', '', ruler.text));
      scale.style.width = ruler.width + 'px';
      scale.title = '地圖中心緯度的東西向比例尺';
      range.value = String(view.zoom);
      minus.disabled = view.zoom <= 0;
      plus.disabled = view.zoom >= Number(range.max);
      dirty = false;
    }
    pins();
    positionBubble();
  }
  function schedule(redraw = true) {
    if (redraw && w > inset && h) {
      view.lng = wrap(view.lng);
      view.lat = clamp(view.lat, -89.9, 89.9);
      geo = projection(w, h, view, inset);
      dirty = true;
    }
    if (!frame) frame = requestAnimationFrame(render);
  }
  const observer = new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (target) fit = true;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (reveal && w > inset && h) {
      const [x, y] = projection(w, h, view, inset).point(reveal.lng, reveal.lat);
      if (x < inset + 20 || x > w - 20 || y < 100 || y > h - 80) focus(reveal);
      reveal = null;
    }
    schedule();
  });
  observer.observe(canvas);
  function focus(place, zoom = view.zoom) {
    if (!reveal) dismiss();
    Object.assign(view, { lng: place.lng, lat: place.lat, zoom: clamp(zoom, 0, Number(range.max)) });
    results.hidden = true;
    search.value = place.label || '';
    schedule();
  }
  function zoomTo(z, x = (w + inset) / 2, y = h / 2) {
    // 先記下指標下方的地點，改變倍率後再補償中心點。緯度必須在投影座標中求差，否則越靠近兩極偏移越大。
    if (!geo) return;
    const before = geo.location(x, y);
    view.zoom = clamp(z, 0, Number(range.max));
    const after = projection(w, h, view, inset).location(x, y);
    view.lng += before.lng - after.lng;
    view.lat = latitude(mapY(view.lat) + mapY(before.lat) - mapY(after.lat));
    schedule();
  }
  range.oninput = () => zoomTo(Number(range.value));
  function pick(x, y) {
    if (!onPoint || !geo) return;
    const { lat, lng } = geo.location(x, y);
    if (Math.abs(lat) > 90 || x < inset) return;
    offer({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
  }
  // 以落點作為氣泡錨點。第一次顯示時只挪動視野，保留原始座標和縮放。
  const bubble = make('section', 'map-bubble'),
    body = make('div', 'map-bubble-body');
  const pointer = make('div', 'map-bubble-stem');
  const close = button('map-bubble-close', '×', () => dismiss(true));
  close.setAttribute('aria-label', '關閉地圖資訊');
  bubble.hidden = pointer.hidden = true;
  bubble.setAttribute('role', 'dialog');
  bubble.append(body, close);
  root.append(pointer, bubble);
  let target,
    onDismiss,
    fit = false,
    placing = false,
    sectionId,
    dropColor = 'coral';
  const bubbleObserver = new ResizeObserver(() => {
    if (target) {
      fit = true;
      schedule(false);
    }
  });
  function positionBubble() {
    // 有座標的圖釘可直接投影，浮動清單中的項目則以元素邊界換算畫布位置。後者捲出清單時要關閉彈窗。
    if (!target || !geo || !w || !h) return;
    const floating = target instanceof HTMLElement;
    let [x, y] = floating ? [0, 0] : geo.point(target.lng, target.lat);
    if (floating) {
      const rect = target.getBoundingClientRect();
      const frame = canvas.getBoundingClientRect();
      x = rect.left + rect.width / 2 - frame.left;
      y = rect.bottom - frame.top;
      const strip = target.parentElement.getBoundingClientRect();
      if (x < strip.left - frame.left || x > strip.right - frame.left) return dismiss();
    }
    const width = bubble.offsetWidth,
      height = bubble.offsetHeight;
    if (fit && height && !floating) {
      fit = false;
      const tx = clamp(x, inset + width / 2 + 10, w - width / 2 - 10);
      const topGap = editing ? 10 : Math.min(111, Math.max(56, h - height - 145));
      const ty = clamp(y, Math.min(h - 80, height + 54 + topGap), h - 80);
      if (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) {
        view.lng -= (tx - x) / geo.unit;
        view.lat = latitude(mapY(view.lat) + (ty - y) / geo.unit);
        schedule();
        [x, y] = geo.point(target.lng, target.lat);
      }
    }
    if (x < inset || x > w || y < 0 || y > h + 30) {
      dismiss();
      return;
    }
    if (!pin.hidden) pin.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
    // 世界全圖或高緯度可能沒有足夠空間平移。縮短可捲動區，讓圖釘仍可再次點擊。
    const above = y >= height + 60 || y - 60 >= h - y - 20;
    const room = above ? y - (editing ? 60 : 110) : h - y - 20;
    bubble.style.setProperty('--pin-room', Math.max(60, Math.floor(room)) + 'px');
    const shown = bubble.offsetHeight;
    const top = clamp(above ? y - shown - 54 : y + 14, editing ? 6 : 56, h - shown - 6);
    const left = clamp(x - width / 2, inset + 6, w - width - 6);
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
    pointer.style.left = clamp(x, left + 18, left + width - 18) + 'px';
    pointer.style.top = (above ? top + shown : top) + 'px';
  }
  function dismiss(refocus = false) {
    if (!target) return;
    streets.clearPoint();
    target = null;
    const cb = onDismiss;
    onDismiss = null;
    bubble.hidden = pointer.hidden = pin.hidden = true;
    bubbleObserver.disconnect();
    bubble.style.removeProperty('--pin-room');
    body.replaceChildren();
    cb?.();
    if (refocus) (layer.querySelector('[aria-pressed=true]') || canvas).focus({ preventScroll: true });
  }
  function show(place, content, title, done) {
    dismiss();
    target = place;
    onDismiss = done;
    fit = true;
    body.replaceChildren(content);
    bubbleObserver.observe(content);
    bubble.setAttribute('aria-label', title);
    bubble.hidden = pointer.hidden = false;
    body.scrollTop = 0;
    schedule(false);
  }
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (target) dismiss(true);
    else if (placing) endPlacement();
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  const pin = button('map-marker map-temporary', '');
  pin.setAttribute('aria-label', '拖曳調整圖釘位置');
  pin.hidden = true;
  const drag = button('map-drag', ''),
    prompt = make('div', 'map-place-actions');
  function setColor(c) {
    dropColor = c;
    pin.replaceChildren(pinIcon(c));
    drag.replaceChildren(pinIcon(c), make('span', '', '拖曳圖釘到地圖上'));
  }
  setColor(dropColor);
  function endPlacement() {
    placing = false;
    sectionId = undefined;
    prompt.hidden = true;
    root.classList.remove('is-placing');
    results.hidden = true;
    dismiss();
  }
  function startPlacement(section) {
    if (!onPoint) return;
    dismiss();
    sectionId = section;
    placing = true;
    root.classList.add('is-placing');
    prompt.hidden = false;
    search.focus({ preventScroll: true });
  }
  prompt.hidden = true;
  prompt.append(
    make('strong', '', '選擇位置'),
    button('map-skip', '暫時略過', () => {
      const section = sectionId;
      endPlacement();
      onPoint(undefined, section);
    }),
    button('map-cancel', '取消', endPlacement),
  );
  if (onPoint) {
    root.append(pin, drag);
    if (!editing) root.append(prompt);
  }
  function offer(point) {
    if (!onPoint) return;
    const choices = nearbyPlaces(atlas(), point);
    const content = make('div', 'map-places');
    content.append(make('strong', 'map-question', '您在標記什麼？'));
    const { lat, lng } = point;
    const selectLabel = (label) => {
      // 候選地名只決定標籤，圖釘保留原始落點。結束放置前先取出目標欄位，供後續新增貼文使用。
      const section = sectionId;
      endPlacement();
      onPoint({ lat, lng, label, color: dropColor }, section);
    };
    if (!editing) {
      const colors = make('div', 'map-place-colors');
      for (const [color, [name]] of Object.entries(pinColors)) {
        const swatch = button('map-swatch', '', () => {
          setColor(color);
          for (const b of colors.children) b.setAttribute('aria-pressed', String(b === swatch));
        });
        swatch.setAttribute('aria-label', name + '圖釘');
        swatch.setAttribute('aria-pressed', String(color === dropColor));
        swatch.append(pinIcon(color));
        colors.append(swatch);
      }
      content.append(colors);
    }
    const extra = make('div', 'map-street-options');
    const useStreets = streets.enabled && Math.abs(lat) <= 85.05;
    if (useStreets) content.append(extra);
    if (!choices.length)
      content.append(make('small', 'map-no-place', '附近沒有收錄的地名，可使用座標或自訂名稱。'));
    for (const { label, hint } of choices) {
      const item = button('map-place', '', () => selectLabel(label));
      item.append(make('span', '', label), make('small', '', hint));
      content.append(item);
    }
    const coord = button('map-place map-use-coords', '', () => selectLabel(''));
    coord.append(make('span', '', coords(point)), make('small', '', '使用座標'));
    content.append(coord);
    const custom = make('div', 'map-custom');
    const name = make('input', '');
    name.placeholder = '自訂地點名稱';
    name.maxLength = 60;
    name.setAttribute('aria-label', name.placeholder);
    const apply = button('', '使用', () => {
      if (name.value.trim()) selectLabel(name.value.trim());
      else name.focus();
    });
    name.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        apply.click();
      }
    };
    custom.append(name, apply);
    content.append(custom);
    show({ lat, lng }, content, '選擇附近地名');
    if (useStreets) offerStreetItems(extra, { lat, lng }, selectLabel);
    pin.hidden = false;
    if (editing) {
      const label = point.label || choices[0]?.label || '';
      onPoint({ lat, lng, label, color: dropColor });
    }
    (extra.querySelector('button') || content.querySelector('button.map-place')).focus({
      preventScroll: true,
    });
  }
  function offerStreetItems(container, point, choose) {
    const bar = make('div', 'map-address-bar');
    const addressList = make('div', 'map-address-list');
    const streetList = make('div', 'map-street-list');
    const query = button('map-request-address', '查附近門牌', () => {
      query.disabled = true;
      query.textContent = '查詢中…';
      addressList.replaceChildren();
      streets.addresses(point, (items, error) => {
        query.disabled = false;
        query.textContent = '查附近門牌';
        if (items?.length) {
          addressList.replaceChildren(...items.map(row));
          query.hidden = true;
          bar.replaceChildren(make('small', '', '附近門牌 · Photon / OpenStreetMap'));
        } else {
          addressList.replaceChildren(
            make('small', 'map-no-place', error || '附近沒有收錄完整門牌，可選路名或自訂地址。'),
          );
        }
      });
    });
    function row({ label, kind, distance }) {
      const item = button('map-place', '', () => choose(label));
      item.dataset.kind = kind;
      item.append(
        make('span', '', label),
        make('small', '', kind + ' · 約 ' + Math.max(1, Math.round(distance)) + ' 公尺'),
      );
      return item;
    }
    bar.append(query, make('small', '', '按下才傳送約略座標給 Photon'));
    addressList.setAttribute('aria-live', 'polite');
    streetList.append(make('small', 'map-no-place', '載入附近道路與地標…'));
    container.append(bar, addressList, streetList);
    streets.nearby(point, (items, failed) => {
      streetList.replaceChildren(...items.map(row));
      if (failed)
        streetList.append(
          button('map-street-retry', '街道資料未完整載入 · 重試', () => streets.retry()),
        );
      else if (!items.length)
        streetList.append(make('small', 'map-no-place', '此處沒有收錄附近街道與地標。'));
    });
  }
  function draggable(handle) {
    // 只追蹤按下圖釘的那根手指。拖曳中的影像是暫時預覽，取消手勢時必須清掉它和對應的指標編號。
    let id, ghost, start;
    const clear = () => {
      ghost?.remove();
      ghost = undefined;
      id = undefined;
    };
    handle.onpointerdown = (e) => {
      if (e.button !== 0 || id !== undefined || !geo) return;
      id = e.pointerId;
      start = [e.clientX, e.clientY];
      handle.setPointerCapture(id);
    };
    handle.onpointermove = (e) => {
      if (e.pointerId !== id) return;
      if (!ghost && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 4) return;
      if (!ghost) {
        ghost = make('div', 'map-ghost');
        ghost.append(pinIcon(dropColor));
        root.append(ghost);
      }
      const rect = canvas.getBoundingClientRect();
      ghost.style.left = e.clientX - rect.left + 'px';
      ghost.style.top = e.clientY - rect.top + 'px';
    };
    handle.onpointerup = (e) => {
      if (e.pointerId !== id) return;
      const rect = canvas.getBoundingClientRect(),
        x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      const moved = !!ghost;
      clear();
      if (moved) {
        if (x >= 0 && x <= w && y >= 0 && y <= h) pick(x, y);
      } else if (handle === drag) {
        if (editing) search.focus({ preventScroll: true });
        else startPlacement();
      }
    };
    handle.onlostpointercapture = handle.onpointercancel = (e) => {
      if (e.pointerId === id) clear();
    };
    handle.onclick = (e) => {
      if (e.detail === 0 && geo) {
        if (handle === pin && target) offer(target);
        else pick((w + inset) / 2, h / 2);
      }
    };
  }
  draggable(drag);
  draggable(pin);

  function find() {
    const q = search.value
      .trim()
      .replaceAll('台', '臺')
      .replace(/^(?:\d{3}\s*)?臺灣(?=.)/, '');
    results.replaceChildren();
    results.hidden = !q;
    if (!q) return;
    const matches = atlas()
      .names.filter((p) => p.label.includes(q))
      .sort((a, b) => a.label.length - b.label.length)
      .slice(0, 7);
    for (const p of matches) {
      const b = button('map-result', p.label, () => {
        search.value = p.label;
        const base = Math.log2(256 / worldSize(w - inset, h));
        focus(
          p,
          p.city === 3
            ? 16.2 + base
            : p.city === 2
              ? 13.4 + base
              : p.city
                ? 8
                : p.label === '臺灣'
                  ? 5
                  : 3,
        );
        if (editing || placing) offer(p);
        canvas.focus({ preventScroll: true });
      });
      b.append(make('small', '', coords(p)));
      results.append(b);
    }
    if (!matches.length) results.append(make('span', 'map-none', '查無地名，請在地圖上點選'));
  }
  search.oninput = find;
  search.onfocus = find;
  search.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      results.querySelector('button')?.click();
    }
    if (e.key === 'Escape' && !results.hidden) {
      e.preventDefault();
      results.hidden = true;
    }
  };
  toolbar.onfocusout = (e) => {
    if (!toolbar.contains(e.relatedTarget)) results.hidden = true;
  };
  canvas.onkeydown = (e) => {
    if (!geo) return;
    if (e.key === 'Enter') pick((w + inset) / 2, h / 2);
    else if (['+', '=', '-'].includes(e.key)) zoomTo(view.zoom + (e.key === '-' ? -1 : 1));
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      view.lng += (((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')) * 50) / geo.unit;
      view.lat = latitude(mapY(view.lat) + ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')) * 50 / geo.unit);
      schedule();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomTo(view.zoom - clamp(e.deltaY * (e.deltaMode ? 0.06 : 0.003), -1, 1), e.offsetX, e.offsetY);
    },
    { passive: false },
  );
  const pointers = new Map();
  let moved = false,
    start;
  function gesture() {
    const [a, b] = pointers.values();
    return !b ? a : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || !geo) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    moved = pointers.size > 1;
    start = gesture();
  };
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = gesture();
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    const cur = gesture();
    if (!moved && Math.hypot(cur.x - start.x, cur.y - start.y) <= 5) return;
    moved = true;
    view.lng -= (cur.x - prev.x) / geo.unit;
    view.lat = latitude(mapY(view.lat) + (cur.y - prev.y) / geo.unit);
    schedule();
    if (prev.dist && cur.dist) zoomTo(view.zoom + Math.log2(cur.dist / prev.dist), cur.x, cur.y);
  };
  canvas.onpointerup = (e) => {
    if (pointers.delete(e.pointerId) && !moved) {
      if (target && pin.hidden) dismiss();
      else pick(e.offsetX, e.offsetY);
    }
  };
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
  };
  return {
    root,
    view,
    focus,
    inset(value) {
      if (value === inset) return;
      inset = value;
      if (target) fit = true;
      schedule();
    },
    reposition() {
      if (target instanceof HTMLElement) schedule(false);
    },
    select(id) {
      selected = id;
      schedule(false);
    },
    show,
    dismiss,
    startPlacement,
    endPlacement,
    setColor,
    preview(pin) {
      if (pin) setColor(pin.color);
      markers = pin ? [{ pin, id: 'preview', title: '已選地點' }] : [];
      schedule(false);
    },
    destroy() {
      streets.destroy();
      bubbleObserver.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
