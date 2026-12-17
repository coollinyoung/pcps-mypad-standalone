import { decodeTile, drawStreetTiles, nearbyTiles, nearestStreetItems, tileRange } from './map-tile.js';
import { lookupAddresses } from './map-address.js';

const source = 'https://tiles.openfreemap.org/planet';
const cache = new Map();
let catalog,
  catalogAt = 0;
function keep(key, tile) {
  cache.delete(key);
  cache.set(key, tile);
  if (cache.size > 28) cache.delete(cache.keys().next().value);
}

async function template(signal) {
  if (catalog && Date.now() - catalogAt < 3600000) return catalog;
  const response = await fetch(source, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw Error('圖資目錄無法載入');
  const pattern = (await response.json())?.tiles?.[0];
  if (
    typeof pattern !== 'string' ||
    !/^https:\/\/tiles\.openfreemap\.org\/planet\/[A-Za-z0-9_-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(
      pattern,
    )
  )
    throw Error('圖資來源不符');
  catalog = pattern;
  catalogAt = Date.now();
  return catalog;
}

async function readTile(pattern, request, signal) {
  const url = pattern.replace('{z}/{x}/{y}', request.key);
  const res = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!res.ok) {
    if (res.status === 404) catalog = null;
    throw Error('無法載入街道');
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 5000000 || signal.aborted) throw Error('圖磚無法使用');
  return decodeTile(bytes, request);
}

function viewTiles(geo, w, h) {
  const center = geo.location(w / 2, h / 2);
  const level = Math.log2(geo.size / 512);
  if (level < 11.45 || Math.abs(center.lat) > 85.05) return [];
  // 接近極區或超寬螢幕降低圖磚層級，限制同時載入及繪製的資料量。
  for (let z = Math.min(14, Math.floor(level)); z >= 9; z--) {
    const list = tileRange(center, w / 2 / geo.unit, h / 2 / geo.unit, z);
    if (list.length <= 18) return list;
  }
  return [];
}

const pref = 'mypad:street-layer';
const listeners = new Set();
function enabledByDefault() {
  try {
    return localStorage.getItem(pref) !== 'off';
  } catch {
    return true;
  }
}

// 檢視區與圖釘共用圖磚。平移結束才載入，過期請求不可改寫新氣泡或新視野。
export function createStreets({ requestDraw, status, credit, toggle, closePoint }) {
  let enabled = enabledByDefault(),
    closed = false,
    waiting,
    job,
    asked = '',
    visible = [],
    local = [],
    successes = new Map(),
    notice,
    cancelLookup;
  const failures = new Set();
  function abort() {
    clearTimeout(waiting);
    job?.abort();
    job = null;
  }
  function loaded(list) {
    return list.map((t) => successes.get(t.key) || cache.get(t.key)).filter(Boolean);
  }
  function report() {
    const tiles = loaded(visible);
    const error = visible.some((t) => failures.has(t.key));
    credit.hidden = !enabled || (!visible.length && !local.length);
    status.hidden = !visible.length || tiles.length === visible.length;
    status.textContent = error ? '街道圖未完整載入 · 重試' : '載入街道圖…';
    status.disabled = !error;
    if (notice) {
      const items = loaded(local);
      const ready = items.length === local.length;
      const failed = local.some((t) => failures.has(t.key));
      if ((ready || failed) && (notice.count !== items.length || notice.failed !== failed)) {
        notice.count = items.length;
        notice.failed = failed;
        notice.callback(nearestStreetItems(items, notice.point), failed);
      }
    }
  }
  async function load(todo, controller) {
    const signal = controller.signal;
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const url = await template(signal);
      const queue = todo.slice();
      async function worker() {
        while (queue.length && !signal.aborted) {
          const t = queue.shift();
          try {
            const tile = await readTile(url, t, signal);
            if (job !== controller || signal.aborted) return;
            keep(t.key, tile);
            successes.set(t.key, tile);
            requestDraw();
          } catch {
            if (job !== controller || signal.aborted) return;
            failures.add(t.key);
          }
          report();
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
    } catch {
      // 無法取得目錄時保留內建底圖，由下方統一處理重試提示。
    } finally {
      clearTimeout(timeout);
      if (job === controller && !closed) {
        for (const t of todo) if (!successes.has(t.key)) failures.add(t.key);
        report();
      }
    }
  }
  function reconcile(force = false) {
    // 落點附近與畫面可見範圍可能涵蓋同一張圖磚。合併需求後才取消舊批次並補抓缺漏，
    // 平移期間沿用成功結果，失敗項目留到明確要求重試時再查。
    const wanted = new Map([...local, ...visible].map((t) => [t.key, t]));
    const key = [...wanted.keys()].join('|');
    if (closed || (!force && key === asked)) return;
    abort();
    asked = key;
    const todo = [],
      next = new Map();
    if (force) failures.clear();
    for (const [id, t] of wanted) {
      const tile = successes.get(id) || cache.get(id);
      if (tile) next.set(id, tile);
      else if (!failures.has(id)) todo.push(t);
    }
    successes = next;
    report();
    if (todo.length)
      waiting = setTimeout(() => {
        job = new AbortController();
        void load(todo, job);
      }, 180);
  }
  function clearPoint() {
    cancelLookup?.();
    cancelLookup = null;
    local = [];
    notice = null;
    reconcile();
    report();
  }
  function reflect() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = enabled
      ? '放大後自動載入 OpenFreeMap 街道圖，點此切換為離線地圖'
      : '開啟線上街道、學校與地標';
  }
  reflect();
  function updatePreference(value) {
    enabled = value;
    if (notice) closePoint();
    reflect();
    visible = [];
    failures.clear();
    clearPoint();
    requestDraw();
  }
  listeners.add(updatePreference);
  toggle.onclick = () => {
    const value = !enabled;
    try {
      localStorage.setItem(pref, value ? 'on' : 'off');
    } catch {}
    for (const update of listeners) update(value);
  };
  status.onclick = () => reconcile(true);
  return {
    get enabled() {
      return enabled;
    },
    paint(ctx, geo, w, h) {
      visible = enabled ? viewTiles(geo, w, h) : [];
      reconcile();
      if (visible.length) drawStreetTiles(ctx, loaded(visible), geo, w, h);
    },
    nearby(point, callback) {
      if (!enabled || closed || Math.abs(point.lat) > 85.05) return;
      local = nearbyTiles(point);
      notice = { callback, point };
      reconcile();
      report();
    },
    addresses(point, callback) {
      // 移動到下一個點要同時中止請求並停用舊回呼，否則前一次較慢的回應可能蓋掉新位置的門牌。
      if (!enabled || closed || !notice) return;
      cancelLookup?.();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7500);
      let active = true;
      cancelLookup = () => {
        active = false;
        clearTimeout(timeout);
        controller.abort();
      };
      lookupAddresses(point, controller.signal)
        .then((items) => {
          if (active) callback(items);
        })
        .catch((e) => {
          if (active)
            callback(
              null,
              e.message === '請稍候再查詢門牌。' ? e.message : '暫時無法查詢門牌，請稍後再試。',
            );
        })
        .finally(() => clearTimeout(timeout));
    },
    retry() {
      reconcile(true);
    },
    clearPoint,
    destroy() {
      listeners.delete(updatePreference);
      closed = true;
      cancelLookup?.();
      abort();
      notice = null;
      successes.clear();
    },
  };
}
