import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import https from "node:https";
import { createSecureContext } from "node:tls";
import { X509Certificate } from "node:crypto";
import forge from "node-forge";
import { School } from "../src/server/school.mjs";
import { startServer } from "../src/server/server.mjs";
import { hash, randomId } from "../src/server/database.mjs";
import { temporary, vault, teacher, other, student } from "./helpers.mjs";

const name = "mp-" + "7".repeat(24) + ".mypad.dns.army";
const priv = "10.195.227.5",
  pub = "163.20.25.8";
const physical = (ip) => [priv, pub].includes(ip);
const origin = "https://" + name + ":43991";

function fixture(ip) {
  const school = new School({ read: () => null });
  school.start(43991, () => ip, physical);
  const a = {
    name,
    ip,
    origin,
    expiry: Date.now() + 60000,
    publicTLS: true,
    fingerprint: "test-pin",
    ticket: "test-invite",
  };
  school.current = () => a;
  function request(local, remote = local, url = "/?view=home") {
    const target = new URL(url, origin);
    return {
      path: target.pathname,
      method: "GET",
      originalUrl: url,
      query: Object.fromEntries(target.searchParams),
      headers: { host: target.host },
      socket: {
        localAddress: local,
        remoteAddress: remote,
        encrypted: true,
        servername: name,
        getCertificate: () => ({ fingerprint256: "test-pin" }),
      },
    };
  }
  return { school, request, a };
}

test("NET-03 主機換卡雙向登入，首頁、靜態資源、驗證回跳和 RPC 均不需要學生邀請", () => {
  for (const [ip, old] of [
    [priv, pub],
    [pub, priv],
  ]) {
    const { school, request } = fixture(ip);
    for (const local of [ip, old, "::ffff:" + old]) {
      for (const [method, url] of [
        ["GET", "/?view=home"],
        ["GET", "/static/app.js"],
        ["POST", "/auth/ntpc/callback"],
        ["GET", "/auth/ntpc/callback"],
        ["POST", "/api/rpc"],
      ]) {
        const req = { ...request(local, local, url), method };
        assert.equal(school.route(req, {}), true);
        assert.equal(req.mypadOrigin, origin);
      }
    }
  }
});

test("NET-04 舊網卡不接受遠端、過期邀請、探測、假來源或未核對的網卡與憑證", () => {
  const { school, request, a } = fixture(priv);
  for (const change of [
    (r) => (r.socket.remoteAddress = "10.1.2.3"),
    (r) => (r.socket.remoteAddress = priv),
    (r) => (r.socket.servername = "example.test"),
    (r) => (r.headers.host = name + ":1234"),
    (r) => (r.socket.getCertificate = () => ({ fingerprint256: "wrong" })),
    (r) => (r.socket.encrypted = false),
    (r) => (r.socket.remoteAddress = r.socket.localAddress = "10.1.1.100"),
    (r) => (r.socket.remoteAddress = r.socket.localAddress = "127.0.0.1"),
    (r) => (r.path = "/health"),
    (r) => (r.query.join = a.ticket),
    (r) => (r.query.join = "old"),
  ]) {
    const req = request(pub);
    req.headers.cookie = "__Host-MyPadSchool=" + a.ticket;
    req.headers["x-forwarded-for"] = pub;
    change(req);
    assert.throws(() => school.route(req, {}));
  }
  for (const remote of ["10.1.2.3", pub]) {
    const req = request(priv, remote);
    req.headers["x-forwarded-for"] = priv;
    req.headers.cookie = "__Host-MyPadSchool=old";
    assert.throws(() => school.route(req, {}));
  }
  school.current = () => null;
  assert.throws(() => school.route(request(pub), {}));
});

