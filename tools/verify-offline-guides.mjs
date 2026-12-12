/** 對真正交付的 ZIP 解壓、檢查本機連結，再以斷網 Chromium 開啟各入口。 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const output = path.resolve(process.argv[2] || "release");
const home = fs.mkdtempSync(path.resolve("artifacts/offline-guide-"));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = [];
try {
  for (const [name, folder, start] of [
    [
      `MyPad-PCPS-Guide-${version}.zip`,
      "MyPad-PCPS-Guide",
      "installation/blue.html",
    ],
    [
      `MyPad-PCPS-Install-Slides-Blue-${version}.zip`,
      "MyPad-PCPS-Install-Blue",
      "開始簡報.html",
    ],
    [
      `MyPad-PCPS-Install-Slides-Forest-${version}.zip`,
      "MyPad-PCPS-Install-Forest",
      "開始簡報.html",
    ],
  ]) {
    const base = path.join(home, folder);
    fs.mkdirSync(base, { recursive: true });
    const entries = unzipSync(fs.readFileSync(path.join(output, name)));
    for (const [key, bytes] of Object.entries(entries)) {
      const dest = path.resolve(home, key);
      assert.ok(dest.startsWith(base + path.sep));
      assert.ok(
        !/(client_secret|\.sqlite|\.db$|artifacts\/|oauth\.html|oauth\.js)/i.test(
          key,
        ),
        key,
      );
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, bytes);
    }
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await page.route(/^https?:/, (r) => r.abort());
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL(path.join(base, start)).href);
    await page.locator("#slide-1").waitFor({ state: "visible" });
    assert.equal(await page.locator(".slide").count(), 42);
    await page
      .locator("img")
      .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
    const resources = await page
      .locator("[src],link[href],a[href]")
      .evaluateAll((els) =>
        els.map((e) => e.src || e.href).filter((u) => u.startsWith("file:")),
      );
    for (const url of resources)
      assert.ok(fs.existsSync(fileURLToPath(url.split("#")[0])), url);
    await page.locator("#next").click();
    await page.keyboard.press("ArrowRight");
    await page.locator("#slide-3").waitFor({ state: "visible" });
    await page.locator(".brand").click();
    await page.locator(".themes").waitFor();
    await page.locator("#open-qr").click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#qr-dialog").isVisible(), false);
    assert.deepEqual(errors, []);
    report.push({
      name,
      entries: Object.keys(entries).length,
      offline: true,
      images: true,
      links: true,
      navigation: true,
    });
    await page.close();
  }
  fs.writeFileSync(
    "artifacts/offline-guides-result.json",
    JSON.stringify({ passed: true, report }, null, 2),
  );
  console.log(JSON.stringify({ passed: true, report }));
} finally {
  await browser.close();
}
