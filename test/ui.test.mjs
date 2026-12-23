/** 真實 Chromium、獨立測試瀏覽器與暫存 SQLite；不操控使用者的 Google 登入或既有 Chrome。 */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { chromium, webkit, devices } from "playwright";
const phone = process.env.MYPAD_IPHONE;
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

async function browserFixture(t) {
  const service = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
  });
  t.after(() => service.close());

  service.boards.initialize(teacher);
  const call = (name, args = [], identity = teacher) =>
    service.boards.call("", name, args, identity, service.localUrl);
  call("joinClass", [service.store.board("").meta.joinCode], student);
  const browser = phone ? await webkit.launch() : await chromium.launch({ channel: "chrome", headless: true });
  t.after(() => browser.close());
  async function pageFor(identity) {
    const token = randomId();
    service.store.put("session", hash(token), { identity }, 600000);
    const context = await browser.newContext(phone ? devices[phone] : {
      viewport: { width: 1440, height: 1000 },
    });
    context.setDefaultTimeout(10000);
    await context.addInitScript(
      ({ token, identity }) => {
        if (!sessionStorage.getItem("mypad:session"))
          sessionStorage.setItem(
            "mypad:session",
            JSON.stringify({ token, identity }),
          );
      },
      { token, identity },
    );
    return context.newPage();
  }
  return { service, call, browser, pageFor };
}

test("欄名自動加寬、改短復原，箭頭及翻頁鍵依欄位位置移動", async (t) => {
  const { service, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  await page.goto(service.localUrl + "?view=board");
  const columns = page.locator('#board[data-layout="columns"] > .column');
  const target = columns.nth(1);
  const track = page.locator("#boardScrollTrack");
  const left = (i) => columns.nth(i).evaluate((el) => el.getBoundingClientRect().left);
  const width = (column) => column.evaluate((el) => el.offsetWidth);

  async function rename(name) {
    await target.locator(".column-menu summary").click();
    await target.getByRole("button", { name: "修改名稱" }).click();
    await page.fill("#manageSectionName", name);
    await page.click("#saveSectionChange");
    await target.getByRole("heading", { name, exact: true }).waitFor();
    // 除了欄寬，也實際量測文字行數與相鄰操作鈕的邊界。
    const fits = await target.locator(".column-header").evaluate((head) => {
      const title = head.querySelector("h2");
      const range = document.createRange();
      range.selectNodeContents(title);
      const boxes = [...head.querySelectorAll(".column-drag-handle, h2, .count, summary")]
        .map((el) => el.getBoundingClientRect());
      return range.getClientRects().length === 1 && title.scrollWidth <= title.clientWidth + 1 &&
        boxes.every((box, i) => !i || box.left > boxes[i - 1].right) &&
        boxes.at(-1).right <= head.getBoundingClientRect().right;
    });
    assert.ok(fits, name);
    return width(target);
  }

  assert.equal(await rename("短"), 230);
  const sample = await rename("結構化提示詞");
  assert.ok(sample >= 230);
  assert.ok(await rename("各組討論結果與課堂心得分享") > sample);
  assert.equal(await width(columns.first()), 230);

  await page.setViewportSize({ width: 450, height: 800 });
  await track.press("Home");
  const start = await left(0);
  await page.click("#boardScrollRight");
  assert.ok(Math.abs(await left(1) - start) <= 1);
  await track.press("PageDown");
  assert.ok(Math.abs(await left(2) - start) <= 1);
  await page.click("#boardScrollLeft");
  assert.ok(Math.abs(await left(1) - start) <= 1);
  await track.press("PageUp");
  assert.ok(Math.abs(await left(0) - start) <= 1);

  // 150% 時第一欄仍放得下，但加上欄距已超過兩側留白之間的寬度。
  await page.setViewportSize({ width: 390, height: 820 });
  const zoom = (percent) => page.locator("#boardZoomSlider").evaluate((slider, value) => {
    slider.value = value;
    slider.dispatchEvent(new Event("input"));
  }, percent);
  await zoom(150);
  await track.press("Home");
  await track.press("PageDown");
  assert.ok(Math.abs(await left(1) - start) <= 1);
  await track.press("PageUp");
  assert.ok(Math.abs(await left(0) - start) <= 1);
  await zoom(100);
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await rename("小組"), 230);
  await page.click("#menuButton");
  await page.click('[data-settings-page="appearance"]');
  await page.check("#postWidthWide");
  await page.locator("#appearanceStatus").filter({ hasText: "已保存" }).waitFor();
  await page.click("#closeDrawer");
  assert.equal(await width(target), 340);
  assert.ok(await rename("長".repeat(80)) > 340);
  await track.press("Home");
  await track.press("PageDown");
  const before = await left(1);
  await track.press("PageDown");
  const distance = before - await left(1);
  assert.ok(distance > 0 && distance <= 1280, "超長欄位須分段移動");
});

