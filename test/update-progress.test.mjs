import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { Window } from 'happy-dom';
const { OnlineUpdate } = createRequire(import.meta.url)('../src/desktop/online-update.cjs');
const keys = crypto.generateKeyPairSync('ed25519'), bytes = Buffer.alloc(100, 73);
const info = { schema: 1, product: 'pcps-mypad-standalone', arch: 'x64', version: '9.0.0', bytes: bytes.length,
  sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  url: 'https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v9.0.0/MyPad-PCPS-Setup-9.0.0-x64.exe' };
const payload = JSON.stringify(info), envelope = { payload, signature: crypto.sign(null, Buffer.from(payload), keys.privateKey).toString('base64') };
function directory(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mypad-progress-'));
  t.after(() => {
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}
const chunks = () => new Response(new ReadableStream({ start(c) { c.enqueue(bytes.subarray(0, 98)); c.enqueue(bytes.subarray(98)); c.close(); } }));

test('a throttled last chunk still emits verifying and a final verified 100 percent', async t => {
  const events = [];
  t.mock.method(Date, 'now', () => 1000);
  const updater = new OnlineUpdate({ directory: directory(t), current: '1.0.0', key: keys.publicKey,
    progress: value => events.push(value), fetcher: async url => url.endsWith('.json') ? Response.json(envelope) : chunks() });
  await updater.check(); await updater.download();
  assert.equal(events.filter(x => x.phase === 'downloading').at(-1).percent, 98);
  assert.equal(events.at(-2).phase, 'verifying');
  assert.equal(events.at(-1).phase, 'ready'); assert.equal(events.at(-1).percent, 100);
  assert.ok(events.filter(x => x.phase !== 'ready').every(x => x.percent !== 100));
  assert.deepEqual(fs.readFileSync(updater.installer()), bytes);
});

for (const percent of [98, 99]) test(`real HTTP body stalled at ${percent}% stops safely and can retry without checking again`, async t => {
  let retry = false;
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Length': bytes.length });
    if (retry) res.end(bytes); else res.write(bytes.subarray(0, percent));
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const root = directory(t), events = [];
  const updater = new OnlineUpdate({ directory: root, current: '1.0.0', key: keys.publicKey, idleTimeoutMs: 100,
    progress: value => events.push(value), fetcher: async (url, options) => url.endsWith('.json') ? Response.json(envelope) : fetch('http://127.0.0.1:' + server.address().port, options) });
  await updater.check(); await assert.rejects(updater.download(), /暫停過久/);
  assert.ok(events.some(x => x.phase === 'downloading' && x.percent === percent));
  assert.equal(updater.status.phase, 'error'); assert.equal(updater.status.canRetry, true);
  assert.throws(() => updater.installer());
  for (const folder of fs.readdirSync(root)) assert.deepEqual(fs.readdirSync(path.join(root, folder)), []);
  retry = true; await updater.download();
  assert.equal(updater.status.phase, 'ready'); assert.deepEqual(fs.readFileSync(updater.installer()), bytes);
});

async function panel(t, fetcher) {
  const win = new Window(); t.after(() => win.happyDOM.abort());
  win.document.write(fs.readFileSync(new URL('../src/desktop/panel.html', import.meta.url), 'utf8'));
  let notify;
  const updater = new OnlineUpdate({ directory: directory(t), current: '1.0.0', key: keys.publicKey,
    fetcher, progress: value => notify?.(value) });
  win.desktop = {
    state: async () => ({ version: '1.0.0', owner: null, ready: false, migrationCandidates: [], migrationPending: [], boards: 0,
      dataDirectory: 'isolated', shareUrl: 'https://localhost:43120/', localUrl: 'https://localhost:43120/', lanUrls: [], networks: [] }),
    updateState: async () => ({ ...updater.status }), onBackupProgress() {}, onShowUpdates() {}, onUpdateProgress(callback) { notify = callback; },
    checkUpdate: () => updater.check(), downloadUpdate: () => updater.download(), installUpdate: async () => ({ canceled: true }),
  };
  runInNewContext(fs.readFileSync(new URL('../src/desktop/startup-diagnostics.js', import.meta.url), 'utf8') + "\n" + fs.readFileSync(new URL('../src/desktop/panel.js', import.meta.url), 'utf8'), { window: win, document: win.document });
  await new Promise(r => setImmediate(r));
  return { win, updater, notify: value => notify(value), get: id => win.document.getElementById(id) };
}

test('native update panel replaces 98% with verified completion and ignores delayed progress', async t => {
  const ui = await panel(t, async url => url.endsWith('.json') ? Response.json(envelope) : chunks());
  await ui.get('checkUpdate').onclick(); await ui.get('downloadUpdate').onclick();
  assert.match(ui.get('updateStatus').textContent, /100%.*校驗通過/);
  assert.equal(ui.get('message').textContent, '');
  assert.equal(ui.get('updateProgress').value, 100);
  assert.equal(ui.get('installUpdate').hidden, false); assert.equal(ui.get('installUpdate').disabled, false);
  ui.notify({ phase: 'downloading', sequence: ui.updater.status.sequence - 1, percent: 98, message: '下載進度 98%' });
  assert.match(ui.get('updateStatus').textContent, /100%.*校驗通過/);
  assert.equal(ui.get('updateProgress').value, 100);
  await ui.get('installUpdate').onclick();
  assert.match(ui.get('message').textContent, /稍後更新/);
  assert.equal(ui.get('installUpdate').hidden, false);
});

test('failed checksum has no install button or 100%; retry clears the error and completes', async t => {
  let valid = false;
  const ui = await panel(t, async url => url.endsWith('.json') ? Response.json(envelope) : new Response(valid ? bytes : Buffer.alloc(bytes.length)));
  await ui.get('checkUpdate').onclick(); await ui.get('downloadUpdate').onclick();
  assert.match(ui.get('updateStatus').textContent, /校驗不符/);
  assert.equal(ui.get('installUpdate').hidden, true); assert.equal(ui.get('updateProgress').hidden, true);
  assert.equal(ui.get('downloadUpdate').hidden, false); assert.equal(ui.get('downloadUpdate').textContent, '重試下載');
  assert.equal(ui.get('downloadUpdate').disabled, false); assert.equal(ui.get('message').classList.contains('error'), true);
  valid = true; await ui.get('downloadUpdate').onclick();
  assert.match(ui.get('updateStatus').textContent, /100%.*校驗通過/);
  assert.equal(ui.get('message').textContent, ''); assert.equal(ui.get('message').classList.contains('error'), false);
  assert.equal(ui.get('installUpdate').hidden, false);
});


test('restart reuses the signed complete download, but rejects a modified cached installer', async t => {
  const dir=directory(t), options={directory:dir,current:'1.0.0',key:keys.publicKey,fetcher:async url=>url.endsWith('.json')?Response.json(envelope):chunks()};
  const first=new OnlineUpdate(options);await first.check();await first.download();
  const restarted=new OnlineUpdate(options);await restarted.check();assert.equal(restarted.status.phase,'ready');assert.equal(restarted.status.percent,100);assert.equal(restarted.installer(),first.installer());
  fs.writeFileSync(first.file,Buffer.alloc(bytes.length));
  const damaged=new OnlineUpdate(options);await damaged.check();assert.equal(damaged.status.phase,'available');assert.throws(()=>damaged.installer());
});
