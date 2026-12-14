/** 用隔離的瀏覽器測量實際按鈕邊界，連間距為零但尚未交疊的情況也要攔下。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const read = file => readFileSync(new URL('../src/web/' + file, import.meta.url), 'utf8');
const css = ['styles.css', 'post-viewer.css', 'reactions.css', 'teacher-home.css'].map(read).join('\n');

test('首頁、目前帳號、更名視窗和看板工具的按鈕不能相碰或超出邊界', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.route('**/*', route => route.abort());
  await page.setContent(read('Index.html').replace('/*MYPAD_STYLES*/', () => css));

  for (const [width, font] of [[1440, 16], [820, 16], [681, 24], [680, 16], [375, 16], [320, 24]]) {
    await page.setViewportSize({ width, height: 800 });
    const label = width + 'px / ' + font + 'px';
    const groups = await page.evaluate(font => {
      const $ = id => document.getElementById(id);
      function measure(selector) {
        const root = document.querySelector(selector);
        const bounds = root.getBoundingClientRect();
        return [...root.querySelectorAll('button, .account-identity')]
          .filter(el => el.getClientRects().length)
          .map(el => {
            const rect = el.getBoundingClientRect();
            return {
              id: el.id || el.className, ...rect.toJSON(),
              fits: rect.left >= Math.max(0, bounds.left) - 1 &&
                rect.right <= Math.min(innerWidth, bounds.right) + 1 &&
                el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
            };
          });
      }
      function panel(name) {
        for (const el of document.querySelectorAll('[data-settings-panel]'))
          el.hidden = el.dataset.settingsPanel !== name;
      }
      document.documentElement.style.fontSize = font + 'px';
      document.body.classList.add('teacher-home');
      $('teacherHome').hidden = false;
      const home = measure('.home-account-actions');
      $('teacherHome').hidden = true;
      document.body.classList.remove('teacher-home');
      $('drawerAccountName').textContent = '學'.repeat(20);
      $('drawerAccountEmail').textContent = 'long-account-'.repeat(4) + '@example.test';
      $('drawerAccountEmail').hidden = $('logoutButton').hidden = false;
      panel('account');
      $('functionDrawer').showModal();
      const account = measure('.drawer-account');
      panel('tools');
      $('drawerBoardActions').hidden = false;
      for (const el of document.querySelectorAll('.drawer-action-grid button')) el.hidden = false;
      const tools = measure('.drawer-action-grid');
      $('functionDrawer').close();
      $('displayNameDialog').showModal();
      const rename = measure('.display-name-actions');
      $('displayNameDialog').close();
      return { home, account, tools, rename };
    }, font);

    for (const [group, items] of Object.entries(groups)) {
      assert.ok(items.length >= 2, label + ' ' + group);
      for (const [i, a] of items.entries()) {
        assert.ok(a.fits, label + ' 超出邊界 ' + a.id);
        for (const b of items.slice(i + 1)) {
          const gap = Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
          assert.ok(gap >= 8, label + ' ' + a.id + ' / ' + b.id + ' 間距 ' + gap + 'px');
        }
      }
    }
    const byId = Object.fromEntries(groups.account.map(item => [item.id, item]));
    assert.ok(byId.drawerDisplayName.height >= 44);
    assert.ok(byId.accountLinksButton.height >= 44);
    assert.equal(byId.drawerDisplayName.width, byId.accountLinksButton.width);
    assert.ok(byId.accountLinksButton.top >= byId.drawerDisplayName.bottom + 8);
  }
});