test("browser: AI 助教預覽、改欄名、改投欄位、確認發布與撤回", async (t) => {
  const { service, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  const board = () => service.store.board("").data;
  const original = board().sections.length;
  const $ = (selector) => page.locator(selector);
  await page.goto(service.localUrl + "?view=board");
  await $("#menuButton").click();
  await $('[data-settings-page="tools"]').click();
  await $("#aiAssistantButton").click();
  await $('#aiScope [data-kind="sections"]').click();
  assert.ok(await $("#aiCount").isHidden());
  await $("#aiTopic").fill("河流課程");
  await $("#aiPrompt").click();
  assert.match(await $("#aiPromptText").inputValue(), /只建立欄位/);
  await $('#aiScope [data-kind="both"]').click();
  await $("#aiPrompt").click();
  assert.match(await $("#aiPromptText").inputValue(), /"sections"/);
  await $('#aiDialog [data-tab="import"]').click();
  await $("#aiPlanExample").click();
  await $("#aiRead").click();
  await $("#aiPublish").waitFor();
  assert.equal(board().sections.length, original);
  assert.equal(board().posts.length, 0);
  await page.setViewportSize({ width: 375, height: 810 });
  assert.ok(await $("#aiScroll").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await $("#aiSectionRows input").first().fill("五年級河川調查");
  const target = $("#aiCards article").first().locator("select").first();
  assert.match(await target.locator("option:checked").textContent(), /五年級河川調查/);
  await target.selectOption("notice");
  await $("#aiSectionRows button").first().click();
  await $("#aiAddSection").click();
  await $("#aiSectionRows input").last().fill("發表成果");
  await $("#aiPublish").click();
  await $("#aiStatus").filter({ hasText: "已建立 3 欄" }).waitFor();
  await $("#aiSection option").filter({ hasText: "發表成果" }).waitFor({state:"attached"});
  assert.equal(board().sections.length, original + 3);
  assert.deepEqual(board().posts.map(p => p.sectionId),
    ["notice", board().sections[original].id, board().sections[original + 1].id]);
  await $('#aiDialog [data-tab="history"]').click();
  page.once("dialog", d => d.accept());
  await $("#aiLog button").first().click();
  await $("#aiStatus").filter({ hasText: "已撤回" }).waitFor();
  assert.equal(board().sections.length, original);
  assert.ok(board().posts.every(p => p.deletedAt));
});

test("browser: background, font, text and width apply instantly and sync without a save button", async (t) => {
  const { service, call, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  const learner = await pageFor(student);
  const width = (tab) => tab.locator("#section-share").evaluate((n) => n.getBoundingClientRect().width);
  const open = async () => {
    await page.locator("#menuButton").click();
    await page.locator('[data-settings-page="appearance"]').click();
  };
  const synced = async (value, fontKey) => {
    assert.ok(await page.locator("#saveAppearance").isHidden());
    await page.locator("#appearanceStatus").filter({ hasText: "已保存" }).waitFor();
    await page.locator("#closeDrawer").click();
    await learner.locator('body[data-board-font="' + fontKey + '"][data-post-width="' + value + '"] #section-share').waitFor({ timeout: 18000 });
  };
  call("submitPost", [{
    operationId: operation(), sectionId: "share", title: "長標題也不應該和放大按鈕或移動按鈕互相重疊", body: "課堂內容",
  }]);
  for (const tab of [page, learner]) {
    await tab.goto(service.localUrl + "?view=board");
    await tab.locator("#section-share .card").waitFor();
    assert.equal(await width(tab), 230);
  }
  const card = page.locator("#section-share .card").first();
  const font = () => card.locator("h3").evaluate((h) => getComputedStyle(h).fontSize);
  const fontFamily = () => card.locator("h3").evaluate((h) => getComputedStyle(h).fontFamily);
  const standardFont = await font();
  assert.ok(await card.evaluate((c) => {
    const title = c.querySelector("h3").getBoundingClientRect();
    return [...c.querySelectorAll(".post-open, .post-drag-handle, .post-menu > summary")]
      .every((n) => n.getBoundingClientRect().bottom <= title.top);
  }));
  await learner.locator("#menuButton").click();
  assert.ok(await learner.locator('[data-settings-page="appearance"]').isHidden());
  await learner.locator("#closeDrawer").click();
  await open();
  const preview = await page.locator("#functionDrawer").evaluate((drawer) => ({
    overlay: getComputedStyle(drawer, "::backdrop").backgroundColor,
    shadow: getComputedStyle(drawer).boxShadow,
  }));
  assert.deepEqual(preview, { overlay: "rgba(0, 0, 0, 0)", shadow: "none" });
  await page.locator("#postWidthWide").check();
  assert.equal(await width(page), 340);
  assert.equal(await font(), standardFont);
  await page.locator("#boardFont-kai").check();
  assert.match(await fontFamily(), /DFKai-SB/);
  await page.locator("#background-tab-gradient").click();
  await page.locator("#background-options-gradient button").nth(1).click();
  const background = (tab) => tab.locator("body").evaluate((el) => el.style.backgroundImage);
  assert.match(await background(page), /linear-gradient/);
  await page.locator("#appearanceName").fill("一起觀察，分享新發現");
  await page.locator("#appearanceDescription").fill("一張照片，一個好問題");
  assert.equal(await page.locator("#boardTitle").textContent(), "一起觀察，分享新發現");
  await synced("wide", "kai");
  await learner.getByRole("heading", { name: "一起觀察，分享新發現" }).waitFor({ timeout: 18000 });
  assert.equal(await width(learner), 340);
  assert.equal(await background(learner), await background(page));
  assert.equal(await learner.locator("#description").textContent(), "一張照片，一個好問題");
  await page.reload();
  await page.locator("#section-share .card").waitFor();
  assert.equal(await width(page), 340);
  assert.match(await fontFamily(), /DFKai-SB/);
  assert.equal(await background(learner), await background(page));
  for (const [type, expected] of [["photo", "data:image/jpeg"], ["art", "data:image/svg+xml"]]) {
    await open();
    await page.locator("#background-tab-" + type).click();
    const buttons = page.locator("#background-options-" + type + " button");
    assert.ok(await buttons.count() >= 12);
    await buttons.nth(0).click();
    await buttons.nth(1).click();
    assert.equal(await buttons.nth(1).getAttribute("aria-pressed"), "true");
    assert.ok((await background(page)).includes(expected));
    await synced("wide", "kai");
    await learner.waitForFunction((src) => document.body.style.backgroundImage.includes(src), expected, { timeout: 18000 });
    assert.equal(await background(learner), await background(page));
    await page.reload();
    await page.locator("#section-share .card").waitFor();
    assert.equal(await background(page), await background(learner));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await open();
  await page.locator("#postWidthWide").press("ArrowLeft");
  assert.ok(await page.locator("#postWidthStandard").isChecked());
  assert.equal(await width(page), 230);
  for (const [key, family] of [["hei", /Noto Sans TC/], ["ming", /PMingLiU/], ["default", /Microsoft JhengHei/]]) {
    await page.locator("#boardFont-" + key).check();
    assert.match(await fontFamily(), family);
  }
  assert.ok(await page.locator(".drawer-body").evaluate((n) => n.clientHeight > 300 && n.scrollWidth <= n.clientWidth + 1));
  await page.locator("#removeBackground").click();
  assert.equal(await background(page), "");
  await synced("standard", "default");
  await learner.reload();
  await learner.locator("#section-share .card").waitFor();
  assert.equal(await width(learner), 230);
  assert.equal(await background(learner), "");
  assert.equal(call("getBoard", [], student).posts.length, 1);
});

test("browser: teachers hide and restore sections across refreshes, students see only open ones", async (t) => {
  const { service, call, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  const learner = await pageFor(student);
  const errors = [];
  call("submitPost", [{
    operationId: operation(), sectionId: "share", title: "課堂提示", body: "完整保留的貼文",
  }]);
  for (const tab of [page, learner]) {
    tab.on("pageerror", (e) => errors.push(e.message));
    await tab.goto(service.localUrl + "?view=board");
    await tab.locator("#section-share .card").waitFor();
  }
  await page.locator("#section-share .column-menu summary").click();
  await page.getByRole("button", { name: "隱藏欄位", exact: true }).click();
  await page.locator("#section-share").waitFor({ state: "detached" });
  await learner.locator("#section-share").waitFor({ state: "detached" });
  for (const tab of [page, learner]) {
    await tab.reload();
    await tab.locator("#section-notice").waitFor();
    assert.equal(await tab.locator("#board .column").count(), 2);
    assert.equal(await tab.locator("#sectionJump option[value=share], #postSection option[value=share]").count(), 0);
  }
  await learner.locator("#menuButton").click();
  await learner.locator('[data-settings-page="tools"]').click();
  assert.equal(await learner.locator("#sectionVisibilityButton").isVisible(), false);
  await learner.locator("#closeDrawer").click();
  await page.locator("#menuButton").click();
  await page.locator('[data-settings-page="tools"]').click();
  await page.locator("#sectionVisibilityButton").click();
  assert.equal(await page.locator("#sectionVisibilityList input[value=share]").isChecked(), false);
  await page.locator("#hideAllSections").click();
  await page.locator("#saveSectionChange").click();
  await page.locator(".sections-empty button").waitFor();
  await learner.reload();
  await learner.locator(".sections-empty").waitFor();
  assert.equal(await learner.locator("#newPostButton").isDisabled(), true);
  assert.equal(await learner.locator(".sections-empty button").count(), 0);
  await page.locator(".sections-empty button").click();
  await page.locator("#showAllSections").click();
  await page.locator("#sectionVisibilityList input[value=notice]").uncheck();
  await page.locator("#saveSectionChange").click();
  await page.locator("#section-share .card").waitFor();
  await learner.locator("#section-share .card").waitFor();
  await learner.reload();
  await learner.getByRole("heading", { name: "課堂提示" }).waitFor();
  assert.equal(await learner.locator("#section-notice").count(), 0);
  assert.equal(await learner.locator("#board .column").count(), 2);
  assert.deepEqual(errors, []);
});
test("browser: teacher home, selected board, post composer, saved text and refresh", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    page = await pageFor(teacher),
    errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    t.diagnostic(e.message);
  });
  call("createBlankBoard", [
    { operationId: operation(), title: "第二門教師課程" },
  ]);
  await page.goto(service.localUrl);
  await page.locator("#homeGrid .home-card").first().waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "2");
  assert.equal(await page.locator("#loginButton").isVisible(), false);
  await page.goto(service.localUrl + "?view=board");
  await page.locator("#board:not([hidden])").waitFor();
  await page.locator("#newPostButton").click();
  await page.locator("#postTitle").fill("Windows 瀏覽器實測");
  await page.locator("#postBody").fill("在老師電腦保存的貼文");
  await page.locator("#postForm").evaluate((form) => form.requestSubmit());
  await page
    .getByRole("heading", { name: "Windows 瀏覽器實測", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "Windows 瀏覽器實測", exact: true })
    .waitFor();
  assert.equal(
    service.store.board("").data.posts[0].title,
    "Windows 瀏覽器實測",
  );
  assert.deepEqual(errors, []);
  mkdirSync("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/board-browser.png" });
});

