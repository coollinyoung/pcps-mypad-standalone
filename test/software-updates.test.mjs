import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { Window } from 'happy-dom';
import { temporary, vault, teacher, student } from './helpers.mjs';
import { startServer } from '../src/server/server.mjs';
import { hash, randomId } from '../src/server/database.mjs';
import { setupSoftwareUpdates } from '../src/web/software-update-client.js';
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('update menu RPC verifies owner, real network source, session and origin without changing courses', async t => {
  let opened = 0;
  const service = await startServer({ directory: temporary(), dist: 'dist', port: 0, host: '127.0.0.1', vault, openUpdates: () => opened++ });
  t.after(() => service.close());
  service.boards.initialize(teacher);
  const another = { sub: 'ntpc:second-teacher', name: '另一位教師', email: '' };
  service.store.setSetting('ntpcVerified:' + hash(another.sub), { ...another, affiliations: [{ role: '教師' }] });
  const tokens = [teacher, student, another].map(identity => {
    const token = randomId(); service.store.put('session', hash(token), { identity }, 600000); return token;
  });
  const before = JSON.stringify(service.store.boards());
  const rpc = (name, token, extra = {}) => new Promise((resolve, reject) => {
    const req = http.request(service.localUrl + 'api/rpc', { method: 'POST', localAddress: extra.remote ? '127.0.0.2' : '127.0.0.1', headers: {
      'Content-Type': 'application/json', 'X-MyPad-Request': '1', Origin: extra.origin || service.localUrl.slice(0, -1),
      'X-Forwarded-For': '127.0.0.1', 'X-Real-IP': '127.0.0.1' } }, res => {
      let data = ''; res.on('data', b => data += b); res.on('end', () => resolve(JSON.parse(data)));
    }); req.on('error', reject); req.end(JSON.stringify({ name, args: [token, true], boardId: '' }));
  });
  const status = await rpc('getSoftwareUpdateInfo', tokens[0]);
  assert.equal('releaseUrl' in status.value, false); assert.doesNotMatch(JSON.stringify(status.value), /github|coollinyoung\//i);
  assert.equal(status.ok, true); assert.equal(status.value.label, pkg.releaseLabel || pkg.version); assert.equal(status.value.canOpen, true);
  assert.equal((await rpc('openSoftwareUpdate', tokens[0])).value.opened, true); assert.equal(opened, 1);
  assert.equal((await rpc('getSoftwareUpdateInfo', tokens[2])).value.canOpen, false);
  for (const [token, options] of [[tokens[1], {}], [tokens[2], {}], ['expired', {}], [tokens[0], { remote: true }], [tokens[0], { origin: 'https://untrusted.example' }]])
    assert.equal((await rpc('openSoftwareUpdate', token, options)).ok, false);
  assert.equal(opened, 1); assert.equal(JSON.stringify(service.store.boards()), before);
});

test('browser menu hides for students and ignores a response after logout', async t => {
  const win = new Window(); t.after(() => win.happyDOM.abort());
  win.document.write(fs.readFileSync(new URL('../src/web/Index.html', import.meta.url), 'utf8'));
  globalThis.document = win.document; t.after(() => delete globalThis.document);
  // Happy DOM dialog polyfill: production is checked separately in Chromium.
  for (const dialog of win.document.querySelectorAll('dialog')) {
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { if (dialog.open) { dialog.open = false; dialog.dispatchEvent(new win.Event('close')); } };
  }
  const state = { identity: teacher, token: 'teacher-token', board: { role: 'teacher' } };
  let resolve, opened = 0;
  const ui = setupSoftwareUpdates({ context: () => state, api: async name => name === 'openSoftwareUpdate' ? opened++ : new Promise(r => resolve = r) });
  const el = id => win.document.getElementById(id);
  ui.syncHome(true); assert.equal(el('homeSoftwareUpdate').hidden, false); assert.equal(el('softwareUpdateButton').hidden, false);
  let pending = el('homeSoftwareUpdate').onclick();
  state.identity = null; ui.reset(); resolve({ canOpen: true, product: 'MyPad', label: '1.04', message: '', releaseUrl: 'https://github.com/' }); await pending;
  assert.equal(el('softwareUpdateDialog').open, false); assert.equal(el('softwareUpdateOpen').disabled, true);
  state.identity = student; state.board = { role: 'student' }; ui.syncHome(false);
  assert.equal(el('homeSoftwareUpdate').hidden, true); assert.equal(el('softwareUpdateButton').hidden, true);
  state.identity = teacher; state.board = { role: 'teacher' }; ui.syncHome(true);
  pending = el('softwareUpdateButton').onclick(); resolve({ canOpen: true, product: 'MyPad', label: '1.04', message: '可檢查更新', releaseUrl: 'https://github.com/' }); await pending;
  assert.equal(el('softwareUpdateDownload'), null);
  await el('softwareUpdateOpen').onclick(); assert.equal(opened, 1); assert.match(el('softwareUpdateStatus').textContent, /桌面/);
  state.board.studentView = true; ui.sync(); assert.equal(el('softwareUpdateButton').hidden, true); assert.equal(el('softwareUpdateDialog').open, false);
});
