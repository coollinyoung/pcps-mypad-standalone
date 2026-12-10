import test from "node:test";
import assert from "node:assert/strict";
import {
  previewURL,
  postPreviewLinks,
  parseLinkMetadata,
  documentLabel,
} from "../src/web/link-preview.js";
import {
  publicAddress,
  previewTarget,
  fetchPublic,
  LinkPreviews,
} from "../src/server/link-preview.mjs";
import { fixture, post, teacher, student, other, png } from "./helpers.mjs";

test("previews: body and link entries deduplicate; metadata is plain text; documents have covers", () => {
  const url = "https://arcade.padlet.com/game/lesson";
  assert.deepEqual(
    postPreviewLinks({ body: url + "。 " + url, links: [url] }),
    [url],
  );
  for (const url of [
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://user:pass@school.edu/",
    "http://localhost/",
    "https://demo.edu:43120/",
    "javascript:alert(1)",
    "http://demo.local/",
  ])
    assert.equal(previewURL(url), null);
  assert.deepEqual(
    parseLinkMetadata(
      '<meta property="og:title" content="課程 &amp; 分享"><meta property="og:image" content="http://127.0.0.1/a.png"><title>fallback</title>',
      url,
    ),
    { title: "課程 & 分享", description: "", image: null },
  );
  assert.equal(documentLabel("lesson.docx"), "DOC");
  assert.equal(documentLabel("lesson.xlsx"), "XLS");
  assert.equal(documentLabel("lesson.pptx"), "PPT");
  assert.equal(documentLabel("lesson.pdf"), "PDF");
});

test("previews: DNS addresses are checked and pinned; redirects cannot reach LAN or machine public subnet", async () => {
  const interfaces = {
    LAN: [{ address: "163.20.73.121", cidr: "163.20.73.121/24" }],
  };
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "172.16.3.4",
    "192.168.1.2",
    "100.64.0.1",
    "169.254.169.254",
    "224.0.0.1",
    "163.20.73.1",
    "::1",
    "::ffff:127.0.0.1",
  ])
    assert.equal(publicAddress(ip, interfaces), false, ip);
  assert.equal(publicAddress("8.8.8.8", interfaces), true);
  await assert.rejects(
    previewTarget(
      "https://school.edu/",
      async () => [{ address: "8.8.8.8" }, { address: "192.168.0.1" }],
      interfaces,
    ),
  );
  let requests = 0;
  await assert.rejects(
    fetchPublic("https://school.edu/", {
      interfaces,
      resolve: async () => [{ address: "8.8.8.8" }],
      read: async (target) => {
        requests++;
        assert.equal(target.address, "8.8.8.8");
        return { status: 302, location: "http://127.0.0.1/secret" };
      },
    }),
  );
  assert.equal(requests, 1);
  await assert.rejects(
    fetchPublic("https://school.edu/", {
      signal: AbortSignal.timeout(20),
      resolve: () => new Promise(() => {}),
    }),
  );
});

test("previews: image bytes, failure fallback, request deduplication and cache are bounded", async () => {
  let calls = 0;
  const service = new LinkPreviews(async (url, options) => {
    calls++;
    return {
      status: 200,
      type: options.image ? "image/png" : "text/html",
      url,
      bytes: options.image
        ? png
        : Buffer.from(
            '<meta property="og:title" content="課程封面"><meta property="og:image" content="https://images.edu/cover.png">',
          ),
    };
  });
  const [a, b] = await Promise.all([
    service.get("https://course.edu/"),
    service.get("https://course.edu/"),
  ]);
  assert.deepEqual(a, b);
  assert.match(a.image, /^data:image\/png;base64,/);
  assert.equal((await service.get("https://course.edu/")).title, "課程封面");
  assert.equal(calls, 2);
  const failed = new LinkPreviews(async () => {
    throw Error("offline");
  });
  assert.deepEqual(await failed.get("https://course.edu/"), {});
  const invalid = new LinkPreviews(async (url, options) => ({
    status: 200,
    type: options.image ? "image/png" : "text/html",
    url,
    bytes: Buffer.from(
      options.image
        ? '<svg onload="bad()"/>'
        : '<title>Safe</title><meta property="og:image" content="https://image.edu/a.png">',
    ),
  }));
  assert.equal((await invalid.get("https://course.edu/")).image, null);
});

test("previews: saved post and board membership are required; private moderation does not leak", (t) => {
  const { call, store } = fixture(t),
    url = "https://course.edu/lesson";
  const created = post(call, teacher, { body: url });
  const saved = structuredClone(store.board(""));
  assert.equal(call("getLinkPreview", [created.id, url], student), url);
  assert.throws(() =>
    call("getLinkPreview", [created.id, "https://different.edu/"], teacher),
  );
  assert.throws(() =>
    call("getLinkPreview", [created.id, url], { sub: "outsider" }),
  );
  const pending = post(call, student, { body: url });
  assert.throws(() => call("getLinkPreview", [pending.id, url], other));
  assert.equal(call("getLinkPreview", [pending.id, url], student), url);
  assert.deepEqual(
    store.board("").data.posts.find((p) => p.id === created.id),
    saved.data.posts[0],
  );
});
