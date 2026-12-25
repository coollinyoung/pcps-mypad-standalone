/** 真實瀏覽器 + 明確模擬的新北回應；只測 MyPad 流程，不代表官方帳號已登入。 */
import test from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";
import jsQR from "jsqr";
const phone = process.env.MYPAD_IPHONE;
async function home(page) {
  if (!await page.isVisible("#teacherHomeButton")) await page.locator(".map-more").click();
  await page.click("#teacherHomeButton");
}
// 教師及學生各自使用獨立的瀏覽器資料，從教師實際畫布讀取目的地。
async function scan(service, page, owner, url) {
  const token = randomId();
  service.store.put("session", hash(token), { identity: owner }, 600000);
  const ctx = await page.context().browser().newContext(devices[phone]);
  try {
    await ctx.addInitScript(({ token, identity }) => sessionStorage.setItem("mypad:session", JSON.stringify({ token, identity })), { token, identity: owner });
    const teacherPage = await ctx.newPage();
    teacherPage.setDefaultTimeout(9000);
    await teacherPage.goto(url);
    await teacherPage.tap("#menuButton");
    await teacherPage.tap("#classAccessButton");
    await teacherPage.waitForSelector("#downloadQRImage:enabled");
    const { pixels, width, height } = await teacherPage.locator("#qrCanvas").evaluate(canvas => {
      const {width, height} = canvas;
      return {pixels: Array.from(canvas.getContext("2d").getImageData(0, 0, width, height).data), width, height};
    });
    const decoded = jsQR(Uint8ClampedArray.from(pixels), width, height)?.data;
    assert.equal(decoded, url);
    return decoded;
  } finally { await ctx.close(); }
}
import { mkdirSync } from "node:fs";
import path from "node:path";
import { startServer } from "../src/server/server.mjs";
import { randomId, hash } from "../src/server/database.mjs";
import { OPENID_NS, NTPC_ENDPOINT } from "../src/server/ntpc-openid.mjs";
import { temporary, vault, teacher } from "./helpers.mjs";

