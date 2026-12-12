import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAddress, nearbyAddresses, lookupAddresses } from '../src/web/map-address.js';
import { nearbyTiles, nearestStreetItems, tileRange } from '../src/web/map-tile.js';
import { createStreets } from '../src/web/map-streets.js';

const point = { lat: 25.011603, lng: 121.457202 };
const tw = {
  countrycode: 'TW',
  city: '新北市',
  district: '板橋區',
  street: '文化路一段',
  housenumber: '23',
};
const place = (properties, lat = 25.0115, lng = 121.4573) => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [lng, lat] },
});

test('門牌不跨兩筆資料拼接，不重複號字，過遠、空白及不完整的資料不列入', () => {
  const features = [
    place({ ...tw, housenumber: '' }),
    place({ ...tw, street: null }),
    place(tw),
    place({ ...tw, housenumber: '23號' }),
    place({ ...tw, housenumber: '3之1號' }, 25.0119),
    place({ ...tw, housenumber: '56' }, 25.04),
    place({ ...tw, housenumber: '5' }, 90.1),
    place({ ...tw, housenumber: '7' }, 25, '121.4'),
    null,
  ];
  const items = nearbyAddresses({ features }, point);
  assert.deepEqual(
    items.map((x) => x.label),
    ['新北市板橋區文化路一段23號', '新北市板橋區文化路一段3之1號'],
  );
  assert.ok(items[0].distance < items[1].distance);
  assert.equal(
    formatAddress({ street: 'Rue des Écoles', housenumber: '1', city: 'Paris' }),
    '1 Rue des Écoles Paris',
  );
  assert.equal(formatAddress({ ...tw, street: 'bad\nname' }), '');
  assert.deepEqual(nearbyAddresses({ features: [] }, point), []);
  assert.throws(() => nearbyAddresses({}, point));
});
test('圖磚涵蓋黃石里，在換日線跟兩極不會請求超出範圍的圖磚', () => {
  assert.equal(tileRange(point, 0, 0, 14)[0].key, '14/13719/7015');
  const edge = tileRange({ lat: 0, lng: 179.999 }, 0.005, 0.005, 14);
  assert.deepEqual(new Set(edge.map((t) => t.x)), new Set([0, 16383]));
  assert.deepEqual(tileRange({ lat: 89, lng: 0 }, 0.1, 0.1, 14), []);
});
test('校園在相鄰圖磚，距離超過 300 公尺但在 550 公尺內仍可選取', () => {
  const center = { lat: 25, lng: -0.004 };
  const school = { lat: 25, lng: 0.001, label: '小學', priority: 0, kind: '學校' };
  const key = tileRange(school, 0, 0, 14)[0].key;
  assert.notEqual(key, tileRange(center, 0, 0, 14)[0].key);
  assert.ok(nearbyTiles(center).some((t) => t.key === key));
  const [nearest] = nearestStreetItems([{ places: [school], roads: [], west: 0, top: 25 }], center);
  assert.ok(nearest.distance > 300 && nearest.distance < 550);
  assert.ok(nearbyTiles({ lat: 85, lng: 0 }).length <= 16);
});
test('依道路線段與學校地標距離挑選，圖上只有號碼時不會捏造門牌', () => {
  const tile = {
    west: 121.45,
    top: 25.02,
    roads: [
      {
        label: '文化路一段',
        line: [
          [0, 0.0084],
          [0.02, 0.0084],
        ],
      },
      {
        label: '文化路一段',
        line: [
          [0, 0.0085],
          [0.02, 0.0085],
        ],
      },
      {
        label: '遠路',
        line: [
          [0, 0.025],
          [0.025, 0.03],
        ],
      },
    ],
    places: [
      { label: '板橋國小', kind: '學校', lat: 25.0116, lng: 121.4573, priority: 0 },
      { label: '市立公園', kind: '公園', lat: 25.012, lng: 121.4573, priority: 1 },
    ],
    numbers: [{ label: '23號', lat: point.lat, lng: point.lng }],
  };
  const rows = nearestStreetItems([tile], point);
  assert.deepEqual(
    rows.map((x) => x.label),
    ['文化路一段', '板橋國小', '市立公園'],
  );
  assert.ok(rows[0].distance < 1);
});
test('只傳四位小數座標，略過 cookie、來源網址，重複查詢使用快取', async (t) => {
  const call = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, 'https://photon.komoot.io');
    assert.equal(u.searchParams.get('lat'), '25.0116');
    assert.equal(u.searchParams.get('lon'), '121.4572');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    return Response.json({ features: [place(tw)] });
  });
  assert.equal((await lookupAddresses(point))[0].label, '新北市板橋區文化路一段23號');
  await lookupAddresses(point);
  assert.equal(call.mock.calls.length, 1);
});
test('關閉街道層後，檢視與選點均不載入外部資料', async (t) => {
  const call = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('unexpected network');
  });
  const toggle = { setAttribute() {} };
  const s = createStreets({ requestDraw() {}, closePoint() {}, status: {}, credit: {}, toggle });
  try {
    if (s.enabled) toggle.onclick();
    s.paint(null, null, 450, 550);
    s.nearby(point, () => assert.fail('unexpected suggestion'));
    s.addresses(point, () => assert.fail('unexpected request'));
    await new Promise((r) => setTimeout(r, 230));
    assert.equal(call.mock.calls.length, 0);
  } finally {
    s.destroy();
  }
});