test("browser: main entrance code opens selected course and keeps login, post and course after reload", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    course = call("createBlankBoard", [
      { operationId: operation(), title: "代碼選課測試" },
    ]),
    row = service.store.board(course.boardId),
    page = await pageFor({
      sub: "new-student",
      email: "new@example.test",
      name: "新同學",
    });
  row.meta.joinCode = "012345";
  service.store.saveBoard(row);
  // 新學生還沒有課程，只有第一次加入才需要代碼。
  await page.goto(service.localUrl);
  await page.locator("#homeEmpty:not([hidden])").waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "0");
  assert.equal(await page.locator("#homeCreate").isVisible(), false);
  await page.locator("#homeJoin").click();
  await page.locator("#homeJoinCode").fill(" ０１２３４５ ");
  assert.equal(await page.locator("#homeJoinCode").inputValue(), "012345");
  await page.locator("#homeJoinSubmit").click();
  await page.waitForURL(
    (url) => url.searchParams.get("board") === course.boardId,
  );
  await page.locator("#board:not([hidden])").waitFor();
  assert.equal(await page.locator("#loginButton").isVisible(), false);
  await page.locator("#newPostButton").click();
  await page.locator("#postTitle").fill("依代碼選課後投稿");
  await page.locator("#postBody").fill("刷新後保留同一門課的內容。");
  await page.locator("#postForm").evaluate((form) => form.requestSubmit());
  await page
    .getByRole("heading", { name: "依代碼選課後投稿", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "依代碼選課後投稿", exact: true })
    .waitFor();
  assert.equal(new URL(page.url()).searchParams.get("board"), course.boardId);
  assert.equal(service.store.board("").data.posts.length, 0);
  assert.equal(service.store.board(course.boardId).data.posts.length, 1);
});
test("browser: one joined board stays on the dashboard across visits, new sessions and changed code", async (t) => {
  const { service, pageFor } = await browserFixture(t);
  const row = service.store.board("");
  row.meta.joinCode = "876543";
  service.store.saveBoard(row);
  for (let login = 0; login < 2; login++) {
    const page = await pageFor(student);
    for (let visit = 0; visit < 2; visit++) {
      await page.goto(service.localUrl);
      await page.locator("#homeGrid .home-card-open").waitFor();
      assert.equal(new URL(page.url()).search, "");
      assert.equal(await page.locator("#homeTotal").innerText(), "1");
      assert.equal(await page.locator("#board").isVisible(), false);
      assert.equal(await page.locator("#joinPanel").isVisible(), false);
      assert.equal(await page.locator("#homeCreate").isVisible(), false);
      assert.equal(
        await page.locator("#homeGrid .board-delete-button").count(),
        0,
      );
    }
    await page.reload();
    await page.locator("#homeGrid .home-card-open").waitFor();
    await page.locator("#homeGrid .home-card-open").click();
    await page.locator("#board:not([hidden])").waitFor();
    await page.reload();
    await page.locator("#board:not([hidden])").waitFor();
    await page.locator("#teacherHomeButton").click();
    await page.locator("#homeGrid .home-card-open").waitFor();
    await page.locator("#homeJoin").click();
    await page.locator("#homeJoinDialog[open]").waitFor();
    await page.locator("#homeJoinCancel").click();
    assert.equal(await page.locator("#homeJoinDialog").isVisible(), false);
  }
});
test("browser: multiple joined boards show searchable cards and another board can still be joined", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    course = call("createBlankBoard", [
      { operationId: operation(), title: "自然課程" },
    ]),
    otherCourse = call("createBlankBoard", [
      { operationId: operation(), title: "下一門課程" },
    ]);
  service.boards.call(
    course.boardId,
    "joinClass",
    [course.joinCode],
    student,
    service.localUrl,
  );
  const page = await pageFor(student);
  await page.goto(service.localUrl);
  await page.locator("#homeGrid .home-card").nth(1).waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "2");
  assert.equal(
    await page
      .getByRole("link", { name: "開啟看板：下一門課程", exact: true })
      .count(),
    0,
  );
  await page.locator("#homeSearch").fill("自然");
  assert.equal(await page.locator("#homeGrid .home-card").count(), 1);
  await page
    .getByRole("link", { name: "開啟看板：自然課程", exact: true })
    .click();
  await page.waitForURL(
    (url) => url.searchParams.get("board") === course.boardId,
  );
  await page.locator("#board:not([hidden])").waitFor();
  await page.locator("#teacherHomeButton").click();
  await page.locator("#homeJoin:not([disabled])").waitFor();
  await page.locator("#homeJoin").click();
  await page.locator("#homeJoinCode").fill(otherCourse.joinCode);
  await page.locator("#homeJoinSubmit").click();
  await page.waitForURL(
    (url) => url.searchParams.get("board") === otherCourse.boardId,
  );
  await page.locator("#board:not([hidden])").waitFor();
});
test("browser: dashboard network failure offers retry without forcing another class code", async (t) => {
  const { service, pageFor } = await browserFixture(t),
    page = await pageFor(student);
  await page.route("**/api/rpc", (route) =>
    route.request().postDataJSON().name === "listMyBoards"
      ? route.abort()
      : route.continue(),
  );
  await page.goto(service.localUrl);
  await page.locator("#homeRetry:not([hidden])").waitFor();
  assert.equal(await page.locator("#joinPanel").isVisible(), false);
  assert.equal(await page.locator("#homeCreate").isVisible(), false);
  await page.unroute("**/api/rpc");
  await page.locator("#homeRetry").click();
  await page.locator("#homeGrid .home-card-open").waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "1");
});
test("browser: mixed teacher and student roles share one dashboard with per-board management and mobile layout", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    course = call("createBlankBoard", [
      { operationId: operation(), title: "協同教學課程" },
    ]);
  service.boards.call(
    course.boardId,
    "joinClass",
    [course.joinCode],
    student,
    service.localUrl,
  );
  service.store.setSetting("ntpcVerified:" + hash(student.sub), {
    ...student,
    affiliations: [{ role: "教師" }],
  });
  service.boards.call(
    course.boardId,
    "setCoTeacher",
    [
      {
        operationId: operation(),
        action: "add",
        sub: student.sub,
        baseRevision: 1,
      },
    ],
    teacher,
    service.localUrl,
  );
  service.boards.call(
    course.boardId,
    "createBlankBoard",
    [{ operationId: operation(), title: "協同建立課程" }],
    student,
    service.localUrl,
  );
  const page = await pageFor(student);
  await page.goto(service.localUrl);
  await page.locator("#homeGrid .home-card").nth(2).waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "3");
  assert.equal(await page.locator("#homeCreate").isVisible(), true);
  assert.equal(await page.locator("#homeGrid .board-delete-button").count(), 2);
  await page.locator('[data-home-filter="joined"]').click();
  assert.equal(await page.locator("#homeGrid .home-card").count(), 1);
  assert.equal(await page.locator("#homeGrid .board-delete-button").count(), 0);
  await page.locator('[data-home-filter="shared"]').click();
  // 協同教學只含他人擁有的課程；自己新建的課程列於「我擁有的」。
  assert.equal(await page.locator("#homeGrid .home-card").count(), 1);
  assert.equal(await page.locator("#homeGrid h3").innerText(), "協同教學課程");
  await page.locator('[data-home-filter="owned"]').click();
  assert.equal(await page.locator("#homeGrid .home-card").count(), 1);
  assert.equal(await page.locator("#homeGrid h3").innerText(), "協同建立課程");
  await page.locator('[data-home-filter="all"]').click();
  await page.screenshot({
    path: "artifacts/my-boards-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({
    path: "artifacts/my-boards-mobile.png",
    fullPage: true,
  });
});
test("browser: private PDF opens, changes pages, zooms and Escape returns to board", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    page = await pageFor(student),
    assetId = operation();
  call("uploadAttachment", [
    {
      id: assetId,
      name: "兩頁測試.pdf",
      mime: "application/pdf",
      base64: Buffer.from(pdfFixture()).toString("base64"),
    },
  ]);
  call("submitPost", [
    {
      operationId: operation(),
      title: "PDF 教材",
      body: "翻頁縮放測試",
      sectionId: "share",
      attachmentIds: [assetId],
    },
  ]);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    t.diagnostic(e.message);
  });
  await page.goto(service.localUrl + "?view=board");
  await page.getByRole("heading", { name: "PDF 教材", exact: true }).click();
  await page
    .locator('#postViewerCanvas[aria-label="PDF 第 1 頁，共 2 頁"]')
    .waitFor();
  await page.locator("#postViewerPageNext").click();
  await page
    .locator('#postViewerCanvas[aria-label="PDF 第 2 頁，共 2 頁"]')
    .waitFor();
  await page.locator("#postViewerZoom").selectOption("1.5");
  await page.waitForFunction(
    () =>
      parseFloat(document.getElementById("postViewerCanvas").style.width) > 800,
  );
  await page.screenshot({ path: "artifacts/pdf-reader-browser.png" });
  await page.keyboard.press("Escape");
  assert.equal(
    await page.locator("#postViewer").evaluate((e) => e.open),
    false,
  );
  assert.equal(await page.locator("#board").isVisible(), true);
  assert.deepEqual(errors, []);
});
test("browser: student whiteboard opens full size, twelve colors, saved note and close", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    page = await pageFor(student);
  const p = call("submitPost", [
    {
      operationId: operation(),
      title: "便利貼課程",
      body: "一起討論",
      sectionId: "share",
      whiteboardEnabled: true,
    },
  ]);
  await page.goto(service.localUrl + "?view=board");
  await page.locator("#board .sticky-card-preview").first().click();
  await page.locator("#stickyDialog[open]").waitFor();
  assert.equal(await page.locator("#stickyPalette button").count(), 12);
  const bounds = await page.locator("#stickyDialog").boundingBox();
  const viewport = page.viewportSize();
  assert.ok(Math.abs(bounds.width - viewport.width) < 2);
  assert.ok(Math.abs(bounds.height - viewport.height) < 2);
  assert.ok((await page.locator('#stickyViewport').boundingBox()).height >= 100);
  await page.locator("#stickyPalette button").first().click();
  await page.locator("#stickyText").fill("課堂想法 https://example.com/lesson");
  await page.locator("#stickySave").click();
  await page
    .locator('#stickyCanvas a[href="https://example.com/lesson"]')
    .waitFor();
  assert.equal(
    await page.locator("#stickyCanvas a").first().getAttribute("target"),
    "_blank",
  );
  if (phone) await page.tap("#stickyClose");
  else await page.keyboard.press("Escape");
  assert.equal(
    await page.locator("#stickyDialog").evaluate((e) => e.open),
    false,
  );
  await page.reload();
  await page.locator("#board .sticky-card-preview").first().click();
  await page
    .locator('#stickyCanvas a[href="https://example.com/lesson"]')
    .waitFor();
  assert.equal(
    service.store.board("").data.posts.find((x) => x.id === p.id).stickyNotes
      .length,
    1,
  );
});
test("browser: teacher changes word cloud and student receives automatic title/clear updates", async (t) => {
  const { service, call, pageFor } = await browserFixture(t),
    teacherPage = await pageFor(teacher),
    studentPage = await pageFor(student),
    activityId = operation();
  call("createWordCloud", [{ operationId: activityId, title: "同步原題" }]);
  call(
    "submitWordCloud",
    [
      {
        operationId: operation(),
        activityId,
        baseRevision: 0,
        words: ["合作"],
      },
    ],
    student,
  );
  for (const page of [teacherPage, studentPage]) {
    await page.goto(service.localUrl + "?view=board&wordcloud=" + activityId);
    await page.locator("#wordCloudDialog[open]").waitFor();
  }
  await teacherPage.locator("#cloudEditTitle").click();
  await teacherPage.locator("#cloudNewTitle").fill("同步新題");
  const titleStarted = Date.now();
  await teacherPage
    .locator("#cloudTitleForm")
    .evaluate((f) => f.requestSubmit());
  await studentPage
    .locator("#cloudQuestion")
    .filter({ hasText: "同步新題" })
    .waitFor();
  const titleMs = Date.now() - titleStarted;
  assert.equal(service.store.board("").data.wordClouds[0].answers.length, 1);
  await teacherPage.locator("#cloudClearResults").click();
  await teacherPage.locator("#cancelCloudClear").click();
  assert.equal(service.store.board("").data.wordClouds[0].answers.length, 1);
  await teacherPage.locator("#cloudClearResults").click();
  const clearStarted = Date.now();
  await teacherPage.locator("#confirmCloudClear").click();
  await studentPage.locator("#cloudNoAnswers:not([hidden])").waitFor();
  const clearMs = Date.now() - clearStarted;
  assert.equal(service.store.board("").data.wordClouds[0].answers.length, 0);
  assert.ok(titleMs < 5000);
  assert.ok(clearMs < 5000);
  t.diagnostic(
    JSON.stringify({
      localTwoBrowserTitleMs: titleMs,
      localTwoBrowserClearMs: clearMs,
      not250StudentLoadTest: true,
    }),
  );
  assert.equal(await studentPage.locator("#cloudEditTitle").isVisible(), false);
  await studentPage.reload();
  await studentPage
    .locator("#cloudQuestion")
    .filter({ hasText: "同步新題" })
    .waitFor();
});

