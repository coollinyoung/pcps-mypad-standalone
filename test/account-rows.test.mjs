import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const source = file => readFileSync(new URL('../src/web/' + file, import.meta.url), 'utf8');
for (const engine of [chromium, webkit]) {
  test('NFR-01 登入帳號與 Drive 對齊，切換後清除舊信箱 ' + engine.name(), async t => {
    const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {});
    t.after(() => browser.close());
    const page = await browser.newPage({viewport:{width:1440,height:850}});
    await page.setContent('<header class="topbar"><div class="account"><div class="account-identity">' +
      '<span id="accountName"></span><span id="accountEmail" class="account-email"></span></div></div></header>' +
      '<div class="drawer-account" style="width:240px"><div class="account-identity"><span id="drawerAccountName"></span>' +
      '<span id="drawerAccountEmail" class="account-email"></span></div></div>');
    await page.addStyleTag({content:source('styles.css')});
    await page.addScriptTag({content:source('account-identity-client.js').replaceAll('export function ', 'function ')});
    const data = await page.evaluate(() => {
      const name = document.querySelector('#accountName'), email = document.querySelector('#accountEmail');
      const login = 'user@example.test', drive = 'materials@example.test';
      const identity = { name:'範例教師', email:login, googleDriveAccount:{email:drive} };
      showAccountIdentity(name, email, identity);
      const rows = [...email.querySelectorAll('.account-email-pair > span')].map(s => {
        const {left, top, bottom, width} = s.getBoundingClientRect();
        return {text:s.textContent, left, top, bottom, width};
      });
      const entire = email.title;
      identity.googleDriveAccount.email = login;
      showAccountIdentity(name, email, identity);
      const repeated = email.querySelectorAll('.account-email-pair > span').length;
      identity.googleDriveAccount.email = 'x'.repeat(60) + '@example.test';
      const drawer = document.querySelector('#drawerAccountEmail');
      showAccountIdentity(document.querySelector('#drawerAccountName'), drawer, identity);
      const fits = drawer.clientWidth > 0 && drawer.scrollWidth <= drawer.clientWidth + 1 &&
        drawer.textContent.includes(identity.googleDriveAccount.email);
      showAccountIdentity(name, email, {email:'other@example.test'});
      const switched = email.textContent === 'other@example.test' && email.title === email.textContent && !email.children.length;
      showAccountIdentity(name, email, null);
      return {rows, entire, repeated, fits, switched, cleared:email.hidden && !email.textContent && !email.title};
    });
    const [a,b,c,d] = data.rows;
    assert.deepEqual(data.rows.map(r=>r.text), ['登入帳號：','user@example.test','Google Drive：','materials@example.test']);
    assert.ok(b.width > 0 && a.left === c.left && b.left === d.left && a.bottom <= c.top && b.bottom <= d.top);
    assert.equal(data.repeated, 4);
    assert.match(data.entire, /user@example\.test\nGoogle Drive：materials@example\.test/);
    assert.ok(data.fits && data.switched && data.cleared, JSON.stringify(data));
  });
}
