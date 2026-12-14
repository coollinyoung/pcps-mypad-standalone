import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('desktop version shown on screen matches the installed version and package lock', () => {
  const metadata = file => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
  const { version, releaseLabel } = metadata('package.json');
  const lock = metadata('package-lock.json');
  assert.equal(releaseLabel, version);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
});
