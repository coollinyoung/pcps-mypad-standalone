import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import * as C from '../src/web/bundle.js';
import { shareSnapshot } from '../src/web/share-data.js';
import { inflateSync } from 'node:zlib';
import atlas from '../src/web/map-atlas.js';
import { readPlaces, nearbyPlaces, projection, scaleAt } from '../src/web/map-geo.js';
import { validMapPin } from '../src/web/map-pin.js';

const id = () => randomBytes(32).toString('hex');
const owner = { sub: 't', email: 't@example.test', name: '教師' };
const student = { sub: 's', email: 's@example.test', name: '學生' };
const now = '2026-12-13T00:00:00.000Z';
const point = { lat: 25.011, lng: 121.459, label: '板橋區', color: 'purple' };
const draft = () => ({
  operationId: id(),
  sectionId: 'share',
  title: '校園散步',
  body: '',
  mapPin: { ...point },
});

test('map pin is post content, including duplicate locations, permissions and edit retries', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, student, now);
  const first = draft();
  const p = C.submitPost(b, owner, first, now).post;
  assert.equal(C.submitPost(b, owner, first, now).changed, false);
  assert.throws(() => C.submitPost(b, owner, { ...first, mapPin: { ...point, color: 'blue' } }, now), {
    code: 'OPERATION_CONFLICT',
  });
  const second = C.submitPost(b, student, draft(), now).post;
  assert.deepEqual(second.mapPin, point);
  assert.equal(C.publicBoard(b, student).posts.filter((x) => x.mapPin?.label === '板橋區').length, 2);
  const edit = {
    ...draft(),
    postId: p.id,
    baseRevision: 1,
    mapPin: { ...point, color: 'blue', lng: 120 },
  };
  assert.throws(() => C.updatePost(b, student, edit, now));
  C.updatePost(b, owner, edit, now);
  assert.deepEqual(p.mapPin, edit.mapPin);
  assert.equal(C.updatePost(b, owner, edit, now).changed, false);
  assert.throws(() => C.updatePost(b, owner, { ...edit, mapPin: point }, now), {
    code: 'OPERATION_CONFLICT',
  });
  C.updatePost(
    b,
    owner,
    { ...edit, operationId: id(), baseRevision: 2, body: '舊版編輯', mapPin: undefined },
    now,
  );
  assert.deepEqual(p.mapPin, edit.mapPin);
  C.updatePost(
    b,
    owner,
    { ...edit, operationId: id(), baseRevision: 3, body: '移除地點', mapPin: null },
    now,
  );
  assert.equal(p.mapPin, null);
  assert.deepEqual(second.mapPin, point);
});

test('invalid coordinates, labels and colors cannot reach a board or imported course', () => {
  const b = C.createBoard(owner, now);
  for (const bad of [
    { lat: -90.1 },
    { lat: NaN },
    { lng: Infinity },
    { lng: '120' },
    { lng: 181 },
    { label: 'a'.repeat(61) },
    { color: 'transparent' },
    { color: 'constructor' },
    { url: 'extra' },
    { color: [] },
  ]) {
    const mapPin = { ...point, ...bad };
    assert.equal(validMapPin(mapPin), false);
    assert.throws(() => C.submitPost(b, owner, { ...draft(), mapPin }, now), { code: 'INVALID_INPUT' });
  }
  assert.equal(b.posts.length, 0);
  C.submitPost(b, owner, draft(), now);
  const manifest = C.courseSnapshot(b, owner).manifest;
  assert.deepEqual(C.buildCourseBoard(manifest, b, owner, id(), '匯入', now).posts[0].mapPin, point);
  manifest.posts[0].mapPin.lng = 999;
  assert.throws(() => C.buildCourseBoard(manifest, b, owner, id(), '無效位置', now));
  const copy = C.cloneTeachingBoard(
    b,
    owner,
    { operationId: id(), baseVersion: b.version, title: '副本' },
    now,
  );
  assert.deepEqual(copy.posts[0].mapPin, point);
});

