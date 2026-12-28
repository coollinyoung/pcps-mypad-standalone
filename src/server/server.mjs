import { registerEntryRetry } from "./connection-retry.mjs";
import { finishLearning } from "../web/learning.js";
/** LAN 入口（Windows 預設 HTTPS）。僅接受本機網卡 Host、同源 JSON POST 與明確 RPC；不暴露資料目錄。 */
import express from "express";
import { aiEndpoint, generateAi } from "./ai.mjs";
import { maintenanceGate } from './maintenance.mjs';
import http from "node:http";
import https from "node:https";
import { networkInterfaces } from "node:os";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Store, hash } from "./database.mjs";
import { LinkPreviews } from "./link-preview.mjs";
import { BoardService, mediaStream } from "./boards.mjs";
import { Authentication } from "./auth.mjs";
import { boardBackup } from "./board-backup.mjs";
import { TeacherDrive } from "./teacher-drive.mjs";
import { Presentations, PRESENTATION_CALLS } from "./presentations.mjs";
import { PresentationDrive } from "./presentation-drive.mjs";
import { loginBrowserCookie } from "./login-browser.mjs";
import { fail } from "../web/core.js";

// 桌面標示與 HTTP 健康檢查共用套件版本，避免候選版被誤認為舊正式版。
const METADATA = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
const VERSION = METADATA.version;

export function lanNetworks(interfaces = networkInterfaces()) {
  // 優先顯示實體 Wi-Fi／乙太網路，避免把 Hyper-V／WSL 虛擬介面發給學生。
  return Object.entries(interfaces)
    .flatMap(([name, values]) => (values || []).map((v) => ({ ...v, name })))
    .filter(
      (v) =>
        v.family === "IPv4" &&
        !v.internal &&
        // 臺灣校園也可能把公有 IPv4 配在實體網卡；只排除不可分享的特殊位址。
        !/^(0\.|127\.|169\.254\.|22[4-9]\.|2[3-5]\d\.)/.test(v.address),
    )
    .sort(
      (a, b) =>
        Number(
          /virtual|vethernet|vmware|wsl|docker|vpn|tap|hyper-v/i.test(a.name),
        ) -
        Number(
          /virtual|vethernet|vmware|wsl|docker|vpn|tap|hyper-v/i.test(b.name),
        ),
    )
    .map(({ name, address }) => ({ name, address }));
}
export const lanAddresses = () => lanNetworks().map((v) => v.address);
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const errorReply = (res, error) =>
  res.status(error.code === "LOGIN_REQUIRED" ? 401 : 400).json({
    ok: false,
    error: {
      code: error.code || "SERVICE_ERROR",
      message: error.code
        ? error.message
        : "操作未完成，資料未確認保存。請保留草稿後重試。",
    },
  });