async function environment(t, blank = false, role = "教師") {
  const service = await startServer({
    directory: temporary(),
    dist: path.resolve("dist"),
    port: 0,
    host: "127.0.0.1",
    vault,
    authOptions: { verifyNtpc: async () => true },
  });
  t.after(() => service.close());
  if (!blank) {
    service.boards.initialize(teacher);
  }
  const browser = phone ? await webkit.launch() : await chromium.launch({ channel: "chrome", headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage(phone ? devices[phone] : {
    viewport: { width: 1280, height: 900 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://openid.ntpc.edu.tw/**", (route) => {
    const original = new URL(route.request().url()),
      target = new URL(original.searchParams.get("openid.return_to"));
    const p = {
      "openid.ns": OPENID_NS,
      "openid.mode": "id_res",
      "openid.op_endpoint": NTPC_ENDPOINT,
      "openid.return_to": target.href,
      "openid.claimed_id": "https://openid.ntpc.edu.tw/fake-ui-user",
      "openid.identity": "https://openid.ntpc.edu.tw/fake-ui-user",
      "openid.assoc_handle": "fake",
      "openid.response_nonce": new Date().toISOString() + randomId(),
      "openid.sig": "fake-test-signature",
      "openid.ns.sreg": "http://openid.net/extensions/sreg/1.1",
      "openid.sreg.fullname": role === "學生" ? "新北測試學生" : "新北測試老師",
      "openid.sreg.email": role === "學生" ? "" : "test@example.test",
      "openid.sreg.timezone": JSON.stringify([{ role, name: "測試學校" }]),
    };
    p["openid.signed"] = Object.keys(p)
      .filter((k) => !["openid.ns", "openid.mode", "openid.sig"].includes(k))
      .map((k) => k.slice(7))
      .join(",");
    for (const [k, v] of Object.entries(p)) target.searchParams.set(k, v);
    return route.fulfill({
      contentType: "text/html;charset=utf-8",
      body: `<h1>模擬新北驗證頁</h1><a id="test-return" href="${target.href.replaceAll("&", "&amp;")}">完成測試驗證</a>`,
    });
  });
  return { service, page, errors };
}

test("browser: NTPC owner begins immediately, hides login after success and survives refresh", async (t) => {
  const { service, page, errors } = await environment(t, true);
  const url = service.auth.prepareNtpcOwner(service.localUrl.slice(0, -1));
  await page.goto(url);
  await page.locator("#test-return").waitFor();
  await page.locator("#test-return").click();
  await page.locator("#homeGrid .home-card").first().waitFor();
  assert.equal(await page.locator("#ntpcLoginButton").isVisible(), false);
  assert.equal(await page.locator("#loginButton").isVisible(), false);
  assert.equal(await page.locator("#accountName").innerText(), "新北測試老師");
  await page.reload();
  await page.locator("#homeGrid .home-card").first().waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "1");
  assert.equal(service.store.setting("owner").authProvider, "ntpc");
  // 教師明確從課程連結重新登入，仍保留課程目的地。
  await page.locator("#homeLogout").click();
  // 等登出 RPC 及本機狀態清除完成，避免慢速裝置先導頁、沿用舊工作階段。
  await page.locator("#ntpcLoginButton:enabled").waitFor({state:"visible"});
  await page.goto(service.localUrl + "?view=board");
  await page.locator("#ntpcLoginButton")[phone ? "tap" : "click"]();
  await page.locator("#test-return").click();
  await page.locator("#board:not([hidden])").waitFor();
  assert.equal(await page.locator("#teacherHome").isVisible(), false);
  await home(page);
  await page.waitForURL((url) => url.searchParams.get("view") === "home");
  await page.reload();
  await page.locator("#homeGrid .home-card").first().waitFor();
  assert.deepEqual(errors, []);
});

test("browser: simulated NTPC student joins by code, submits and keeps post after refresh and fresh login", async (t) => {
  const { service, page, errors } = await environment(t, true, "學生");
  // 不啟用 Google，確認無 Email 的新北學生能走完整投稿流程；官方驗簽仍為明確的測試替身。
  const owner = {
    ...teacher,
    sub: "ntpc:synthetic-owner",
    emailVerified: false,
    authProvider: "ntpc",
  };
  service.boards.initialize(owner);
  const course = service.boards.call(
    "",
    "createBlankBoard",
    [{ operationId: randomId(), title: "新北學生獨立測試課程" }],
    owner,
    service.localUrl,
  );
  const second = service.boards.call("", "createBlankBoard",
    [{ operationId: randomId(), title: "學生第二門課程" }], owner, service.localUrl);
  const privateCourse = service.boards.call("", "createBlankBoard",
    [{ operationId: randomId(), title: "未加入的私人課程" }], owner, service.localUrl);
  const originalPrivate = JSON.stringify(service.store.board(privateCourse.boardId));
  // 從指定課程登入時保留看板目的地，錯誤的課程代碼不能跨板加入。
  await page.goto(phone ? await scan(service, page, owner, course.url) : course.url);
  // 在授權頁按上一頁，不能把尚未完成驗證的訪客視為已加入。允許在原看板重試。
  if (phone) {
    await page.tap("#ntpcLoginButton");
    await page.waitForSelector("#test-return");
    await page.goBack();
    await page.waitForSelector("#ntpcLoginButton:enabled");
    assert.equal(new URL(page.url()).searchParams.get("board"), course.boardId);
    assert.equal(await page.locator("#joinPanel").isVisible(), false);
    assert.equal(service.store.board(course.boardId).data.members.length, 0);
  }
  assert.equal(await page.locator("#loginButton").isVisible(), false);
  await page.locator("#ntpcLoginButton")[phone ? "tap" : "click"]();
  await page.locator("#test-return").click();
  await page.locator("#joinPanel:not([hidden])").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("board"), course.boardId);
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await page.locator("#teacherHome").isVisible(), false);
  await page.fill("#joinCode", second.joinCode);
  await page.click("#joinForm button");
  await page.locator("#joinForm button:enabled").waitFor();
  assert.equal(service.store.board(second.boardId).data.members.length, 0);
  assert.equal(service.store.board(course.boardId).data.members.length, 0);
  if (phone) await page.waitForSelector("#joinPanel #boardFeedback.error:visible");
  await page.fill("#joinCode", course.joinCode);
  await page.click("#joinForm button");
  await page.waitForURL(
    (url) => url.searchParams.get("board") === course.boardId,
  );
  await page.locator("#newPostButton").click();
  await page.locator("#postTitle").fill("模擬新北學生投稿與保存");
  await page
    .locator("#postBody")
    .fill("這是虛構學生流程測試，不代表官方帳號真人驗收。");
  await page.locator("#postForm").evaluate((form) => form.requestSubmit());
  const heading = page.getByRole("heading", {
    name: "模擬新北學生投稿與保存",
    exact: true,
  });
  await heading.waitFor();
  await page.reload();
  await heading.waitFor();
  assert.equal(await page.locator("#ntpcLoginButton").isVisible(), false);
  assert.equal(new URL(page.url()).searchParams.get("board"), course.boardId);
  const row = service.store.board(course.boardId);
  assert.equal(row.data.posts.length, 1);
  assert.equal(row.data.members.length, 1);
  assert.equal(row.data.members[0].email, "");
  assert.equal(service.store.board("").data.posts.length, 0);
  await home(page);
  await page.waitForURL((url) => url.searchParams.get("view") === "home");
  await page.reload();
  await page.locator("#homeGrid .home-card").first().waitFor();
  await page.locator("#homeJoin").click();
  await page.locator("#homeJoinCode").fill(second.joinCode);
  await page.locator("#homeJoinSubmit").click();
  await page.waitForURL((url) => url.searchParams.get("board") === second.boardId);
  await page.locator("#board:not([hidden])").waitFor();
  // 真正登出再登入測試替身，同一學生仍保留課程資格，不需重填代碼。
  await page.goto(service.localUrl + "?view=home");
  await page.locator("#homeLogout").click();
  // 等登出 RPC 及本機狀態清除完成，避免慢速裝置先導頁、沿用舊工作階段。
  await page.locator("#ntpcLoginButton:enabled").waitFor({state:"visible"});
  await page.goto(course.url);
  await page.locator("#ntpcLoginButton")[phone ? "tap" : "click"]();
  await page.locator("#test-return").click();
  await heading.waitFor();
  assert.equal(new URL(page.url()).searchParams.get("board"), course.boardId);
  assert.equal(await page.locator("#joinPanel").isVisible(), false);
  await home(page);
  await page.waitForURL((url) => url.searchParams.get("view") === "home");
  await page.locator("#homeGrid .home-card").nth(1).waitFor();
  assert.equal(new URL(page.url()).search, "?view=home");
  await page.reload();
  await page.locator("#homeGrid .home-card").nth(1).waitFor();
  assert.equal(await page.locator("#homeTotal").innerText(), "2");
  mkdirSync("artifacts", { recursive: true });
  if (!phone) await page.screenshot({ path: "artifacts/student-home.png" });
  assert.equal(await page.locator("#homeCreate").isVisible(), false);
  assert.equal(await page.getByRole("link", { name: "開啟看板：未加入的私人課程", exact: true }).count(), 0);
  await page.getByRole("link", { name: "開啟看板：新北學生獨立測試課程", exact: true }).click();
  await heading.waitFor();
  await page.reload();
  await heading.waitFor();
  assert.equal(service.store.board(course.boardId).data.posts.length, 1);
  assert.equal(service.store.board(course.boardId).data.members.length, 1);
  assert.equal(JSON.stringify(service.store.board(privateCourse.boardId)), originalPrivate);
  assert.deepEqual(errors, []);
});