// 僅在 loopback 建立隔離 TLS 伺服器。模擬兩張網卡的 TCP 端點，保留真正的 SNI、憑證、路由、Cookie 和資料庫。
test("NET-03 換卡及既有 HTTPS 連線不改變看板歸屬，登出、逾期、學生及另一位教師不可取得原教師權限", async (t) => {
  const keys = forge.pki.rsa.generateKeyPair(2048),
    cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 60000);
  cert.validity.notAfter = new Date(Date.now() + 3600000);
  const attrs = [{ name: "commonName", value: name }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([{ name: "subjectAltName", altNames: [{ type: 2, value: name }] }]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const tls = { key: forge.pki.privateKeyToPem(keys.privateKey), cert: forge.pki.certificateToPem(cert) };
  const { school, a } = fixture(pub);
  a.context = createSecureContext(tls);
  a.fingerprint = new X509Certificate(tls.cert).fingerprint256;
  const route = school.route.bind(school);
  let destination = pub,
    source = pub;
  school.route = (req, res) => {
    Object.defineProperties(req.socket, {
      remoteAddress: { configurable: true, value: source },
      localAddress: { configurable: true, value: destination },
    });
    return route(req, res);
  };
  const service = await startServer({
    directory: temporary(),
    port: 0,
    host: "127.0.0.1",
    dist: path.resolve("dist"),
    vault,
    tls,
    school,
  });
  a.origin = "https://" + name + ":" + service.port;
  const agent = new https.Agent({ ca: tls.cert, keepAlive: true, maxSockets: 1 });
  t.after(async () => {
    agent.destroy();
    await service.close();
  });
  const { boards, store } = service;
  boards.initialize(teacher);
  const co = { ...other, sub: "co" };
  const row = store.board("");
  row.data.coTeachers = [{ sub: co.sub }];
  store.saveBoard(row);
  const second = boards.call(
    "",
    "createBlankBoard",
    [{ title: "私人課程", operationId: randomId() }],
    teacher,
    a.origin,
  );
  const login = (who) => {
    const tok = randomId();
    store.put("session", hash(tok), { identity: who }, 600000);
    return tok;
  };
  const owner = login(teacher);
  const send = (url, body, cookie = "") =>
    new Promise((resolve, reject) => {
      const req = https.request(
        a.origin + url,
        {
          agent,
          family: 4,
          lookup: (_h, _o, cb) => cb(null, "127.0.0.1", 4),
          method: body ? "POST" : "GET",
          headers: {
            Origin: a.origin,
            Accept: body ? "application/json" : "text/html",
            "X-MyPad-Request": "1",
            "Content-Type": "application/json",
            Cookie: cookie,
          },
        },
        (res) => {
          let data = "";
          res.on("data", (b) => (data += b));
          res.on("error", reject);
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              data: body ? JSON.parse(data) : data,
              reused: req.reusedSocket,
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  const rpc = (name, token, cookie) => send("/api/rpc", { name, args: [token] }, cookie);
  const firstHome = await send("/?view=home");
  assert.equal(firstHome.status, 200);
  assert.match(firstHome.data, /navigator\.serviceWorker\.register/);
  assert.match((await send("/teacher-entry-retry.js")).data, /loadEntry/);
  a.ip = priv;
  a.ticket = "new-invitation";
  school.openedAt = Date.now();
  const home = await send("/?view=home");
  assert.equal(home.reused, true);
  assert.doesNotMatch(home.data, /navigator\.serviceWorker\.register/);
  assert.equal((await send("/teacher-entry-retry.js")).status, 403);
  assert.equal(home.status, 200);
  assert.ok(school.openedAt);
  const invalid = await send("/?view=home&join=old");
  assert.equal(invalid.status, 403);
  assert.match(invalid.data, /教師主機重新開啟/);
  assert.ok(school.openedAt);
  assert.equal((await rpc("getPublicInfo", null)).status, 200);
  assert.equal(school.openedAt, 0);
  assert.equal((await rpc("listMyBoards", null)).status, 401);
  const resume = await rpc("resumeLogin", null, "mypad_session=" + owner);
  assert.equal(resume.data.value.identity.sub, teacher.sub);
  const list = async (token) => (await rpc("listMyBoards", token)).data.value.boards;
  const ids = (rows) => rows.map((b) => b.id).sort();
  assert.deepEqual(ids(await list(owner)), ["", second.boardId]);
  assert.deepEqual(ids(await list(login(co))), [""]);
  for (const user of [student, other]) assert.deepEqual(await list(login(user)), []);
  const expired = randomId();
  store.put("session", hash(expired), { identity: teacher }, -1000);
  assert.equal((await rpc("listMyBoards", expired)).status, 401);
  assert.equal((await rpc("listMyBoards", randomId())).status, 401);
  source = "10.2.3.4";
  assert.match((await send("/?view=home")).data, /請重新掃描班級 QR 碼/);
  assert.equal((await rpc("listMyBoards", owner)).status, 403);
  destination = priv;
  assert.equal((await rpc("listMyBoards", owner)).status, 403);
  source = priv;
  assert.deepEqual(ids(await list(owner)), ["", second.boardId]);
  assert.equal((await rpc("logout", owner)).status, 200);
  assert.equal((await rpc("listMyBoards", owner)).status, 401);
  assert.equal((await rpc("resumeLogin", null, "mypad_session=" + owner)).data.value, null);
});
