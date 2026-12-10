/** 打包程式的 Firebase 設定／重啟／回復檢查。只用虛構設定，不連線 Google 或讀取正式資料。 */
import { _electron as electron } from 'playwright';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const directory = mkdtempSync(path.join(tmpdir(), 'MyPad-firebase-package-'));
const executablePath = path.resolve('release/win-unpacked/PCPS MyPad.exe');
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const web = { apiKey: 'AIza' + 'x'.repeat(35), projectId: 'mypad-test-only',
  authDomain: 'mypad-test-only.firebaseapp.com', appId: '1:123456789:web:abcdef1234' };
let app;
async function start() {
  app = await electron.launch({ executablePath, args: ['--user-data-dir=' + directory, '--test-random-port', '--manage'], env });
  const page = await app.firstWindow(); await page.locator('#setupNtpc').waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelector('#version').textContent.includes('1.0.9'));
  return page;
}
async function close() {
  if (!app) return;
  await app.evaluate(({ app }) => { app.isQuitting = true; });
  await app.close(); app = null;
}
async function saved() {
  return app.evaluate(({ app, safeStorage }) => {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
    const path = process.getBuiltinModule('node:path');
    const db = new DatabaseSync(path.join(app.getPath('userData'), 'data', 'mypad.sqlite'), { readOnly: true });
    try {
      const get = key => JSON.parse(db.prepare('SELECT value FROM settings WHERE key=?').get(key)?.value || 'null');
      const encrypted = get('firebase');
      return { mode: get('googleLoginMode'), google: get('google'), marker: get('persistence-proof'),
        firebase: encrypted && JSON.parse(safeStorage.decryptString(Buffer.from(encrypted, 'base64'))),
        encrypted: encrypted && !encrypted.includes('mypad-test-only') };
    } finally { db.close(); }
  });
}
try {
  let page = await start();
  const original = await app.evaluate(({ app, safeStorage }) => {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
    const path = process.getBuiltinModule('node:path');
    const db = new DatabaseSync(path.join(app.getPath('userData'), 'data', 'mypad.sqlite'));
    try {
      const value = safeStorage.encryptString(JSON.stringify({ clientId: 'legacy-test', teacherEmail: 'teacher@example.invalid' })).toString('base64');
      db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('google', JSON.stringify(value));
      db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run('persistence-proof', JSON.stringify('keep-existing-data'));
      return value;
    } finally { db.close(); }
  });
  await page.locator('[data-panel="google"]').click();
  // 真正 Console 片段的 key 不加引號；以該格式驗證安全的非 eval 解析路徑。
  await page.locator('#firebaseConfig').fill('const firebaseConfig = {\n' + Object.entries(web).map(([k,v]) => k + ': "' + v + '"').join(',\n') + '\n};');
  await page.locator('#firebaseTeacher').fill('teacher@example.invalid');
  await page.locator('#saveFirebase').click();
  await page.locator('#firebaseInfo').filter({ hasText: web.projectId }).waitFor();
  assert.equal(await page.locator('#firebaseConfig').inputValue(), '');
  assert.equal((await saved()).google, original);
  await close();
  page = await start();
  const state = await page.evaluate(() => window.desktop.state());
  assert.equal(state.ready, true); assert.equal(state.firebase.projectId, web.projectId);
  const persisted = await saved();
  assert.deepEqual(persisted.firebase, { web, teacherEmail: 'teacher@example.invalid' });
  assert.equal(persisted.google, original); assert.equal(persisted.marker, 'keep-existing-data');
  assert.equal(persisted.encrypted, true);
  await page.locator('[data-panel="google"]').click();
  await page.locator('#legacyGoogle').click();
  await page.locator('#firebaseInfo').filter({ hasText: '目前未使用 Firebase' }).waitFor();
  assert.equal((await saved()).mode, 'legacy');
  await close(); page = await start();
  assert.equal((await page.evaluate(() => window.desktop.state())).firebase, null);
  assert.equal((await saved()).google, original);
  const report = { passed: true, packaged: true, nativeForm: true, configEncrypted: true,
    firebasePersistsAfterRestart: true, legacyConfigUnchanged: true, legacyRollbackPersists: true,
    existingMarkerRetained: true, authentication: 'mock configuration only; real logins recorded separately' };
  writeFileSync('artifacts/firebase-desktop-smoke.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally { await close(); }