test("browser: native migration returns pending status and only confirmed old identity sees original courses", async (t) => {
  const { service, page, errors } = await environment(t);
  const before = JSON.stringify(service.store.boards());
  const url = service.auth.migrations.prepare(
    teacher.sub,
    service.localUrl.slice(0, -1),
  );
  await page.goto(url);
  await page.locator("#test-return").click();
  await page.getByText("新北身分已驗證。", { exact: false }).waitFor();
  assert.equal(await page.locator("#teacherHome").isVisible(), false);
  assert.equal(service.auth.migrations.pending().length, 1);
  service.auth.migrations.confirm(service.auth.migrations.pending()[0].id);
  await page.locator("#ntpcLoginButton")[phone ? "tap" : "click"]();
  await page.locator("#test-return").click();
  await page.locator("#homeGrid .home-card").first().waitFor();
  await page.reload();
  await page.locator("#homeGrid .home-card").first().waitFor();
  assert.equal(JSON.stringify(service.store.boards()), before);
  assert.deepEqual(errors, []);
});

test("NET-03 新北登入回跳不先讀取另一分頁的舊教師看板", async (t) => {
  const {service, page, errors} = await environment(t);
  await page.goto(service.localUrl + "?view=home");
  await page.locator("#ntpcLoginButton:enabled").click();
  await page.locator("#test-return").waitFor();
  const previous = randomId();
  service.store.put("session", hash(previous), {identity:teacher}, 600000);
  await page.context().addCookies([{
    url:service.localUrl, name:"mypad_session", value:previous, httpOnly:true, sameSite:"Strict"
  }]);
  const calls=[];
  page.on("request", req=>{
    if(req.url()===service.localUrl+"api/rpc") calls.push(req.postDataJSON().name);
  });
  const exchange=page.waitForResponse(res=>res.url()===service.localUrl+"api/rpc" &&
    res.request().postDataJSON().name==="finishNtpcBrowserLogin");
  await page.locator("#test-return").click();
  const result=(await (await exchange).json()).value;
  assert.notEqual(result.identity.sub,teacher.sub);
  const before=calls.slice(0,calls.indexOf("finishNtpcBrowserLogin"));
  assert(!before.some(name=>["resumeLogin","listMyBoards","listBoards","getBoard"].includes(name)), before.join(","));
  await page.locator("#homeTotal").waitFor();
  assert.equal(await page.locator("#homeGrid .home-card").count(),0);
  assert.deepEqual(errors,[]);
});
