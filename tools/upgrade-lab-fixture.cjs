/** 僅在隔離產品下建立／核對合成課程；不操作任何官方登入與 OS 憑證信任。 */
const { app, safeStorage } = require('electron');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), crypto = require('node:crypto'), https = require('node:https');
const { pathToFileURL } = require('node:url');
const [phase, root] = process.argv.slice(2);
const name = 'MyPad Update Lab 1210', directory = path.join(process.env.APPDATA, name);
app.setName(name); app.setPath('userData', directory);
app.whenReady().then(async () => {
  const source = path.join(root, 'artifacts/update-lab-' + (phase === 'seed' ? 'old' : 'new'));
  const load = relative => import(pathToFileURL(path.join(source, relative)).href);
  const { Store, hash, randomId } = await load('src/server/database.mjs');
  const { BoardService } = await load('src/server/boards.mjs');
  const { createTlsManager } = require(path.join(source, 'src/desktop/tls-manager.cjs'));
  const vault = { encrypt: v => safeStorage.encryptString(v).toString('base64'), decrypt: v => safeStorage.decryptString(Buffer.from(v, 'base64')) };
  assert.ok(safeStorage.isEncryptionAvailable());
  const evidence = path.join(root, 'artifacts/update-lab-private.json');
  if (phase === 'seed') {
    const store = new Store(path.join(directory, 'data')), boards = new BoardService(store);
    const { Authentication } = await load('src/server/auth.mjs');
    new Authentication(store, boards, vault);
    assert.equal(store.boards().length, 0);
    const who = { sub: 'ntpc:' + 'd'.repeat(64), name: '更新隔離教師', email: 'upgrade@example.test' };
    boards.initialize(who); store.setSetting('ntpcVerified:' + hash(who.sub), { ...who, affiliations: [{ role: '教師' }] });
    const call = (method, args = [], id = '') => boards.call(id, method, args, who, 'https://127.0.0.1:43120');
    const attachment = call('uploadAttachment', [{ id: randomId(), name: '升級保留教材.txt', mime: 'text/plain', base64: Buffer.from('v1.0.17 教材保留驗證').toString('base64') }]);
    call('submitPost', [{ operationId: randomId(), title: '升級前課程貼文', body: 'v1.0.17 原始內容', sectionId: 'share', attachmentIds: [attachment.id] }]);
    call('createBlankBoard', [{ operationId: randomId(), title: '第二個獨立課程' }]);
    const token = randomId(); store.put('session', hash(token), { identity: who }, 12 * 60 * 60 * 1000);
    store.setSetting('upgradeEncryptedCredential', vault.encrypt('synthetic-refresh-token-for-local-test'));
    const tls = createTlsManager(directory, vault); tls.refresh([]);
    fs.writeFileSync(evidence, JSON.stringify({ token, who, boards: store.boards(), fileHashes: store.db.prepare('SELECT * FROM files').all(), fingerprint: tls.status().fingerprint,
      encrypted: store.setting('upgradeEncryptedCredential') }));
    store.close();
  } else {
    const expected = JSON.parse(fs.readFileSync(evidence)), manager = createTlsManager(directory, vault);
    const { startServer } = await load('src/server/server.mjs');
    const service = await startServer({ directory: path.join(directory, 'data'), dist: path.join(source, 'dist'), port: 0, host: '127.0.0.1', vault, tls: manager.refresh([]) });
    assert.equal(manager.status().fingerprint, expected.fingerprint);
    assert.equal(service.store.setting('upgradeEncryptedCredential'), expected.encrypted);
    assert.equal(vault.decrypt(expected.encrypted), 'synthetic-refresh-token-for-local-test');
    assert.deepEqual(service.store.boards(), expected.boards);
    const files = service.store.db.prepare('SELECT * FROM files').all(); assert.deepEqual(JSON.parse(JSON.stringify(files)), expected.fileHashes);
    for (const file of files) assert.equal(hash(service.store.readFile(file.id)), file.sha256);
    assert.equal(service.auth.session(expected.token).identity.sub, expected.who.sub);
    const ca = new crypto.X509Certificate(manager.publicCertificate()).toString();
    async function rpc(name, args = []) {
      const url = service.localUrl + 'api/rpc';
      const response = await new Promise((resolve, reject) => {
        const req = https.request(url, { ca, method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MyPad-Request': '1', Origin: service.localUrl.slice(0, -1), Cookie: 'mypad_session=' + expected.token } }, res => {
          let text = ''; res.on('data', b => text += b); res.on('end', () => resolve(JSON.parse(text)));
        }); req.on('error', reject); req.end(JSON.stringify({ name, args, boardId: '' }));
      });
      assert.equal(response.ok, true); return response.value;
    }
    for (let i = 0; i < 2; i++) {
      assert.equal((await rpc('resumeLogin')).identity.sub, expected.who.sub);
      assert.equal((await rpc('getBoard', [expected.token])).role, 'teacher');
    }
    await service.prepareUpdate(); await service.close();
    fs.writeFileSync(path.join(root, 'artifacts/update-lab-runtime-result.json'), JSON.stringify({ boards: expected.boards.length, attachments: files.length, sessionPreserved: true, encryptedCredentialDecrypts: true, httpsCaUnchanged: true, httpsVerified: true, refreshedRequests: true, realHumanLogin: false }, null, 2));
  }
  console.log('LAB_FIXTURE_OK ' + phase); app.quit();
}).catch(e => { console.error(e); app.exit(1); });