test("browser: teacher and student shortcut tabs restore identity and always show the board chooser", async (t) => {
  const { service, browser, call } = await browserFixture(t);
  call("createBlankBoard", [
    { operationId: operation(), title: "捷徑第二門課" },
  ]);
  for (const identity of [teacher, student]) {
    const context = await browser.newContext();
    context.setDefaultTimeout(10000);
    const token = randomId();
    service.store.put("session", hash(token), { identity }, 600000);
    const original = await context.newPage();
    await original.goto(service.localUrl + "?view=board");
    await original.evaluate(async (token) => {
      const r = await fetch("/api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-MyPad-Request": "1" },
        body: JSON.stringify({ name: "resumeLogin", args: [token] }),
      });
      if (!r.ok) throw Error("could not establish test session");
    }, token);
    // 與桌面捷徑一樣，新分頁沒有 sessionStorage，只帶同站 Cookie。
    const page = await context.newPage();
    await page.goto(service.localUrl + "?view=home");
    await page.locator("#homeGrid .home-card").first().waitFor();
    assert.equal(
      await page.locator("#homeTotal").innerText(),
      identity === teacher ? "2" : "1",
    );
    assert.equal(await page.locator("#loginButton").isVisible(), false);
    assert.equal(
      await page.evaluate(
        () => JSON.parse(sessionStorage.getItem("mypad:session")).identity.sub,
      ),
      identity.sub,
    );
    assert.equal(
      await page.evaluate(() => document.cookie.includes("mypad_session")),
      false,
    );
    await page.reload();
    await page.locator("#homeGrid .home-card").first().waitFor();
    await page.evaluate(
      async (token) =>
        fetch("/api/rpc", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-MyPad-Request": "1",
          },
          body: JSON.stringify({ name: "logout", args: [token] }),
        }),
      token,
    );
    const loggedOut = await context.newPage();
    await loggedOut.goto(service.localUrl + "?view=home");
    await loggedOut.locator("#loginPanel:not([hidden])").waitFor();
    assert.equal(
      await loggedOut.locator("#boardTitle").innerText(),
      "我的看板",
    );
    assert.equal(await loggedOut.locator("#teacherHome").isVisible(), false);
    await context.close();
  }
});

