import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import express from 'express';
import { createRequire } from 'node:module';
import { maintenanceGate } from '../src/server/maintenance.mjs';
const require = createRequire(import.meta.url);
const { OnlineUpdate, verifyManifest, newer, request } = require('../src/desktop/online-update.cjs');
const { snapshot, digest } = require('../src/desktop/update-backup.cjs');
const keys = crypto.generateKeyPairSync('ed25519'), bytes = Buffer.from('isolated signed installer fixture');
const info = { schema: 1, product: 'pcps-mypad-standalone', arch: 'x64', version: '1.0.18', bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), url: 'https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v1.0.18/MyPad-PCPS-Setup-1.0.18-x64.exe' };
function signed(value = info) { const payload = JSON.stringify(value); return { payload, signature: crypto.sign(null, Buffer.from(payload), keys.privateKey).toString('base64') }; }
function temp(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mypad-update-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
test('signed release accepts only the correct product, stable newer version and fixed repository asset', () => {
  assert.deepEqual(verifyManifest(signed(), keys.publicKey, '1.0.17'), info);
  assert.equal(verifyManifest(signed(), keys.publicKey, '1.0.18'), null);
  assert.equal(verifyManifest(signed(), keys.publicKey, '1.0.19'), null);
  assert.equal(newer('1.0.19-rc.1', '1.0.18'), false);
  for (const mutation of [{ product: 'other' }, { arch: 'arm64' }, { bytes: 1e12 }, { url: 'https://evil.test/setup.exe' }, { version: '1.0.19-rc.1' }]) assert.throws(() => verifyManifest(signed({ ...info, ...mutation }), keys.publicKey, '1.0.17'));
});
test('tampered manifest and a different signing key are rejected', () => {
  const envelope = signed(); envelope.payload += ' ';
  assert.throws(() => verifyManifest(envelope, keys.publicKey, '1.0.17'), /簽章/);
  assert.throws(() => verifyManifest(signed(), crypto.generateKeyPairSync('ed25519').publicKey, '1.0.17'), /簽章/);
});
test('redirects cannot escape HTTPS release infrastructure', async () => {
  for (const location of ['http://github.com/a', 'https://evil.test/a', 'https://github.com:444/a', 'https://user@github.com/a']) await assert.rejects(request(info.url, async () => new Response('', { status: 302, headers: { location } })), /來源/);
});
test('download validates size and hash; tampering after download is caught again before installation', async t => {
  const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey,
    fetcher: async url => new Response(url.endsWith('.json') ? JSON.stringify(signed()) : bytes) });
  assert.equal((await updater.check()).phase, 'available');
  assert.equal((await updater.download()).phase, 'ready');
  assert.equal(fs.readFileSync(updater.installer()).toString(), bytes.toString());
  fs.writeFileSync(updater.file, 'tampered'); assert.throws(() => updater.installer(), /校驗/);
});
test('truncation, excess data, wrong hash and network errors never produce an installable update', async t => {
  for (const body of [bytes.subarray(0, 5), Buffer.concat([bytes, bytes]), Buffer.alloc(bytes.length)]) {
    const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey,
      fetcher: async url => new Response(url.endsWith('.json') ? JSON.stringify(signed()) : body) });
    await updater.check(); await assert.rejects(updater.download()); assert.throws(() => updater.installer());
  }
  const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey, fetcher: async () => { throw Error('offline'); } });
  await assert.rejects(updater.check(), /offline/); assert.equal(updater.status.phase, 'error'); assert.throws(() => updater.installer());
});

test('slow installer body uses a longer deadline than the small version manifest', async t => {
  const budgets = [], timeout = AbortSignal.timeout.bind(AbortSignal);
  // 縮短測試時鐘：舊兩分鐘上限相當於 20ms，新三十分鐘相當於 1000ms。
  t.mock.method(AbortSignal, 'timeout', milliseconds => { budgets.push(milliseconds); return timeout(milliseconds === 120000 ? 20 : 1000); });
  const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey,
    fetcher: async (url, options) => {
      if (url.endsWith('.json')) return new Response(JSON.stringify(signed()));
      return new Response(new ReadableStream({ start(controller) {
        const timer = setTimeout(() => { controller.enqueue(bytes); controller.close(); options.signal.removeEventListener('abort', abort); }, 60);
        function abort() { clearTimeout(timer); controller.error(options.signal.reason); }
        options.signal.addEventListener('abort', abort, { once: true });
      } }));
    } });
  await updater.check(); assert.equal((await updater.download()).phase, 'ready');
  assert.deepEqual(budgets, [120000, 1800000]);
  assert.equal(fs.readFileSync(updater.installer()).toString(), bytes.toString());
});