export async function startServer({
  directory,
  dist,
  port = 43120,
  host = "0.0.0.0",
  vault,
  authOptions = {},
  driveOptions = {},
  school = null,
  tls = null,
}) {
  // 讀取主機設定後組合資料庫、登入、看板與背景工作。新增長時間操作時要讓維護模式知道何時可以關機。
  const store = new Store(directory),
    boards = new BoardService(store),
    auth = new Authentication(store, boards, vault, authOptions);
  const drive = new TeacherDrive(store, boards, auth, vault, driveOptions);
  boards.school = school;
  const presentations = new Presentations(store, boards, auth);
  const presentationDrive = new PresentationDrive(presentations, drive);
  const previews = new LinkPreviews();
  const app = express();
  const maintenance = maintenanceGate(app, () => drive.jobs.size || drive.starting.size || drive.imports.size || presentationDrive.busy.size);
  app.disable("x-powered-by");
  const server = tls ? https.createServer(school ? school.tls(tls) : tls, app) : http.createServer(app);
  server.requestTimeout = 120000;
  const scheme = tls ? "https" : "http",
    rate = new Map();
  let listenPort = port;
  // 新分頁以 HttpOnly Cookie 恢復既有登入；所有教學 API 仍要求明確 token。
  // Cookie 不延長資料庫中的 12 小時期限，也不在不同主機或 Chrome 設定檔間搬移身分。
  const sessionCookie = (req) => {
    const value = (req.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("mypad_session="))
      ?.slice("mypad_session=".length);
    return /^[a-f0-9]{64}$/.test(value || "") ? value : null;
  };
  const rememberSession = (res, token) =>
    res.setHeader(
      "Set-Cookie",
      "mypad_session=" +
        (token || "") +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        (token ? 43200 : 0) +
        (tls ? "; Secure" : ""),
    );
  const originFor = (req) => {
    // 登入回跳與分享都依賴正確的來源。以主機實際提供的服務位址核對請求，不能直接採用瀏覽器送來的任意網址。
    const url = new URL(scheme + "://" + req.headers.host);
    if (
      !["127.0.0.1", "localhost", ...lanAddresses()].includes(url.hostname) ||
      Number(url.port || (tls ? 443 : 80)) !== listenPort ||
      url.username ||
      url.password
    )
      fail("HOST", "請使用老師程式顯示的校園網路網址。");
    return url.origin;
  };
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!school?.route(req, res)) req.mypadOrigin = originFor(req);
      if (res.headersSent) return;
      next();
    } catch (e) {
      if (req.method === "GET" && req.get("Accept")?.includes("text/html") && !req.path.startsWith("/api/") &&
          school?.onThisComputer?.(req.socket))
        return res.status(403).type("html").send('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyPad 教師登入</title><main style="max-width:32em;margin:10vh auto;font:18px/1.7 system-ui;padding:1em"><h1>請從教師主機重新開啟看板</h1><p>請回到 MyPad，確認專屬網址已就緒，再按「開啟我的看板」，使用原本的新北市教育帳號登入。若出現憑證警告，請停止登入。</p></main></html>');
      if (req.method === "GET" && req.get("Accept")?.includes("text/html") && !req.path.startsWith("/api/"))
        return res.status(403).type("html").send('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MyPad 連線</title><main style="max-width:32em;margin:10vh auto;font:18px/1.7 system-ui;padding:1em"><h1>請重新掃描班級 QR 碼</h1><p>網址、網路或邀請已變更。請連上校園 Wi-Fi，向老師取得本次 QR 碼，再用 Safari 開啟。若出現憑證警告，請停止並通知老師。</p></main></html>');
      if (!e.code && school) return res.status(403).json({ ok:false, error:{ code:"HOST", message:"請重新掃描本次班級 QR 碼。" } });
      errorReply(res, e);
    }
  });
  // 串流僅接受同源登入 Cookie。每次 Range 都重新驗證看板、貼文可見性及附件歸屬。
  app.get("/api/media/:post/:asset",(req,res)=>{
    try{
      const identity=auth.session(sessionCookie(req)).identity;
      if(req.get("Origin") && req.get("Origin")!==req.mypadOrigin)throw Error();
      const file=boards.call(String(req.query.board||""),mediaStream,[req.params.post,req.params.asset],identity,req.mypadOrigin);
      res.set("Cross-Origin-Resource-Policy","same-origin").type(file.type);
      res.sendFile(file.path,{acceptRanges:true,cacheControl:false,dotfiles:"allow"},error=>{
        if(error&&!res.headersSent)res.status(error.status===416?416:404).end();
      });
    }catch{res.status(403).end()}
  });

  app.use("/api", express.json({ limit: "12mb", strict: true }));
  aiEndpoint(app, boards, store, errorReply);
  // 先區分需等待外部服務的操作與本機同步操作。一般看板讀寫進入 BoardService.call，
  // Drive、AI 等網路工作不可包在同一個同步 SQLite 交易內。
  app.post("/api/rpc", async (req, res) => {
    try {
      if (
        req.get("X-MyPad-Request") !== "1" ||
        (req.get("Origin") && req.get("Origin") !== req.mypadOrigin)
      )
        fail("ORIGIN", "不接受跨網站操作。");
      const { boardId = "", name, args = [] } = req.body || {};
      if (
        typeof boardId !== "string" ||
        typeof name !== "string" ||
        !Array.isArray(args) ||
        args.length > 8
      )
        fail("INVALID_INPUT", "操作格式不正確");
      const key =
          req.socket.remoteAddress +
          ([
            "beginLogin",
            "completeFirebaseLogin",
            "beginNtpcLogin",
            "beginNtpcBrowserLogin",
            "beginAccountLink",
            "finishLogin",
            "finishNtpcBrowserLogin",
            "confirmAccountLink",
          ].includes(name)
            ? ":auth"
            : ":rpc"),
        bucket = rate.get(key) || { count: 0, until: Date.now() + 60000 };
      if (bucket.until < Date.now()) {
        bucket.count = 0;
        bucket.until = Date.now() + 60000;
      }
      if (++bucket.count > (key.endsWith(":auth") ? 60 : 12000))
        fail("RATE_LIMIT", "請稍候再試");
      rate.set(key, bucket);
      let value;
      // 只由實際 TCP 來源判斷是否在安裝電腦，不能相信前端傳入 local 或 X-Forwarded-For。
      const localDrive = ["127.0.0.1", "::1", ...lanAddresses()].includes(
        String(req.socket.remoteAddress || "").replace(/^::ffff:/, ""),
      );
      if (name === "getPublicInfo") {
        const binding = loginBrowserCookie(listenPort, !!tls);
        // 在同源 RPC 回覆建立 Cookie；下一個開始登入請求須實際帶回，才會導向官方。
        res.append(
          "Set-Cookie",
          binding.header(binding.prepare(req.headers.cookie)),
        );
        value = {
          version: VERSION,
          ready: auth.ready(),
          loginProviders: auth.providers(),
          pollSeconds: 3,
          standalone: true,
          ntpcBrowserLogin: true,
        };
      } else if (name === "beginNtpcBrowserLogin") {
        const binding = loginBrowserCookie(listenPort, !!tls),
          proof = binding.read(req.headers.cookie);
        const started = auth.beginNtpcBrowser(
          boardId,
          proof,
          req.mypadOrigin,
          args[0] === "board" ? "board" : "home",
          args[1],
        );
        // 每次請求另存專用 Cookie。即使兩個新分頁同時建立基礎 Cookie，也不會
        // 覆寫已出發登入的持有證明；識別碼只用來選 Cookie，沒有授權效力。
        res.append(
          "Set-Cookie",
          binding.header(proof, started.browserCookieId),
        );
        value = { url: started.url };
      } else if (name === "beginNtpcLogin")
        value = auth.beginNtpc(
          boardId,
          args[0],
          req.mypadOrigin,
          args[1] === "board" ? "board" : "home",
          null,
          "login",
          args[2],
        );
      else if (name === "beginAccountLink") {
        const [token, provider, verifierHash, view] = args;
        if (provider === "ntpc")
          value = auth.beginNtpc(
            boardId,
            verifierHash,
            req.mypadOrigin,
            view === "board" ? "board" : "home",
            token,
            "link",
          );
        else fail("INVALID_INPUT", "不支援的登入方式。");
      } else if (PRESENTATION_CALLS.has(name)) {
        if (name === "stopPresentation" && presentationDrive.busy.has(args[1]))
          fail("PRESENTATION_BUSY", "Drive 傳送尚未完成，請稍候再停止分享。");
        const current = new URL(req.mypadOrigin);
        const sharingOrigin =
          school?.origin || store.setting("shareOrigin") ||
          (host === "0.0.0.0" &&
          ["127.0.0.1", "localhost"].includes(current.hostname) &&
          lanAddresses().length
            ? `${scheme}://${lanAddresses()[0]}:${listenPort}`
            : req.mypadOrigin);
        value = presentations.call(
          args[0],
          boardId,
          name,
          args.slice(1),
          sharingOrigin,
        );
      } else if (
        name === "publishPresentationDrive" ||
        name === "stopPresentationDrive"
      )
        value = await presentationDrive.run(
          args[0],
          boardId,
          args[1],
          name === "stopPresentationDrive",
        );
      else if (name === "boardBackup")
        value = await boardBackup(drive, args[0], boardId, args[1]);
      else if (name === "getTeacherDrive") {
        // 瀏覽器只接收教材與授權狀態。整機作業由桌面程式獨立處理。
        const { available, local, account, connected, selected, pending } = drive.status(args[0], localDrive);
        value = { available, local, account, connected, selected, pending: pending?.backup ? null : pending };
      }
      else if (name === "beginTeacherDrive")
        value = await drive.begin(args[0], {
          local: localDrive,
          pick: args[1] === "pick",
          switchAccount: args[1] === "switch",
        });
      else if (name === "listTeacherDriveSelection")
        value = await drive.selected(args[0]);
      else if (name === "importTeacherDriveMaterial")
        value = await drive.importMaterial(args[0], boardId, args[1]);
      else if (name === "disconnectTeacherDrive")
        value = drive.disconnect(args[0]);
      else if (name === "getLoginAccounts") value = auth.account(args[0]);
      else if (name === "confirmAccountLink")
        value = auth.confirmLink(args[0], args[1]);
      else if (name === "cancelAccountLink")
        value = auth.cancelLink(args[0], args[1]);
      else if (name === "finishLogin") {
        // 不展開任意 args，避免請求本文注入服務端專用的驗證方法參數。
        value = auth.finish(boardId, args[0], args[1]);
        if (value.token) rememberSession(res, value.token);
      } else if (name === "finishNtpcBrowserLogin") {
        const binding = loginBrowserCookie(listenPort, !!tls),
          attempt = auth.browserCookieId(args[0]);
        const proof = binding.read(req.headers.cookie, attempt);
        value = auth.finishNtpcBrowser(boardId, args[0], proof);
        if (value.token) rememberSession(res, value.token);
        if (proof && attempt)
          res.append("Set-Cookie", binding.header(proof, attempt, true));
      } else if (name === "resumeLogin") {
        // 原分頁的明確身分優先，避免同一瀏覽器其他分頁換帳號時替換既有課程身分。
        const token = args[0] || sessionCookie(req);
        value = null;
        if (token) {
          try {
            value = { token, identity: auth.session(token).identity };
            rememberSession(res, token);
          } catch (error) {
            if (error.code !== "LOGIN_REQUIRED") throw error;
            if (!args[0] || sessionCookie(req) === token)
              rememberSession(res, null);
          }
        }
      } else if (name === "logout") {
        value = auth.logout(args[0]);
        if (sessionCookie(req) === args[0]) rememberSession(res, null);
      } else {
        const token = args[0],
          identity = auth.session(token).identity;
        if (((name === "aiAssistant" && ["issue","generate"].includes(args[1]?.action)) ||
            (name === "learningAssessment" && args[1]?.action==="model")) &&
            !tls && !["127.0.0.1","localhost"].includes(new URL(req.mypadOrigin).hostname))
          fail("AI_DENIED","請改用老師電腦的本機網址或 HTTPS。");
        value = boards.call(
          boardId,
          name,
          args.slice(1),
          identity,
          req.mypadOrigin,
        );
        // 網路讀取在 SQLite 交易外等待；回覆前再次驗證登入與權限。
        if (name === "learningAssessment" && args[1]?.action === "model") {
          const {request}=value;
          let status,text;
          try {
            const result=await fetch(request.url,{method:"POST",redirect:"error",
              headers:{...request.headers,"Content-Type":"application/json"},
              body:JSON.stringify(request.payload),signal:AbortSignal.timeout(75000)});
            status=result.status;
            text=await result.text();
          } catch { fail("AI_PROVIDER","無法連線到模型或等待逾時，作品已保留。"); }
          const checked=boards.call(boardId,name,[args[1]],auth.session(token).identity,req.mypadOrigin);
          value=finishLearning(checked,status,text);
        }
        if (name === "aiAssistant" && args[1]?.action === "generate") {
          value = await generateAi(args[1]);
          boards.call(boardId, name, [args[1]], auth.session(token).identity, req.mypadOrigin);
        }
        if (name === "getLinkPreview") {
          value = await previews.get(value);
          boards.call(
            boardId,
            name,
            args.slice(1),
            auth.session(token).identity,
            req.mypadOrigin,
          );
        }
        if (value?.joinError)
          fail("JOIN_CODE", "班級代碼不正確，請向老師確認。");
      }
      if (value?.identity && ["finishLogin", "finishNtpcBrowserLogin", "resumeLogin"].includes(name))
        value.identity = boards.accountProfile(value.identity);
      res.json({ ok: true, value });
    } catch (error) {
      errorReply(res, error);
    }
  });
  // 此能力碼只讀獨立快照；不開放附件原目錄，也不接受任意檔名或路徑。
  // 簡報下載網址也會出現在 QR 碼。調整檔案路徑時須檢查工作是否仍有效，以及該檔案是否屬於這筆工作。
  app.get("/handouts/:id/:file", (req, res) => {
    try {
      const job = presentations.publicJob(req.params.id),
        file = presentations.file(job, req.params.file);
      res.type(file.mime).download(file.path, file.name);
    } catch {
      res.status(404).type("text").send("簡報已停止、到期或檔案不存在。");
    }
  });
  app.get("/handouts/:id", (req, res) => {
    try {
      const j = presentations.publicJob(req.params.id),
        link = (key, name) =>
          `<a href="/handouts/${j.id}/${key}">${escape(name)}</a>`;
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      );
      res
        .type("html")
        .send(
          `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(j.title)} · 課程簡報</title><style>body{margin:0;background:#f4f5ef;color:#183f3c;font:18px/1.8 system-ui}main{max-width:780px;margin:8vh auto;padding:32px;background:white;border-radius:24px}h1{font-size:32px;overflow-wrap:anywhere}a{display:block;color:#176b70;padding:14px;margin:10px 0;border:1px solid #c9dcd5;border-radius:12px;overflow-wrap:anywhere}.tag{color:#7c795b;font-size:14px}small{color:#596a62}@media(max-width:600px){main{margin:16px;padding:24px}}</style><main><div class="tag">MyPad · 課程帶著走</div><h1>${escape(j.title)}</h1><p>${j.pages} 頁講義，依上課內容整理。</p>${link("pptx", "下載 PowerPoint · 可編輯")}${link("pdf", "下載 PDF · 適合手機閱讀")}<small>匯出於 ${escape(new Date(j.createdAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }))}；本機連結至 ${escape(new Date(j.expiresAt).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }))} 有效。需同一網路且老師 MyPad 保持開啟。</small>${j.assets.length ? "<h2>教材附件</h2>" + j.assets.map((a) => link(a.key, a.name)).join("") : ""}</main></html>`,
        );
    } catch {
      res
        .status(404)
        .type("html")
        .send(
          '<meta charset="utf-8"><p>此簡報分享已停止或到期，請向老師索取新連結。</p>',
        );
    }
  });
  app.get("/auth/callback", (_req, res) =>
    res
      .status(410)
      .type("html")
      .send(
        '<meta charset="utf-8"><p>本機版已改用新北市教育帳號。請回到 MyPad 重新登入。</p><a href="/?view=home">回到 MyPad</a>',
      ),
  );
  // OpenID 回傳可用 GET 或 form POST；兩者都重新組成字串欄位，拒絕重複參數，
  // 不讓 Express 巢狀物件或陣列混入簽章驗證。callback 不接受跨站登入 cookie 作為授權。
  app.all(
    "/auth/ntpc/callback",
    express.text({ type: "application/x-www-form-urlencoded", limit: "64kb" }),
    async (req, res) => {
      try {
        if (!["GET", "POST"].includes(req.method))
          fail("OPENID", "不支援的登入回傳方式。");
        const params = Object.create(null),
          search = new URL(req.originalUrl, req.mypadOrigin).searchParams;
        const entries = [
          ...search,
          ...(req.method === "POST"
            ? new URLSearchParams(typeof req.body === "string" ? req.body : "")
            : []),
        ];
        if (entries.length > 100) fail("OPENID", "登入回傳資料過多。");
        for (const [key, value] of entries) {
          if (
            !(key === "state" || /^openid\.[A-Za-z0-9_.-]+$/.test(key)) ||
            Object.hasOwn(params, key)
          )
            fail("OPENID", "登入回傳欄位重複或不正確。");
          params[key] = value;
        }
        const result = await auth.ntpcCallback(params, req.mypadOrigin);
        res.redirect(303, result.url);
      } catch (error) {
        res
          .status(400)
          .type("html")
          .send(
            `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>新北登入未完成</title><main style="font:20px/1.7 system-ui;margin:12vh auto;max-width:600px"><h1>新北登入未完成</h1><p>${escape(error.code ? error.message : "新北身分驗證暫時無法完成，請重新登入。")}</p><a href="/?view=home">回到 MyPad</a></main></html>`,
          );
      }
    },
  );
  const html = readFileSync(path.join(dist, "index.html"), "utf8");
  app.get("/", (req, res) => {
    const allowed = {
      board: /^[a-f0-9]{64}$/,
      wordcloud: /^[a-f0-9]{64}$/,
      view: /^(home|board|courses)$/,
      embed: /^(board|slides|preview)$/,
      autoplay: /^1$/,
    };
    let attrs = "";
    for (const [key, pattern] of Object.entries(allowed))
      if (typeof req.query[key] === "string" && pattern.test(req.query[key]))
        attrs += ` data-${key}="${escape(req.query[key])}"`;
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com https://www.youtube.com; connect-src 'self' blob: https://tiles.openfreemap.org https://photon.komoot.io; worker-src 'self' blob:; font-src 'self' data: blob:; object-src 'none'; base-uri 'self'`,
    );
    const retry = req.teacherEntry === true ? "<script>" + registerEntryRetry + "</script>" : "";
    res.type("html").send(html.replace("<body>", "<body" + attrs + ">" + retry));
  });
  app.use(
    "/static",
    express.static(path.resolve(dist), {
      index: false,
      dotfiles: "deny",
      fallthrough: false,
    }),
  );
  app.get("/health", (_req, res) => res.json({ ok: true, version: VERSION }));
  app.use((err, req, res, next) => {
    if (!res.headersSent)
      errorReply(res, {
        code: "REQUEST",
        message: "請求格式不正確或超過大小限制。",
      });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      listenPort = server.address().port;
      resolve();
    });
  });
  const timer = setInterval(() => {
    store.prune();
    presentations.prune();
    for (const [key, b] of rate) if (b.until < Date.now()) rate.delete(key);
  }, 60000);
  timer.unref();
  return {
    store,
    prepareUpdate: () => maintenance.drain(),
    cancelUpdate: () => maintenance.resume(),
    boards,
    auth,
    drive,
    presentations,
    school,
    server,
    port: listenPort,
    localUrl: `${scheme}://127.0.0.1:${listenPort}/`,
    lanUrls: () =>
      lanAddresses().map((ip) => `${scheme}://${ip}:${listenPort}/`),
    lanNetworks: () =>
      lanNetworks().map((v) => ({
        name: v.name,
        url: `${scheme}://${v.address}:${listenPort}/`,
      })),
    async close() {
      // 先收尾會使用資料庫的非同步工作，再關閉連線。使用者關閉瀏覽器不代表附件已寫完。
      school?.stop(true);
      clearInterval(timer);
      await drive.close();
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
      store.close();
    },
  };
}