test("browser: teacher schedules and reopens a post, student wall updates at both limits", async (t) => {
  const { service, call, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher), learner = await pageFor(student);
  const url = service.localUrl + "?view=board";
  const errors = [];
  for (const tab of [page, learner]) tab.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.locator("#newPostButton").click();
  await page.locator("#postTitle").fill("限時公布");
  await page.locator("#postBody").fill("課程解答");
  await page.locator("#postTimePanel summary").click();
  const time = (delay) => new Date(Date.now() + 28800000 + delay).toISOString().slice(0, 19);
  const start = page.locator("#postStartAt"), end = page.locator("#postEndAt");
  await start.fill(time(10000));
  await end.fill(time(3000));
  assert.match(await page.locator("#postTimeError").innerText(), /晚於/);
  await page.locator("#submitButton").click();
  assert.equal(call("getBoard").posts.length, 0);
  await start.fill(time(5500));
  await end.fill(time(9500));
  await page.locator("#submitButton").click();
  await page.locator(".scheduled-posts").waitFor();
  await learner.goto(url);
  await learner.locator("#section-share").waitFor();
  const card = (tab) => tab.locator("#board .card").filter({ hasText: "限時公布" });
  assert.equal(await card(learner).count(), 0);
  assert.equal(await learner.locator(".scheduled-posts").count(), 0);
  assert.equal(await learner.locator("#postTimePanel").isVisible(), false);
  await Promise.all([card(learner).waitFor(), card(page).waitFor()]);
  await Promise.all([card(learner).waitFor({ state: "detached" }), card(page).waitFor({ state: "detached" })]);
  assert.equal(call("getBoard", [], student).posts.length, 0);
  await page.reload();
  await page.locator(".scheduled-posts summary").click();
  await page.locator(".scheduled-row button").first().click();
  assert.ok(await end.inputValue());
  await page.locator("#postTimeClear").click();
  await page.locator("#submitButton").click();
  await card(page).waitFor();
  assert.equal(call("getBoard", [], student).posts[0].body, "課程解答");
  assert.deepEqual(errors, []);
});

test("browser: all four layouts work and the menu stays on the right", async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher), url = service.localUrl + "?view=board";
  for (const [sectionId,title] of [["share","自然觀察"],["share","第二組的紀錄"],["question","分享與討論"]]) {
    call("submitPost", [{operationId: operation(),sectionId,title,body:"討論今天的課程內容，記錄你的觀察與發現。"}]);
  }
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const $ = selector => page.locator(selector);
  await page.goto(url);
  await $('#section-share .card').first().waitFor();
  const ids = () => $('#board .card').evaluateAll(nodes => nodes.map(n => n.dataset.postId));
  const original = await ids();
  assert.ok(original.length > 1);
  const tab = name => $('[data-settings-page="' + name + '"]');
  const select = async layout => {
    await $('#boardLayout-' + layout).check();
    await $('#board[data-layout="' + layout + '"]').waitFor();
    await $('#appearanceStatus').filter({hasText: '已保存'}).waitFor();
    assert.deepEqual((await ids()).sort(), [...original].sort());
  };
  await $('#menuButton').click();
  for (const width of [1440, 1130, 768, 390]) {
    await page.setViewportSize({width, height: 900});
    const qr = await $('#classAccessLabel').evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const btn = el.closest('button');
      return { lines: range.getClientRects().length, clipped: btn.scrollWidth > btn.clientWidth + 1 };
    });
    assert.deepEqual(qr, { lines: 1, clipped: false });
    const centers = await $('.settings-nav button:visible > span[aria-hidden="true"]').evaluateAll(
      (icons, vertical) => icons.map(icon => {
        const box = icon.getBoundingClientRect();
        return vertical ? box.left + box.width / 2 : box.top + box.height / 2;
      }), width > 680
    );
    assert.ok(centers.length > 1 && Math.max(...centers) - Math.min(...centers) < 0.5,
      'menu icon centers at ' + width + 'px: ' + centers.join(', '));
    let prev;
    for (const name of ['features','schedule','tools','classroom','account','appearance']) {
      await tab(name).click();
      const box = await $('#functionDrawer').boundingBox();
      assert.ok(width - (box.x + box.width) <= width * .021);
      if (prev) assert.deepEqual(box, prev);
      prev = box;
    }
    const fits = await $('.drawer-body').evaluate(n => n.scrollWidth <= n.clientWidth + 1);
    assert.ok(fits, 'appearance overflow ' + width);
  }
  await page.setViewportSize({width: 1440, height: 900});
  for (const layout of ['wall','table','timeline','columns']) {
    await select(layout);
    if (layout === 'wall') assert.equal(await $('.wall-posts .wall-section-name').count(), original.length);
    if (layout === 'table') {
      assert.equal(await $('.card[role="row"]').count(), original.length);
      assert.ok(await $('#section-share [role="table"]').isVisible());
      assert.equal(await $('#section-share [role="columnheader"]').count(), 5);
    }
    if (layout === 'timeline') assert.equal(await $('.timeline-date').count(), original.length);
    await $('#closeDrawer').click();
    if (layout === 'timeline') {
      await page.setViewportSize({width:390,height:844});
      const step = await $('.timeline-entry').first().evaluate(el => el.getBoundingClientRect().width + 20);
      await $('#boardScrollRight').click();
      await page.waitForFunction(x => Math.abs(document.getElementById('board').scrollLeft - x) < 2, step);
      await $('#boardScrollLeft').click();
      await page.waitForFunction(() => document.getElementById('board').scrollLeft < 2);
      await page.setViewportSize({width:1440,height:900});
    }
    await $('#board .card .post-open').first().click();
    await $('#postViewer').waitFor();
    assert.equal(await $('#postViewerCard .post-open:visible').count(), 0);
    assert.ok(await $('#postViewerCard').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await $('#closePostViewer').click();
    await $('#menuButton').click();
    await tab('appearance').click();
  }
  assert.deepEqual(await ids(), original);
  await tab('tools').click();
  await $('#sectionVisibilityButton').click();
  await $('#manageSectionDialog').waitFor();
  const panel = await $('#manageSectionDialog').boundingBox();
  assert.ok(Math.abs(1440 - panel.x - panel.width - 1440 * .02) <= 1);
  await page.keyboard.press('Escape');
  await $('#manageSectionDialog').waitFor({state:'hidden'});
  assert.deepEqual(errors, []);
  await $('#section-share .column-menu summary').click();
  await page.getByRole("button", { name: "隱藏欄位", exact: true }).click();
  await $('#section-share').waitFor({state:'detached'});
  await $('#menuButton').click();
  await tab('appearance').click();
  for (const layout of ['wall','timeline','table']) {
    await $('#boardLayout-' + layout).check();
    await $('#board[data-layout="' + layout + '"]').waitFor();
    await $('#appearanceStatus').filter({hasText:'已保存'}).waitFor();
    assert.equal(await $('#board .card').count(), 1);
    assert.equal(await $('#board .card h3').first().innerText(), '分享與討論');
  }
  await page.reload();
  await $('#board[data-layout="table"] #section-question .card').first().waitFor();
  const learner = await pageFor(student);
  await learner.goto(url);
  await learner.locator('#board[data-layout="table"] #section-question .card').first().waitFor();
  assert.equal(await learner.locator('#board .card').count(), 1);
  await learner.locator('#menuButton').click();
  assert.equal(await learner.locator('[data-settings-page="appearance"]').isHidden(), true);
  assert.equal(call('getBoard', [], student).appearance.boardLayout, 'table');
  assert.equal(service.store.board('').data.posts.length, original.length);
  assert.deepEqual(errors, []);
});