test('scheduled pins stay private until the post is visible', () => {
  const b = C.createBoard(owner, now);
  C.joinBoard(b, student, now);
  C.submitPost(b, owner, { ...draft(), displayWindow: { startAt: '2099-01-01T00:00:00.000Z' } }, now);
  assert.deepEqual(C.publicBoard(b, owner).posts[0].mapPin, point);
  for (const view of [
    C.publicBoard(b, student),
    C.publicStudentBoard(b, owner),
    shareSnapshot(C.publicBoard(b, owner)),
  ])
    assert.ok(!JSON.stringify(view).includes('板橋區'));
});

test('projection stays reversible across the date line and scale follows zoom and latitude', () => {
  for (const zoom of [0, 3.5, 10]) {
    const p = projection(932, 600, { lat: 25, lng: 179, zoom });
    for (const lng of [121.45, 179.98, -179.98, 0]) {
      const saved = p.location(...p.point(lng, 24.5));
      assert.ok(Math.abs(saved.lng - lng) < 1e-7 && Math.abs(saved.lat - 24.5) < 1e-7);
    }
  }
  assert.equal(scaleAt(60, 10).text, scaleAt(0, 20).text);
  assert.notEqual(scaleAt(0, 5).text, scaleAt(0, 50).text);
});

// 使用已封裝圖資，確保三版即使沒有網路，搜尋與反查仍使用相同的界線。
const places = readPlaces(JSON.parse(inflateSync(Buffer.from(atlas, 'base64'))));
test('臺灣落點列出由村里到縣市的選項，而且選名稱不影響座標', () => {
  const p = Object.freeze({ lat: 25.133199, lng: 121.473957 });
  const rows = nearbyPlaces(places, p).map((r) => r.label);
  assert.deepEqual(rows.slice(0, 3), [
    '112 臺灣臺北市北投區一德里',
    '112 臺灣臺北市北投區',
    '臺灣臺北市',
  ]);
  assert.equal(new Set(rows).size, rows.length);
  assert.ok(!rows.includes('臺北市'), '不能把所在縣市重複顯示為附近的另一個地點');
  const h = places.names.find((x) => x.label === '新北市板橋區黃石里');
  assert.equal(nearbyPlaces(places, h)[0].label, '220 臺灣新北市板橋區黃石里');
  assert.ok(nearbyPlaces(places, h).some(r => r.label.endsWith('里') && r.hint.startsWith('約 ')));
  assert.equal(places.names.filter((p) => p.city === 2).length, 368);
  for (const zoom of [1, 7, 12, 15]) {
    const geo = projection(390, 585, { lat: 25.1, lng: 121.47, zoom });
    const loc = geo.location(...geo.point(p.lng, p.lat));
    assert.deepEqual(
      nearbyPlaces(places, loc).map((r) => r.label),
      rows,
    );
  }
});
test('國界、鄰近城市、遠洋和國際換日線', () => {
  const paris = nearbyPlaces(places, { lng: 2.35, lat: 48.85 });
  assert.equal(paris[0].label, '巴黎');
  assert.ok(paris.some((p) => p.label === '法國'));
  assert.deepEqual(nearbyPlaces(places, { lat: 0, lng: -140 }), []);
  const data = { shapes: [], names: [{ label: '對岸', city: 1, lng: 179.98, lat: 9.5 }] };
  assert.equal(nearbyPlaces(data, { lat: 9.5, lng: -179.98 })[0].label, '對岸');
});
test('行政區多邊形內的洞不會被反查當作陸地', () => {
  const data = readPlaces({
    labels: [],
    polygons: [
      [
        0,
        [
          [0, 0, 40000, 0, 0, 40000, -40000, 0, 0, -40000],
          [10000, 10000, 20000, 0, 0, 20000, -20000, 0, 0, -20000],
        ],
        '環形區域',
      ],
    ],
  });
  assert.deepEqual(nearbyPlaces(data, { lng: 2, lat: 2 }), []);
  assert.equal(nearbyPlaces(data, { lng: 0.8, lat: 0.9 })[0].label, '環形區域');
});
