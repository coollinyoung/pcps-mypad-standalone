/** 真實獨立 Chromium 驗證雙主題、離線資源、每頁版面與主要操作，不碰使用者瀏覽器。 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const directory = path.resolve(process.argv[2] || "docs/installation");
const out = path.resolve("artifacts/slides-review");
fs.mkdirSync(out, { recursive: true });
const { pages } = JSON.parse(fs.readFileSync(new URL("./workshop/config.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = [];
try {
  for (const theme of ["blue", "forest"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(/^https?:/, (route) => route.abort()); // 驗證教學本身離線仍可讀。
    await page.goto(pathToFileURL(path.join(directory, theme + ".html")).href);
    const count = await page.locator(".slide").count();
    assert.equal(count, pages);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (let n = 1; n <= count; n++) {
        await page.evaluate((n) => (location.hash = String(n)), n);
        await page.locator(`#slide-${n}`).waitFor({ state: "visible" });
        await page
          .locator(`#slide-${n} img`)
          .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
        const layout = await page.locator(`#slide-${n}`).evaluate((el) => ({
          documentOverflow:
            document.documentElement.scrollWidth > innerWidth + 1,
          slideOverflow: el.scrollWidth > el.clientWidth + 1,
          vertical: el.scrollHeight > el.clientHeight + 2,
          broken: [...el.querySelectorAll("img")].some(
            (i) => !i.complete || i.naturalWidth === 0,
          ),
        }));
        assert.equal(
          layout.documentOverflow,
          false,
          `${theme} ${width} p${n} document overflow`,
        );
        assert.equal(
          layout.slideOverflow,
          false,
          `${theme} ${width} p${n} slide overflow`,
        );
        assert.equal(layout.broken, false);
        if (width === 1440)
          assert.equal(
            layout.vertical,
            false,
            `${theme} p${n} exceeds slide height`,
          );
        if (width === 1440)
          await page.screenshot({
            path: path.join(out, `${theme}-${String(n).padStart(2, "0")}.png`),
            animations: "disabled",
          });
        if (width === 390 && [1, 6, 7, 10, 21, 26, 27, 28].includes(n))
          await page.screenshot({
            path: path.join(out, `${theme}-mobile-${n}.png`),
            fullPage: true,
          });
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => (location.hash = "1"));
    await page.locator("#slide-1").waitFor({ state: "visible" });
    await page.keyboard.press("ArrowRight");
    await page.locator("#slide-2").waitFor({ state: "visible" });
    await page.keyboard.press("ArrowLeft");
    await page.locator("#slide-1").waitFor({ state: "visible" });
    await page.getByRole("button", { name: "目錄", exact: true }).click();
    await page.locator("#outline-list button").nth(10).click();
    await page.locator("#slide-11").waitFor({ state: "visible" });
    await page.locator(".slide:has([data-image])").first().evaluate(el => { location.hash = el.id.replace("slide-", ""); });
    await page.locator(".slide.active [data-image]").first().click();
    await page.locator("#lightbox").waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#lightbox").isVisible(), false);
    await page.evaluate(() => (location.hash = "1"));
    await page.locator("#slide-1").waitFor({ state: "visible" });
    await page.locator("#slide-1 [data-ws-qr]").click();
    await page.locator("#wsProject").waitFor({ state: "visible" });
    const qr = page.locator("#wsProject img");
    await qr.evaluate((img) => img.decode());
    assert.equal(await page.locator("#wsProject a[download]").getAttribute("href"),
      await qr.getAttribute("src"));
    assert.equal(await page.locator("#wsProject .ws-target").getAttribute("href"),
      await page.locator("#slide-1 [data-ws-qr]").getAttribute("data-url"));
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#wsProject").isVisible(), false);
    await page.locator("#fullscreen").click();
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), true);
    await page.locator("#fullscreen").click();
    assert.equal(
      await page.evaluate(() => !!document.fullscreenElement),
      false,
    );
    await page.evaluate(() => (location.hash = "10"));
    await page.locator("#slide-10").waitFor({ state: "visible" });
    await page.reload();
    await page.locator("#slide-10").waitFor({ state: "visible" });
    await page.locator("#theme-link").click();
    await page.locator("#slide-10").waitFor({ state: "visible" });
    assert.notEqual(
      await page.locator("html").getAttribute("data-theme"),
      theme,
    );
    assert.deepEqual(errors, []);
    report.push({
      theme,
      slides: count,
      desktop: true,
      mobile: true,
      offline: true,
      navigation: true,
      dialogs: true,
      fullscreen: true,
      reload: true,
      themeSwitch: true,
      errors,
    });
    await page.close();
  }
  fs.writeFileSync(
    path.join(out, "result.json"),
    JSON.stringify({ passed: true, report }, null, 2),
  );
  console.log(JSON.stringify({ passed: true, report }));
} finally {
  await browser.close();
}
