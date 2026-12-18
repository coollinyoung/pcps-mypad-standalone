import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { temporary, vault, teacher, student } from './helpers.mjs';
import { startServer } from '../src/server/server.mjs';
import { hash, randomId } from '../src/server/database.mjs';
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('Browser RPC cannot open desktop updates, even for a local owner', async t => {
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
  for (const name of ['getSoftwareUpdateInfo', 'openSoftwareUpdate']) {
    for (const token of [...tokens, 'expired']) assert.equal((await rpc(name, token)).ok, false);
    assert.equal((await rpc(name, tokens[0], { remote: true })).ok, false);
  }
  assert.equal(opened, 0); assert.equal(JSON.stringify(service.store.boards()), before);
});

test('Only the Windows launcher offers software updates', () => {
  const source = p => fs.readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
  assert.doesNotMatch(source('web/Index.html') + source('web/client.js'), /softwareUpdate|軟體更新/i);
  assert.match(source('desktop/panel.html'), /軟體更新/);
  assert.match(source('desktop/panel.html'), /checkUpdate/);
});
