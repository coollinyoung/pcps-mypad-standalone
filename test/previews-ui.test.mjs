/** 獨立 Chromium／SQLite，使用合成身分；不操作使用者原課程或官方登入。 */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { startServer } from "../src/server/server.mjs";
import { hash, randomId } from "../src/server/database.mjs";
import {
  temporary,
  vault,
  teacher,
  student,
  operation,
  png,
} from "./helpers.mjs";
import { pdfFixture } from "./pdf-fixture.mjs";

test("browser: link/PDF/document cards, zoom fit and persistence, first QR action and data preservation", async (t) => {
  const service = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => service.close());
  service.boards.initialize(teacher);
  const call = (name, args = [], who = teacher) =>
    service.boards.call("", name, args, who, service.localUrl);
  call("joinClass", [service.store.board("").meta.joinCode], student);
  const row = service.store.board("");
  row.data.sections = [
    "share",
    "notice",
    "practice",
    "reflection",
    "resources",
    "questions",
    "project",
    "quiz",
    "group",
    "feedback",
  ].map((id, i) => ({
    id,
    name: [
      "課程任務",
      "教材閱讀",
      "分組練習",
      "學習心得",
      "延伸資源",
      "提問交流",
      "專題實作",
      "課堂小考",
      "小組討論",
      "回饋",
    ][i],
  }));
  service.store.saveBoard(row);
  const assetId = operation(),
    docId = operation();
  call("uploadAttachment", [
    {
      id: assetId,
      name: "兩頁教學講義.pdf",
      mime: "application/pdf",
      base64: Buffer.from(pdfFixture()).toString("base64"),
    },
  ]);
  call("uploadAttachment", [
    {
      id: docId,
      name: "課堂筆記.txt",
      mime: "text/plain",
      base64: Buffer.from("這是原有附件，不上傳到第三方").toString("base64"),
    },
  ]);
  call("submitPost", [
    {
      operationId: operation(),
      title: "互動課程",
      body: "一起完成今天的任務。\nhttps://course.edu/lesson",
      sectionId: "share",
    },
  ]);
  call("submitPost", [
    {
      operationId: operation(),
      title: "教材與筆記",
      body: "閱讀後再分享想法",
      sectionId: "notice",
      attachmentIds: [assetId, docId],
    },
  ]);
  const baseline = JSON.stringify(service.store.board("")),
    files = service.store.db.prepare("SELECT * FROM files ORDER BY id").all();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  t.after(() => browser.close());
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  ctx.setDefaultTimeout(15000);
  const token = randomId();
  service.store.put("session", hash(token), { identity: teacher }, 600000);
  await ctx.addInitScript(
    ({ token, identity }) =>
      sessionStorage.setItem(
        "mypad:session",
        JSON.stringify({ token, identity }),
      ),
    { token, identity: teacher },
  );
  const page = await ctx.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/rpc", async (route) => {
    const body = route.request().postDataJSON();
    if (body.name === "getLinkPreview")
      return route.fulfill({
        json: {
          ok: true,
          value: {
            title: "課程互動任務",
            description: "一起探索、討論與分享",
            image: "data:image/png;base64," + png.toString("base64"),
          },
        },
      });
    return route.continue();
  });
  await page.goto(service.localUrl + "?view=board");
  await page.locator("#board a.resource-preview.has-preview-image").waitFor();
  await page.locator("#board .document-preview.has-preview-image").waitFor();
  const link = page.locator("#board a.resource-preview");
  assert.equal(await link.getAttribute("target"), "_blank");
  assert.equal(await link.getAttribute("href"), "https://course.edu/lesson");
  await ctx.route("https://course.edu/lesson", (route) =>
    route.fulfill({ body: "external lesson" }),
  );
  const popupPromise = page.waitForEvent("popup");
  await link.click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  assert.equal(popup.url(), "https://course.edu/lesson");
  await popup.close();
  assert.match(
    await page.locator(".document-preview").last().innerText(),
    /課堂筆記.txt/,
  );
  const width100 = await page
    .locator(".column")
    .first()
    .evaluate((e) => e.getBoundingClientRect().width);
  const visible = () =>
    page
      .locator(".column")
      .evaluateAll(
        (nodes) =>
          nodes.filter(
            (n) =>
              n.getBoundingClientRect().left >= 0 &&
              n.getBoundingClientRect().right <= innerWidth,
          ).length,
      );
  assert.equal(width100, 230);
  assert.ok(await page.locator(".cards, .card").evaluateAll((nodes) =>
    nodes.every((n) => n.scrollWidth <= n.clientWidth + 1),
  ), "標準欄寬下，縮圖和附件不可撐開貼文");
  const count100 = await visible();
  await page.locator("#boardZoomSlider").fill("75");
  assert.equal(await page.locator("#boardZoomValue").innerText(), "75%");
  assert.ok((await visible()) > count100);
  const width75 = await page
    .locator(".column")
    .first()
    .evaluate((e) => e.getBoundingClientRect().width);
  assert.ok(Math.abs(width75 / width100 - 0.75) < 0.02);
  await page.reload();
  await page.locator("#board:not([hidden])").waitFor();
  assert.equal(await page.locator("#boardZoomValue").innerText(), "75%");
  // PDF 縮圖仍能開啟既有閱讀器，縮放看板不改動 PDF 頁碼／閱讀尺寸。
  await page.locator(".document-preview").first().click();
  await page
    .locator('#postViewerCanvas[aria-label="PDF 第 1 頁，共 2 頁"]')
    .waitFor();
  await page.locator("#postViewerPageNext").click();
  await page
    .locator('#postViewerCanvas[aria-label="PDF 第 2 頁，共 2 頁"]')
    .waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#menuButton").click();
  assert.equal(
    await page.locator(".settings-nav > button").first().getAttribute("id"),
    "classAccessButton",
  );
  await page.locator("#classAccessButton").click();
  await page.locator("#qrCanvas").waitFor();
  await page.waitForFunction(
    () => document.getElementById("qrCanvas").width > 0,
  );
  assert.equal(
    await page.locator("#qrJoinCode").innerText(),
    service.store.board("").meta.joinCode,
  );
  const qrURL = await page.locator("#shareURL").inputValue();
  assert.equal(new URL(qrURL).origin, new URL(service.localUrl).origin);
  assert.equal(
    await page.locator("#functionDrawer").evaluate((e) => e.open),
    false,
  );
  mkdirSync("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/local-qr-menu.png" });
  await page.locator("#closeShare").click();
  await page.screenshot({ path: "artifacts/local-previews-zoom-1920.png" });
  // 控制列可在手機寬度操作；不因縮放造成整頁橫向溢出。
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator("#boardZoomSlider").isVisible(), true);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.locator("#boardZoomReset").click();
  assert.equal(await page.locator("#boardZoomValue").innerText(), "100%");
  await page.screenshot({ path: "artifacts/local-previews-mobile.png" });
  assert.equal(JSON.stringify(service.store.board("")), baseline);
  assert.deepEqual(
    service.store.db.prepare("SELECT * FROM files ORDER BY id").all(),
    files,
  );
  // 還原桌面 75%，以真實滑鼠跨欄拖曳，避免 CSS zoom 造成落點偏移。
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.locator("#boardZoomSlider").fill("75");
  const originalPost = service.store
    .board("")
    .data.posts.find((p) => p.title === "互動課程");
  const grip = await page
    .locator("#section-share .post-drag-handle")
    .boundingBox();
  const target = await page.locator("#section-practice .cards").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 25, {
    steps: 20,
  });
  await page.mouse.up();
  await page.locator("#section-practice .card").waitFor();
  assert.equal(
    service.store.board("").data.posts.find((p) => p.id === originalPost.id)
      .sectionId,
    "practice",
  );
  assert.equal(
    service.store.board("").data.posts.find((p) => p.id === originalPost.id)
      .body,
    originalPost.body,
  );
  await page.reload();
  await page.locator("#section-practice .card").waitFor();
  assert.equal(await page.locator("#boardZoomValue").innerText(), "75%");
  // 學生也有預覽與縮放，但不顯示教師班級代碼。
  const studentCtx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const studentToken = randomId();
  service.store.put(
    "session",
    hash(studentToken),
    { identity: student },
    600000,
  );
  await studentCtx.addInitScript(
    ({ token, identity }) =>
      sessionStorage.setItem(
        "mypad:session",
        JSON.stringify({ token, identity }),
      ),
    { token: studentToken, identity: student },
  );
  const studentPage = await studentCtx.newPage();
  await studentPage.route("**/api/rpc", async (route) =>
    route.request().postDataJSON().name === "getLinkPreview"
      ? route.fulfill({ json: { ok: true, value: {} } })
      : route.continue(),
  );
  await studentPage.goto(service.localUrl + "?view=board");
  await studentPage
    .locator("#board .document-preview.has-preview-image")
    .waitFor();
  await studentPage.locator("#boardZoomSlider").fill("80");
  await studentPage.reload();
  await studentPage.locator("#board:not([hidden])").waitFor();
  assert.equal(await studentPage.locator("#boardZoomValue").innerText(), "80%");
  await studentPage.locator("#menuButton").click();
  await studentPage.locator("#classAccessButton").click();
  await studentPage.locator("#qrCanvas").waitFor();
  assert.equal(
    await studentPage.locator("#qrJoinCodePanel").isVisible(),
    false,
  );
  assert.equal(
    await studentPage.locator("#regenerateCodeButton").isVisible(),
    false,
  );
  assert.deepEqual(errors, []);
});
