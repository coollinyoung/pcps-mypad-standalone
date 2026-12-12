/** 使用獨立 Chromium 檢查公開教學網站與離線文件，不接觸使用者瀏覽器。 */
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
mkdirSync("artifacts", { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  await page.goto(
    process.argv[2] || pathToFileURL(path.resolve("docs/index.html")).href,
  );
  await page.locator("h1").filter({ hasText: "讓每個想法，" }).waitFor();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const result = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      images: [...document.images].every(
        (i) => i.complete && i.naturalWidth > 0,
      ),
      downloads: [...document.querySelectorAll('a[href$=".exe"]')].map(
        (a) => a.href,
      ),
    }));
    // 下方圖片可能尚未進入 lazy loading 範圍，先逐張捲入並等待。
    for (const img of await page.locator("img").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate((i) => i.decode());
    }
    assert.equal(result.overflow, false);
    assert.equal(result.downloads.length, 1);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({
    path: "artifacts/installation-site.png",
    fullPage: true,
    animations: "disabled",
  });
  console.log(
    JSON.stringify({
      passed: true,
      desktop: true,
      mobile: true,
      actualScreenshots: true,
    }),
  );
} finally {
  await browser.close();
}