test("學生總表、自動分組與跨組欄位的新增入口", async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const code = service.store.board("").meta.joinCode;
  for (let i = 2; i < 36; i++) {
    call("joinClass", [code], { sub: "member-" + i, email: i + "@example.test", name: "學員" + i });
  }
  const page = await pageFor(teacher);
  const url = service.localUrl + "?view=board";
  await page.goto(url);
  await page.click("#menuButton");
  await page.click('[data-settings-page="classroom"]');
  await page.click("#groupsButton");
  await page.waitForFunction(() => document.querySelectorAll("#groupStudents .group-student").length === 35);
  await page.locator("#groupStudents input").first().check();
  await page.fill("#groupNewName", "尚未儲存的組名");
  call("joinClass", [code], { sub: "member-36", email: "36@example.test", name: "學員36" });
  await page.waitForFunction(() => document.querySelectorAll("#groupStudents .group-student").length === 36);
  assert.equal(await page.locator("#groupStudents input").first().isChecked(), true);
  assert.equal(await page.inputValue("#groupNewName"), "尚未儲存的組名");
  assert.match(await page.innerText("#groupJoinedCount"), /36/);
  await page.fill("#groupCount", "6");
  await page.selectOption("#groupMethod", "sequential");
  await page.click("#groupAuto");
  await page.waitForFunction(() => document.querySelectorAll("#groupCounts .group-tag").length === 6);
  const rows = page.locator("#groupStudents .group-student");
  assert.match(await rows.first().innerText(), /小安[\s\S]*第1組/);
  assert.match(await rows.nth(6).innerText(), /第2組/);
  assert.equal((await page.locator("#groupCounts .group-tag").allTextContents()).filter(x => /6 人/.test(x)).length, 6);
  await page.click("#groupsDialog details summary");
  for (const width of [1366, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const issues = await page.locator("#groupsDialog").evaluate(dialog => {
      const issues = [];
      if (dialog.scrollWidth > dialog.clientWidth + 1) issues.push("dialog");
      const fields = [...dialog.querySelectorAll("button, input, select")].filter(e => e.getClientRects().length);
      for (const [i, el] of fields.entries()) {
        const a = el.getBoundingClientRect();
        if (a.left < 0 || a.right > innerWidth + 1) issues.push(el.id + ": overflow");
        for (const other of fields.slice(i + 1)) {
          if (el.closest("#groupStudents") || other.closest("#groupStudents")) continue;
          const b = other.getBoundingClientRect();
          if (Math.min(a.right,b.right) > Math.max(a.left,b.left) + 1 &&
              Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top) + 1) issues.push(el.id + " / " + other.id);
        }
      }
      return issues;
    });
    assert.deepEqual(issues, [], width + "px " + issues.join(", "));
  }
  const studentPage = await pageFor(student);
  await studentPage.goto(url);
  await studentPage.waitForSelector(".group-column-badge");
  const restricted = call("getStudentGroups").sections.filter(s => s.groupId);
  assert.equal(restricted.length, 6);
  for (const [i, section] of restricted.entries()) {
    const key = section.id;
    assert.equal(await studentPage.locator('[data-section-id="' + key + '"] button.add').count(), i === 0 ? 1 : 0);
    if (i > 0) assert.equal(await studentPage.locator('[data-section-id="' + key + '"] .empty').innerText(), "目前尚無貼文。");
    assert.equal(await studentPage.locator('#postSection option[value="' + key + '"]').count(), i === 0 ? 1 : 0);
    assert.equal(await page.locator('[data-section-id="' + key + '"] button.add').count(), 1);
  }
  assert.throws(() => call("submitPost", [{operationId: operation(), title: "越組", body: "測試",
    sectionId: restricted[1].id}], student), e => e.code === "GROUP_POST_FORBIDDEN");
  await page.selectOption("#groupMethod", "random");
  await page.click("#groupAuto");
  await page.click("#groupAutoCancel");
  assert.match(await rows.first().innerText(), /第1組/);
  await page.click("#groupAuto");
  await page.click("#groupAutoConfirm");
  await page.waitForFunction(() => !document.getElementById("groupAuto").disabled);
  assert.equal(call("getStudentGroups").sections.filter(s => s.groupId).length, 6);
  assert.equal(call("getStudentGroups").students.filter(s => s.groupId).length, 36);
});

test("教師切換名單、移除與還原正式學生，保留作品並立即撤銷投稿權限", async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const work = {operationId: operation(), title:'保留', body:'練習', sectionId:'share'};
  call('submitPost',[work],student);
  const page = await pageFor(teacher);
  await page.goto(service.localUrl+'?view=board');
  await page.click('#menuButton');
  await page.click('[data-settings-page="classroom"]');
  await page.click('#groupsButton');
  const rows = page.locator('#groupStudents .group-member-row');
  await rows.first().locator('input').check();
  await page.click('#groupsPractice');
  await rows.nth(11).waitFor();
  assert.ok(await page.isDisabled('#groupAssign'));
  // 未勾選時僅在分頁試教，不改動正式看板與名單。
  await page.uncheck('#groupAutoSections');
  await page.click('#groupAuto');
  await page.waitForSelector('#groupStudents .assigned');
  assert.equal(call('getStudentGroups').groups.length,0);
  await page.click('#groupsReal');
  await page.waitForSelector('#groupStudents strong:has-text("小安")');
  assert.equal(await rows.count(),1);
  await rows.first().locator('button').click();
  assert.match(await page.innerText('#groupMemberMessage'),/保留/);
  await page.click('#groupMemberConfirm');
  await page.click('#groupRemovedTitle');
  assert.equal(await rows.count(),0);
  assert.equal(call('getStudentGroups').removedStudents.length,1);
  assert.throws(()=>call('submitPost',[{...work,operationId:operation()}],student),{code:'JOIN_REQUIRED'});
  assert.throws(()=>call('joinClass',[service.store.board('').meta.joinCode],student),{code:'MEMBER_REMOVED'});
  await page.click('#groupRemovedRows button');
  await page.click('#groupMemberConfirm');
  await rows.first().waitFor();
  assert.equal(call('getStudentGroups').removedStudents.length,0);
  assert.ok(call('getBoard',[],student).posts.some(p=>p.title==='保留'));
});

