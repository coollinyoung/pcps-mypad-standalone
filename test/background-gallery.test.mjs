import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as C from '../src/web/bundle.js';
import { shareSnapshot } from '../src/web/share-data.js';
import {
  BACKGROUND_CATEGORIES, BACKGROUND_PRESETS, normalizeBackgroundTheme, backgroundStyle,
  backgroundName, backgroundHeadingStyle,
} from '../src/web/backgrounds.js';

test('all background choices survive saving, student reload and display sharing by ID alone', () => {
  const teacher = { sub: 't', email: 't@example.test', name: '教師' };
  const pupil = { sub: 's', email: 's@example.test', name: '學生' };
  const now = '2026-12-12T00:00:00.000Z';
  const b = C.createBoard(teacher, now);
  C.joinBoard(b, pupil, now);
  assert.deepEqual(BACKGROUND_CATEGORIES.map(c => c.id), ['solid', 'gradient', 'texture', 'photo', 'art', 'upload']);
  const minimum = { solid: 42, gradient: 18, texture: 18, photo: 20, art: 12 };
  for (const [type, count] of Object.entries(minimum)) {
    const group = BACKGROUND_PRESETS[type];
    assert.ok(group.length >= count);
    assert.equal(new Set(group.map(p => p.id ?? p.color)).size, group.length);
    for (const p of group) {
      const theme = type === 'solid' ? { type, color: p.color } : { type, preset: p.id };
      assert.deepEqual(normalizeBackgroundTheme(theme), theme);
      assert.ok(backgroundName(theme).startsWith(p.name));
      const input = {
        title: b.title, description: b.description, backgroundId: null,
        baseRevision: b.appearanceRevision || 1, operationId: randomBytes(32).toString('hex'),
        backgroundTheme: theme,
      };
      assert.throws(() => C.setBoardAppearance(b, pupil, input), { code: 'FORBIDDEN' });
      C.setBoardAppearance(b, teacher, input);
      const board = C.publicBoard(JSON.parse(JSON.stringify(b)), pupil);
      assert.deepEqual(board.appearance.theme, theme);
      assert.equal(board.appearance.background, null);
      assert.deepEqual(shareSnapshot(board).appearance.theme, theme);
    }
  }
  assert.deepEqual(b.assets ?? [], []);
});

test('built-in photos have local JPEGs and credits, original photos stay available', () => {
  const folder = new URL('../src/web/assets/backgrounds/', import.meta.url);
  const credits = readFileSync(new URL('CREDITS.txt', folder), 'utf8');
  for (const p of BACKGROUND_PRESETS.photo) {
    const jpeg = readFileSync(new URL(p.id + '.jpg', folder));
    assert.equal(jpeg.readUInt16BE(0), 0xffd8);
    assert.ok(credits.includes(p.id + '.jpg') && credits.includes(p.author));
    assert.ok(credits.includes(p.source.slice(-11)));
  }
  for (const preset of ['forest-coast', 'island-sunset', 'alpine-lake']) {
    assert.ok(normalizeBackgroundTheme({ type: 'photo', preset }));
  }
  const ink = preset => backgroundHeadingStyle({ type: 'photo', preset })['--board-heading-color'];
  assert.notEqual(ink('snow-pine'), ink('polar-lights'));
});

test('illustrations are local and only accept known preset IDs', () => {
  for (const { id } of BACKGROUND_PRESETS.art) {
    const style = backgroundStyle({ type: 'art', preset: id, image: 'url(https://example.test)' });
    assert.match(style.backgroundImage, /^url\("data:image\/svg\+xml,/);
    assert.doesNotMatch(decodeURIComponent(style.backgroundImage), /<script|<image|example\.test|href=/i);
  }
  for (const preset of ['bad', '__proto__', 'constructor', 'url(https://example.test)', '<svg/>']) {
    assert.equal(normalizeBackgroundTheme({ type: 'art', preset }), null);
    assert.equal(backgroundStyle({ type: 'art', preset }).backgroundImage, '');
  }
});