test('interrupted installer stream cannot become an installable file', async t => {
  const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey,
    fetcher: async url => url.endsWith('.json') ? new Response(JSON.stringify(signed())) : new Response(new ReadableStream({ start(controller) {
      controller.enqueue(bytes.subarray(0, 3)); setTimeout(() => controller.error(new DOMException('timeout', 'TimeoutError')), 10);
    } })) });
  await updater.check(); await assert.rejects(updater.download(), /timeout/);
  assert.equal(updater.status.phase, 'error'); assert.throws(() => updater.installer());
});
test('update snapshot preserves credentials, database and TLS bytes without recursively copying snapshots', t => {
  const directory = temp(t);
  for (const name of ['data/mypad.sqlite', 'data/files/material.bin', 'tls/authority.json', 'Local State', 'tls-key.pem']) {
    const file = path.join(directory, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, 'private test bytes:' + name);
  }
  const first = snapshot(directory, '1.0.17'), second = snapshot(directory, '1.0.18');
  assert.notEqual(first.directory, second.directory);
  const manifest = JSON.parse(fs.readFileSync(path.join(second.directory, 'COMPLETE.json')));
  assert.equal(manifest.files.length, 5);
  for (const f of manifest.files) { assert.equal(digest(path.join(directory, f.path)), f.sha256); assert.equal(digest(path.join(second.directory, f.path)), f.sha256); }
});
test('snapshot rejects junction escape and does not modify the source', t => {
  const root = temp(t), directory = path.join(root, 'MyPad Test'), outside = path.join(root, 'outside');
  fs.mkdirSync(directory); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'keep'), 'keep');
  fs.symlinkSync(outside, path.join(directory, 'data'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => snapshot(directory, '1.0.17'), /連結/); assert.equal(fs.readFileSync(path.join(outside, 'keep'), 'utf8'), 'keep');
});

test('disk write failure stops the download and closes the incomplete file', async t => {
  let closed = false;
  t.mock.method(fs.promises, 'open', async () => ({
    write: async () => { throw Object.assign(Error('disk full'), { code: 'ENOSPC' }); },
    close: async () => { closed = true; },
  }));
  const updater = new OnlineUpdate({ directory: temp(t), current: '1.0.17', key: keys.publicKey,
    fetcher: async url => new Response(url.endsWith('.json') ? JSON.stringify(signed()) : bytes) });
  await updater.check(); await assert.rejects(updater.download(), /disk full/);
  assert.equal(closed, true); assert.equal(updater.status.phase, 'error'); assert.throws(() => updater.installer());
});

test('failed backup never receives a completion marker and leaves original bytes intact', t => {
  const directory = temp(t); fs.mkdirSync(path.join(directory, 'data')); const file = path.join(directory, 'data/original'); fs.writeFileSync(file, 'keep');
  t.mock.method(fs, 'copyFileSync', () => { throw Object.assign(Error('disk full'), { code: 'ENOSPC' }); });
  assert.throws(() => snapshot(directory, '1.0.17'), /disk full/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'keep');
  for (const folder of fs.readdirSync(path.join(directory, 'update-backups'))) assert.equal(fs.existsSync(path.join(directory, 'update-backups', folder, 'COMPLETE.json')), false);
});

test('an aborted browser connection does not allow update to interrupt its asynchronous write', async t => {
  const app = express(), gate = maintenanceGate(app); let finish, saved = false;
  app.post('/write', async (_req, res) => { await new Promise(r => { finish = r; }); saved = true; res.end(); });
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const controller = new AbortController();
  const pending = fetch('http://127.0.0.1:' + server.address().port + '/write', { method: 'POST', signal: controller.signal }).catch(() => null);
  while (!finish) await new Promise(r => setTimeout(r, 5));
  controller.abort(); await pending;
  let drained = false; const drain = gate.drain().then(() => { drained = true; });
  await new Promise(r => setTimeout(r, 70)); assert.equal(drained, false); assert.equal(saved, false);
  finish(); await drain; assert.equal(saved, true);
});
test('maintenance waits for existing writes, blocks new requests and resumes after timeout', async t => {
  const app = express(); let busy = false, finish;
  const gate = maintenanceGate(app, () => busy);
  app.post('/write', async (_req, res) => { await new Promise(r => { finish = r; }); res.json({ saved: true }); });
  app.get('/read', (_req, res) => res.send('ok'));
  const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = 'http://127.0.0.1:' + server.address().port;
  const write = fetch(url + '/write', { method: 'POST' });
  while (!finish) await new Promise(r => setTimeout(r, 5));
  let drained = false; const drain = gate.drain().then(() => { drained = true; });
  assert.equal((await fetch(url + '/read')).status, 503); assert.equal(drained, false);
  finish(); assert.deepEqual(await (await write).json(), { saved: true }); await drain;
  gate.resume(); assert.equal((await fetch(url + '/read')).status, 200);
  busy = true; await assert.rejects(gate.drain(20), /未完成/);
  assert.equal((await fetch(url + '/read')).status, 200);
});