// 測試學生名單：獨立分頁副本
test("12 位測試學生切換、投稿、返回教師與窄螢幕排版", async t => {
  const { service, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  const original = JSON.stringify(service.store.board('').data);
  await page.goto(service.localUrl + '?view=board');
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); t.diagnostic(error.stack); });
  page.setDefaultTimeout(10000);
  const widths = [1440, 1024, 820, 768, 681, 680, 375, 320];
  async function checkSwitch() {
    for (const width of widths) {
      await page.setViewportSize({width, height: 800});
      // 旋轉或縮小視窗後，等候「更多」選單移動原按鈕。
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      const issue = await page.locator('#testStudentButton').evaluate(el => {
        const a = el.getBoundingClientRect();
        if (a.left < 0 || a.right > innerWidth+1 || el.scrollWidth > el.clientWidth+1) return '按鈕超出範圍';
        for (const other of document.querySelectorAll('.topbar button, .topbar .account-identity')) {
          if (other === el || !other.getClientRects().length) continue;
          const b = other.getBoundingClientRect();
          if (other.matches('button')) {
            if (Math.abs(a.y + a.height/2 - b.y - b.height/2) > 1) return '功能按鈕換行 ' + other.id;
            if (b.left < 0 || b.right > innerWidth+1) return '功能按鈕超出範圍 ' + other.id;
          }
          if (Math.min(a.right,b.right) > Math.max(a.left,b.left) &&
              Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top)) return other.innerText;
        }
        return '';
      });
      assert.equal(issue,'',width + 'px 按鈕重疊或超出範圍 ' + issue);
    }
  }
  await page.waitForSelector('#testStudentButton:visible');
  await checkSwitch();
  await page.setViewportSize({width: 1200, height: 800});
  await page.waitForSelector('#teacherHomeButton:visible');
  // 長帳號仍只佔姓名下方的一行，且畫布可從頁首一直落筆到頁尾。
  assert.ok(await page.evaluate(() => {
    const name = document.getElementById('accountName'), email = document.getElementById('accountEmail');
    const saved = [email.textContent, email.hidden];
    email.textContent = 'Google Drive：' + 'teacher@example.test'.repeat(5);
    email.hidden = false;
    const a = name.getBoundingClientRect(), b = email.getBoundingClientRect();
    const fits = a.height > 0 && a.bottom <= b.top && b.height > 0 && b.height <= 20 &&
      b.right <= document.getElementById('teacherHomeButton').getBoundingClientRect().left;
    [email.textContent, email.hidden] = saved;
    return fits;
  }));
  await page.click('#wallInkButton');
  assert.ok(await page.evaluate(() => {
    const root = document.getElementById('wallInkLayer').shadowRoot;
    return [3, innerWidth-3].every(x => [3, innerHeight-3].every(y => root.elementFromPoint(x,y)?.id === 'ink'));
  }));
  await page.click('#wallInkButton');
  const teacherName = await page.innerText('#accountName');
  const stored = await page.evaluate(() => sessionStorage.getItem('mypad:session'));
  await page.click('#menuButton');
  await page.click('[data-settings-page="classroom"]');
  await page.click('#testStudentMenu');
  const list = page.locator('#testStudentList button');
  assert.equal(await list.count(), 12);
  assert.equal(await list.filter({hasText:'已登入'}).count(), 12);
  for (const width of widths) {
    await page.setViewportSize({width, height: 800});
    const issues = await page.locator('#testStudentDialog').evaluate(dialog => {
      const issues = [];
      const controls = [...dialog.querySelectorAll('button, select')].filter(el => el.getClientRects().length);
      if (dialog.scrollWidth > dialog.clientWidth + 1) issues.push('overflow');
      for (const [i, el] of controls.entries()) {
        const a = el.getBoundingClientRect();
        if (a.left < 0 || a.right > innerWidth + 1) issues.push(el.innerText);
        for (const other of controls.slice(i+1)) {
          const b = other.getBoundingClientRect();
          if (Math.min(a.right,b.right) + 7 > Math.max(a.left,b.left) &&
              Math.min(a.bottom,b.bottom) + 7 > Math.max(a.top,b.top)) issues.push(el.innerText + '/'+other.innerText);
        }
      }
      return issues;
    });
    assert.deepEqual(issues, [], width + 'px ' + issues.join(','));
  }
  // 練習分組測試開始
  await page.click('#testStudentGroups');
  const rows = page.locator('#groupStudents .group-member-row');
  await rows.nth(11).waitFor();
  assert.equal(await rows.count(),12);
  assert.equal(await page.getAttribute('#groupsPractice','aria-pressed'),'true');
  await page.fill('#groupCount','3');
  // 未勾選時僅在分頁試教，不改動正式看板與名單。
  await page.uncheck('#groupAutoSections');
  await page.click('#groupAuto');
  await page.waitForSelector('#groupStudents .group-tag.assigned');
  const tags = page.locator('#groupStudents .group-tag');
  assert.deepEqual(await tags.allTextContents(),['第1組','第2組','第3組'].flatMap(g=>Array(4).fill(g)));
  for (const width of [320, 375, 820, 1200]) {
    await page.setViewportSize({width,height:800});
    const ok = await page.locator('#groupsDialog').evaluate(dialog=>{
      const row = dialog.querySelector('.group-member-row');
      const label = row.querySelector('label').getBoundingClientRect();
      const remove = row.querySelector('button').getBoundingClientRect();
      const a = dialog.querySelector('#groupsReal').getBoundingClientRect();
      const b = dialog.querySelector('#groupsPractice').getBoundingClientRect();
      return dialog.scrollWidth <= dialog.clientWidth + 1 &&
        (remove.left >= label.right + 4 || remove.top >= label.bottom + 4) &&
        (b.left >= a.right + 4 || b.top >= a.bottom + 4) && remove.right <= innerWidth;
    });
    assert.ok(ok,width+'px 分組名單或按鈕超出範圍或重疊');
  }
  await rows.last().locator('button').click();
  await page.click('#groupMemberCancel');
  assert.equal(await rows.count(),12);
  await rows.last().locator('button').click();
  await page.click('#groupMemberConfirm');
  await page.click('#groupRemovedTitle');
  assert.equal(await rows.count(),11);
  await page.click('#groupTryStudent');
  assert.equal(await list.count(),11);
  assert.equal(await list.filter({hasText:'測試學生 12'}).count(),0);
  await page.click('#testStudentGroups');
  await page.click('#groupRemovedTitle');
  await page.click('#groupRemovedRows button');
  await page.click('#groupMemberConfirm');
  await rows.nth(11).waitFor();
  assert.equal(await tags.last().innerText(),'未分組');
  await rows.last().locator('input').check();
  await page.selectOption('#groupAssignTarget',{index:2});
  await page.click('#groupAssign');
  await page.click('#groupTryStudent');
  assert.equal(await page.inputValue('#testStudentGroup'),'assigned');
  assert.match(await list.nth(11).innerText(),/第2組/);
  await list.nth(11).click();
  await page.waitForSelector('body.testing-student #testStudentButton:enabled');
  assert.match(await page.innerText('#testStudentButton'), /返回授課教師/);
  assert.equal(await page.innerText('#accountName'), '測試學生 12');
  assert.equal(await page.isVisible('#teacherHomeButton'), false);
  assert.equal(await page.isVisible('#studentViewButton'), false);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('mypad:session')), stored);
  await checkSwitch();
  await page.click('#newPostButton');
  await page.fill('#postTitle', '學生模擬作品');
  await page.fill('#postBody', '只在練習副本');
  await page.click('#submitButton');
  await page.locator('#board').getByText('學生模擬作品', {exact:true}).first().waitFor();
  await page.click('#testStudentButton');
  await page.waitForSelector('#studentViewButton:visible');
  assert.equal(await page.innerText('#accountName'), teacherName);
  assert.doesNotMatch(await page.innerText('#board'), /學生模擬作品/);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('mypad:session')), stored);
  await page.setViewportSize({width: 1024, height: 780});
  await page.click('#testStudentButton');
  await list.first().click();
  await page.waitForSelector('body.testing-student #testStudentButton:enabled');
  assert.equal(await page.innerText('#accountName'), '測試學生 01');
  await page.click('#testStudentButton');
  await page.waitForSelector('#studentViewButton:visible');
  await page.click('#testStudentButton');
  page.once('dialog', d => d.accept());
  await page.click('#testStudentReset');
  await page.locator('#testStudentStatus').getByText('已清除本頁練習內容。').waitFor();
  await list.last().click();
  await page.waitForSelector('body.testing-student #testStudentButton:enabled');
  assert.doesNotMatch(await page.innerText('#board'), /學生模擬作品/);
  await page.click('#testStudentButton');
  await page.waitForSelector('#studentViewButton:visible');
  await page.click('#studentViewButton');
  await page.waitForSelector('body.student-preview #studentViewButton:enabled');
  assert.equal(await page.isVisible('#testStudentButton'), false);
  await page.click('#studentViewButton');
  await page.waitForSelector('#testStudentButton:visible');
  assert.equal(await page.innerText('#accountName'), teacherName);
  assert.deepEqual(errors, []);
  assert.equal(JSON.stringify(service.store.board('').data), original);
  const real = await pageFor(student);
  await real.goto(service.localUrl + '?view=board');
  await real.waitForSelector('#board:visible');
  assert.equal(await real.isVisible('#testStudentButton'),false);
});

test('COL-07 透過教師畫筆上傳底圖、PDF 換頁，重開後學生可見底圖但無設定權', async t => {
  const { service, call, pageFor } = await browserFixture(t);
  call('setBoardSetting', [{ operationId: operation(), key: 'sketchBoard', enabled: true, baseRevision: 1 }]);
  const url = service.localUrl + '?view=board';
  const page = await pageFor(teacher);
  await page.goto(url);
  await page.click('#wallInkButton');
  await page.click('#sketchLaunch');
  await page.setInputFiles('#sketchFile', { name: '圖.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4AWP8DwQMQMDEAAUAPfgEADYYS7QAAAAASUVORK5CYII=', 'base64') });
  await page.locator('#sketchBackground[href]').waitFor({ state: 'attached' });
  await page.fill('#sketchTitle', '底圖課程');
  await page.click('#sketchSave');
  await page.locator('#board .sketchCard image[href]').waitFor({ state: 'attached' });
  await page.click('#board .sketchCard');
  await page.setInputFiles('#sketchFile', {
    name: '兩頁.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdfFixture()),
  });
  await page.fill('#sketchPageDialog input', '2');
  await page.getByRole('button', { name: '使用此頁' }).click();
  await page.locator('#sketchZoom:enabled').waitFor();
  await page.locator('#sketchZoom').press('End');
  await page.locator('#sketchSave:enabled').click();
  const learner = await pageFor(student);
  await learner.goto(url);
  await learner.click('#board .sketchCard');
  await learner.locator('#sketchBackground[href]').waitFor({ state: 'attached' });
  assert.equal(await learner.locator('#sketchBackground').getAttribute('width'), '6000');
  assert.equal(await learner.locator('#sketchChoose').isVisible(), false);
  const p = call('getBoard').posts.find(p => p.sketch);
  assert.equal(p.sketch.backgroundRevision, 2);
  assert.equal(p.sketch.background.zoom, 500);
  assert.equal(p.attachments.length, 0);
});

