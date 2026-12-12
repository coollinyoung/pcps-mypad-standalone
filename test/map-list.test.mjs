import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { setupBoardMap } from '../src/web/map-client.js';
import { projection, mapY, latitude } from '../src/web/map-geo.js';

test('清單展開及收合時，圖釘與地圖共用中心，換日線和高緯度可往返', () => {
  for (const inset of [0, 386]) {
    const p = projection(1440, 960, { lat: 25, lng: 179.99, zoom: 3 }, inset);
    const [x, y] = p.point(179.99, 25);
    assert.ok(Math.abs(x - (1440 + inset) / 2) < 1e-8 && Math.abs(y - 480) < 1e-8);
    for (const lat of [-90, -85, -33, 0, 25.0116, 84, 89.99, 90]) {
      const point = p.location(...p.point(-179.99, lat));
      assert.ok(Math.abs(point.lat - lat) < 1e-8);
      assert.ok(Math.abs(point.lng + 179.99) < 1e-8);
      assert.ok(Math.abs(latitude(mapY(lat)) - lat) < 1e-8);
    }
    assert.ok(Math.abs(mapY(85.05112878) - 180) < 1e-6);
  }
});

test('地圖左側保留原分組，未定位圖釘不會寫入座標，換版面還原標題與按鈕', async t => {
  const win = new Window({ width: 1440, height: 900 });
  const doc = win.document;
  Object.assign(globalThis, {
    window: win, document: doc, ResizeObserver: win.ResizeObserver,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  });
  win.HTMLCanvasElement.prototype.getContext = () => ({});
  win.HTMLElement.prototype.scrollIntoView = () => {};
  doc.body.innerHTML = '<section class="hero"><div class="hero-copy">走讀新北</div></section>' +
    '<main><section class="column"></section><section class="column"></section></main>' +
    '<button id="newPostButton">新增貼文</button>';
  const board = doc.querySelector('main');
  const map = setupBoardMap();
  t.after(() => {
    map.detach(true);
    return win.happyDOM.abort();
  });
  const pin = { label: '板橋', lat: 25, lng: 121.45, color: 'purple' };
  const entries = [pin, pin, null].map((mapPin, i) => {
    const post = Object.freeze({ id: String(i), title: '任務' + i, mapPin, status: 'published' });
    const card = doc.createElement('article');
    card.innerHTML = '<h3>' + post.title + '</h3>';
    board.children[i === 2 ? 1 : 0].append(card);
    return { post, card };
  });
  const calls = [];
  map.mount(board, entries, (...args) => calls.push(args));
  const panel = board.querySelector('.map-sections');
  assert.equal(panel.hidden, false);
  assert.equal(panel.querySelector('.hero-copy').textContent, '走讀新北');
  assert.equal(panel.querySelectorAll('.column:first-of-type .map-post-row').length, 2);
  assert.equal(panel.querySelectorAll('.map-post-row').length, 3);
  assert.equal(board.querySelectorAll('.map-loose-pin').length, 1);
  const current = () => board.querySelector('.map-bubble h3')?.textContent;
  panel.querySelectorAll('.map-post-row')[1].click();
  assert.equal(current(), '任務1');
  assert.equal(panel.querySelector('[aria-expanded="true"]').textContent, '板橋任務1');
  board.querySelector('.map-loose-pin').click();
  assert.equal(current(), '任務2');
  assert.equal(board.querySelector('.map-bubble .map-location'), null);
  assert.equal(entries[2].post.mapPin, null);
  board.querySelector('.map-sections-toggle').click();
  assert.equal(panel.hidden, true);
  map.openSections();
  assert.equal(panel.hidden, false);
  map.newPost('share');
  board.querySelector('.map-skip').click();
  assert.deepEqual(calls, [[undefined, 'share']]);
  map.detach(true);
  board.replaceChildren();
  assert.equal(doc.querySelector('.hero .hero-copy').textContent, '走讀新北');
  assert.equal(doc.querySelectorAll('body > #newPostButton').length, 1);
});