test('COL-02 從貼文選取單張便利貼，取消與確認均不會誤刪貼文', async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const postId = operation();
  call('submitPost', [{ operationId: postId, sectionId: 'share', title: '討論課', body: '原貼文', whiteboardEnabled: true }]);
  for (const body of ['甲', '乙']) call('saveStickyNote', [{
    operationId: operation(), postId, kind: 'add', x: 30, y: 40, width: 310, height: 290, color: 'blue', body,
  }], student);
  const page = await pageFor(teacher);
  await page.goto(service.localUrl + '?view=board');
  await page.click('#board .sticky-choose-delete');
  await page.click('#stickyCancelDelete');
  assert.equal(call('getStickyBoard', [postId]).notes.length, 2);
  await page.click('#stickyDialog .sticky-choose-delete');
  await page.selectOption('#stickyDeleteConfirm select', { index: 1 });
  assert.equal(await page.textContent('.sticky-delete-preview'), '乙');
  await page.click('#stickyConfirmDelete');
  await page.getByText('1 張便利貼', { exact: true }).waitFor();
  await page.click('#stickyClose');
  await page.reload();
  await page.locator('#board .sticky-card-preview').waitFor();
  assert.deepEqual(call('getStickyBoard', [postId]).notes.map(n => n.body), ['甲']);
  assert.equal(call('getBoard').posts.find(p => p.id === postId).body, '原貼文');
});

test('COL-02 教師編輯貼文時整區刪除，取消、確認、重載及學生權限', async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const postId = operation();
  call('submitPost', [{ operationId: postId, sectionId: 'share', title: '討論課', body: '原貼文', whiteboardEnabled: true }]);
  for (const body of ['甲', '乙']) call('saveStickyNote', [{
    operationId: operation(), postId, kind: 'add', x: 30, y: 40, width: 310, height: 290, color: 'blue', body,
  }], student);
  const page = await pageFor(teacher);
  page.setDefaultTimeout(8000);
  await page.goto(service.localUrl + '?view=board');
  await page.click('#board .post-menu summary');
  await page.getByRole('button', {name: '編輯貼文', exact: true}).click();
  const button = page.locator('#stickyComposerHint .sticky-remove-board');
  await button.click();
  assert.match(await page.innerText('.sticky-remove-confirm'), /全部 2 張/);
  await page.click('.sticky-remove-confirm .quiet');
  assert.equal(call('getStickyBoard', [postId]).notes.length, 2);
  await page.fill('#postBody', '其他內容保留');
  await button.click();
  await page.click('.sticky-remove-confirm .danger');
  await button.waitFor({state: 'hidden'});
  assert.equal(await page.inputValue('#postBody'), '其他內容保留');
  await page.click('#submitButton');
  await page.locator('#editorOverlay').waitFor({state:'hidden'});
  await page.reload();
  await page.locator('#board .post-menu').first().waitFor();
  const p = call('getBoard').posts.find(x => x.id === postId);
  assert.equal(p.whiteboardEnabled, false);
  assert.equal(p.body, '其他內容保留');
  assert.equal(p.stickyCount, 0);
  assert.equal(await page.locator('#board .sticky-card-preview').count(), 0);
  const learner = await pageFor(student);
  await learner.goto(service.localUrl + '?view=board');
  await learner.click('#newPostButton');
  await learner.click('#stickyTool');
  await learner.click('#stickyClose');
  assert.equal(await learner.locator('.sticky-remove-board:visible').count(), 0);
});

test('COL-02 新增貼文時刪除草稿整區，重新加入不復活', async t => {
  const { service, pageFor } = await browserFixture(t);
  const page = await pageFor(teacher);
  page.setDefaultTimeout(8000);
  await page.goto(service.localUrl + '?view=board');
  await page.click('#newPostButton');
  await page.fill('#postTitle', '我的草稿');
  await page.click('#stickyTool');
  await page.locator('#stickyPalette button').first().click();
  await page.fill('#stickyText', '3210');
  await page.click('#stickySave');
  await page.click('#stickyClose');
  await page.click('#stickyComposerHint .sticky-remove-board');
  await page.click('.sticky-remove-confirm .danger');
  assert.equal(await page.inputValue('#postTitle'), '我的草稿');
  assert.equal(await page.isVisible('#stickyComposerHint'), false);
  await page.click('#stickyTool');
  await page.click('#stickyClose');
  assert.match(await page.innerText('#stickyDraftPreview'), /0 張/);
});

test('COL-02 教師自己的貼文和他人貼文都能在卡片直接刪除整個便利貼白板', async t => {
  const { service, call, pageFor } = await browserFixture(t);
  const teacherPost = operation(), studentPost = operation();
  for (const [postId, user] of [[teacherPost,teacher], [studentPost,student]]) {
    call('submitPost', [{operationId:postId, sectionId:'share', title:'請貼文貼上個便利貼白板', body:'請發布便利貼貼文，共作共享你的看法。', whiteboardEnabled:true}], user);
    if (user === student) call('moderatePost',[postId,'published',1]);
    call('saveStickyNote', [{operationId:operation(), postId, kind:'add', x:35, y:65, width:310, height:260, color:'pink', body:'貼上你的想法'}], user);
  }
  const page = await pageFor(teacher);
  if (!phone) await page.setViewportSize({width:390, height:844});
  await page.goto(service.localUrl + '?view=board');
  const cardFor = postId => page.locator('#board .card[data-post-id="' + postId + '"]');
  for (const postId of [teacherPost,studentPost]) {
    const card = cardFor(postId);
    const controls = card.locator('.sticky-card-actions');
    await controls.waitFor();
    assert.deepEqual(await controls.locator('button').allTextContents(), ['刪除單張便利貼','刪除整個便利貼白板']);
    assert.ok(await controls.evaluate(el => el.scrollWidth <= el.clientWidth+1 &&
      [...el.children].every(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth+1)));
    await controls.evaluate(el => el.scrollIntoView({block:'center',inline:'center'}));
    await page.waitForTimeout(220);
    assert.ok(await controls.evaluate(el => [...el.children].every(b => {
      const r = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
    })));
    const remove = controls.locator('.sticky-remove-board');
    await remove.click();
    assert.match(await page.innerText('.sticky-remove-confirm'), /全部 1 張/);
    assert.equal(await page.isVisible('#editorOverlay'),false);
    await page.click('.sticky-remove-confirm .quiet');
    assert.equal(call('getStickyBoard',[postId]).notes.length,1);
    await remove.click();
    await page.click('.sticky-remove-confirm .danger');
    await controls.waitFor({state:'detached'});
    assert.equal(call('getBoard').posts.find(p=>p.id===postId).whiteboardEnabled,false);
    if (postId === teacherPost) assert.equal(call('getStickyBoard',[studentPost]).notes.length,1);
  }
  await page.reload();
  for (const id of [teacherPost, studentPost]) {
    await cardFor(id).waitFor();
    assert.match(await cardFor(id).innerText(),/共作共享/);
    assert.equal(await cardFor(id).locator('.sticky-card-preview').count(),0);
  }
});
