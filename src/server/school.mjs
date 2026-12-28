const switchMessage = "換網卡重新連線，自動嘗試3次，可以按取消。第一次連接成功後，往後可加快速度，請耐心等待...";
import { serveEntryRetry, verifyConnection } from "./connection-retry.mjs";
import { AddressError, freshAddressRequest, addressRejection, connectionFailure } from "./address-update.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { request as httpsRequest } from "node:https";

// 雙網卡主機必須從教師選定的公網 IP 發出 A 紀錄請求，讓登入站核對來源。
// 固定目的地，不跟隨重新導向。DNS-01、登入及私有 IP 仍走原來的連線。
export function boundAddressRequest(url, options, localAddress, send = httpsRequest) {
  if (url !== "https://mypad-login-lab.pages.dev/v2/lan" ||
      !classroomPublic(localAddress) || options.body.get("action") !== "address" ||
      options.body.get("value") !== localAddress) throw Error("無法核對所選公網 IPv4。");
  return new Promise((resolve, reject) => {
    const req = send(url, {
      method:"POST", family:4, localAddress, agent:false, signal:options.signal,
      headers:{...options.headers, "Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"}
    }, res => {
      let data = "";
      res.setEncoding("utf8");
      res.on("error", reject);
      res.on("data", chunk => {
        data += chunk;
        if (data.length > 4096) res.destroy(Error("專屬網址回應過大。"));
      });
      res.on("end", () => resolve({ok:res.statusCode === 200, status:res.statusCode, json:async()=>JSON.parse(data)}));
    });
    req.on("error", reject);
    req.end(options.body.toString());
  });
}
import { constants, createHash, randomBytes } from "node:crypto";
import { networkInterfaces } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { createSecureContext } from "node:tls";
import https from "node:https";
import QRCode from "qrcode";
import { privateIP, classroomPublic, trialName, addressMatches, prepareLan } from "./lan-https.mjs";

const random = () => randomBytes(32).toString("base64url");
const addr = s => (s || "").replace(/^::ffff:/, "");
const cookie = "__Host-MyPadSchool=";
const hour = 3600000;
const readyNotice = "看板運作中，iPad 可用 Safari 掃碼登入。";
const message = "請確認選用校內實體網卡，校園 DNS 和路由允許連線，再重新檢查。請勿略過憑證警告。";

// 只存放本機的加密檔，不進入教材資料庫或可攜式 ZIP。
export function encryptedFiles(directory, vault) {
  return {
    read(name) {
      try { return JSON.parse(vault.decrypt(readFileSync(path.join(directory, name), "utf8"))); }
      catch (e) { if (e.code === "ENOENT") return null; throw e; }
    },
    write(name, value) {
      mkdirSync(directory, { recursive: true });
      const file = path.join(directory, name);
      writeFileSync(file + ".new", vault.encrypt(JSON.stringify(value)), { mode: 0o600 });
      renameSync(file + ".new", file);
    }
  };
}

export function lanBroker(secret, request = fetch) {
  let key = secret.read("device.bin");
  if (!key) { key = random(); secret.write("device.bin", key); }
  const id = "local-" + createHash("sha256").update(key).digest("hex").slice(0,32);
  return { async lan(action, name, value, signal) {
    const send = action === "address" && classroomPublic(value) && request === fetch
      ? (url,args) => boundAddressRequest(url,args,value) : action === "address" && request === fetch ? freshAddressRequest : request;
    // 只重試同一裝置的網址規劃，禁止重送 DNS 異動。
    const call = () => send("https://mypad-login-lab.pages.dev/v2/lan", {
      method: "POST", redirect: "error", signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(action === "plan" ? 7000 : 30000),
      headers: { Authorization: "Bearer " + key, "X-MyPad-Host": id },
      body: new URLSearchParams(action === "plan" ? { action, terms:"1.8" } : { action, name, value })
    });
    let res;
    try { res = await call(); }
    catch (e) {
      if (action === "address") throw e instanceof AddressError ? e : connectionFailure(e);
      if (action !== "plan" || !(e.name === "TimeoutError" ||
        ["EAI_AGAIN","ECONNRESET","ETIMEDOUT","UND_ERR_SOCKET","UND_ERR_CONNECT_TIMEOUT"].includes(e.cause?.code))) throw e;
    }
    if (action === "plan" && (!res || [502,503,504].includes(res.status))) {
      await res?.body?.cancel();
      await wait(300);
      res = await call();
    }
    if (action === "address" && !res.ok) throw await addressRejection(res,value);
    if (!res.ok) throw Error();
    const data = await res.json();
    if (action !== "plan" && data.ok !== true) throw Error();
    return data;
  }};
}

export async function physicalAdapters() {
  const exe = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  // 直接查詢 Windows 網卡提供者，避免每次開啟及啟動都載入整個 NetAdapter 模組。
  // 每次都取最新的硬體及連線狀態，舊版 Windows 查詢失敗才改用原來的命令。
  const prefix = "[Console]::OutputEncoding=[Text.Encoding]::UTF8;$ErrorActionPreference='Stop';";
  const query = (script, timeout) => promisify(execFile)(
    exe,
    ["-NoProfile", "-NonInteractive", "-Command", prefix + script],
    { encoding: "utf8", timeout, windowsHide: true },
  );
  let stdout;
  try {
    ({stdout} = await query(
      "$q = New-Object System.Management.ManagementObjectSearcher('root\\StandardCimv2','SELECT Name FROM MSFT_NetAdapter WHERE HardwareInterface = TRUE AND InterfaceOperationalStatus = 1');$q.Get() | ForEach-Object { $_.Name }", 4000));
  } catch {
    try {
      ({stdout} = await query("Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object {$_.Name}", 12000));
    } catch {
      throw Error("無法核對實體網卡。請確認網路連線後按「重新偵測」。");
    }
  }
  return new Set(stdout.trim().split(/\r?\n/).filter(Boolean));
}

// Check the OS adapter type, not the teacher's display name (e.g. 虛擬IP).
const usable = ip => privateIP(ip) || classroomPublic(ip);
export function classroomNetworks(rows, adapters) {
  return rows.filter(({name, url}) => adapters.has(name) && usable(new URL(url).hostname) &&
    rows.filter(row => row.url === url).length === 1)
    .sort((a,b) => Number(classroomPublic(new URL(a.url).hostname)) - Number(classroomPublic(new URL(b.url).hostname)));
}

export async function physical(ip) {
  if (!usable(ip)) throw Error(message);
  const adapters = await physicalAdapters();
  const entries = networkInterfaces();
  if (Object.values(entries).flat().filter(n => n.address === ip).length !== 1) throw Error(message);
  for (const name of adapters) {
    const nic = entries[name]?.find(n => n.address === ip && !n.internal);
    if (nic?.mac && nic.mac !== "00:00:00:00:00:00") return nic.mac;
  }
  throw Error(message);
}

const version = JSON.parse(readFileSync(new URL("../../package.json",import.meta.url),"utf8")).version;
// 先核對所有 DNS 結果，連線時固定到該 IP，仍以專屬名稱驗證 TLS 和 SNI。
export function probe(origin, ip, fingerprint, ca, signal) {
  return new Promise((resolve,reject) => {
    const req = https.get(origin + "/health", {
      agent:false, ca, rejectUnauthorized:true, family:4, signal:signal ? AbortSignal.any([signal, AbortSignal.timeout(4000)]) : AbortSignal.timeout(4000),
      lookup: (_host,_opts,done)=>done(null,ip,4)
    }, res => {
      const peer = res.socket;
      res.on("error",reject);
      if (res.statusCode !== 200 || addr(peer.remoteAddress) !== ip ||
          !peer.authorized || peer.getPeerCertificate().fingerprint256 !== fingerprint) {
        res.resume();
        return reject(Error(message));
      }
      let body = "";
      res.on("data", part=>{body+=part;if(body.length>4096)res.destroy(Error(message));});
      res.on("end",()=>{
        try {
          const data=JSON.parse(body);
          if (data.ok === true && data.version === version) return resolve();
        } catch {}
        reject(Error(message));
      });
    });
    req.on("error",reject);
  });
}

export async function verifyReady(a, {matches=addressMatches, probe:check=probe, ...options}={}, progress=()=>{}) {
  return verifyConnection(a, a.ip, {
    ...options, matches, progress,
    probe:signal => check(a.origin, a.ip, a.fingerprint, undefined, signal),
  });
}

export class School {
  constructor(secret, deps = {}) {
    this.secret = secret;
    // 同一次執行中，只有通過實體網卡與 HTTPS 驗證的 IP / MAC 才能自動接替。
    this.verifiedAdapters = new Map();
    this.deps = { physical, prepareLan, probe, lanBroker, ...deps };
    this.notice = "";
  }
  // The panel polls for startup progress, including automatic startup before
  // the first window is ready. Store only stage codes and monotonic timings.
  beginCheck(stage) {
    this.attempt = (this.attempt || 0) + 1;
    this.startedAt = performance.now();
    this.report(stage);
  }
  report(stage, result = "running") {
    this.diagnostic = {attempt: this.attempt, stage, result};
    if (result !== "running") this.diagnostic.elapsed = performance.now() - this.startedAt;
  }
  tls() {
    // 不提供預設金鑰。停用 TLS 1.2 票證，確保每次重連都核對 SNI。
    return {secureOptions:constants.SSL_OP_NO_TICKET, minVersion:"TLSv1.2", SNICallback:(name, done) => {
      const active = this.candidate || this.current();
      if (active && name === active.name && active.expiry > Date.now()) return done(null, active.context);
      done(Error("請重新掃碼。"));
    }};
  }
  current() {
    const a = this.active;
    if (!a || a.ip !== this.selected?.() || !a.publicTLS || !Number.isFinite(a.expiry) || a.expiry <= Date.now() || !Object.values(networkInterfaces()).some(rows =>
      rows?.some(n => n.address === a.ip && n.mac === a.mac))) return null;
    return a;
  }
  get origin() { return this.current()?.origin; }
  invite(raw) {
    const a = this.current();
    if (!a) throw Error(message);
    const u = new URL(raw, a.origin);
    if (u.origin !== a.origin) throw Error(message);
    u.searchParams.set("join",a.ticket);
    return u.href;
  }
  // 只分辨教師主機自己的瀏覽器。IP、邀請及 view 參數都無法授予看板角色。
  onThisComputer(socket) {
    const local = addr(socket.localAddress);
    return usable(local) && local === addr(socket.remoteAddress) && this.isDesktopAddress?.(local) === true;
  }
  // 每次請求都重新核對教室名稱、有效期限、網卡與邀請。
  route(req,res) {
    const socket = req.socket;
    const host = req.headers.host || "";
    const probe = req.method === "GET" && req.path === "/health";
    const a = (probe && this.candidate) || this.current();
    const remote = addr(socket.remoteAddress);
    if (!a || !trialName(socket.servername) || socket.servername !== a.name ||
        "https://" + host !== a.origin) throw Error(message);

    const selected = addr(socket.localAddress) === a.ip;
    const desktop = selected ? remote === a.ip : this.onThisComputer(socket);
    // DNS 或 keep-alive 暫留舊卡時，只接續這台電腦本身的網頁和登入。
    // 不放寬遠端入口，也不讓舊卡通過健康檢查或兌換 QR。工作階段與逐板授權照常驗證。
    if (!selected) {
      const browserPath = req.path === "/" || req.path === "/auth/ntpc/callback" ||
        req.path.startsWith("/static/") || req.path.startsWith("/api/");
      if (!browserPath || req.query.join !== undefined || !desktop ||
          !socket.encrypted || !a.fingerprint || socket.getCertificate?.()?.fingerprint256 !== a.fingerprint)
        throw Error(message);
    } else if (!(privateIP(remote) || (classroomPublic(a.ip) && classroomPublic(remote)))) {
      throw Error(message);
    }
    req.mypadOrigin = a.origin;
    if (selected && desktop && socket.encrypted && req.method === "GET") {
      if (serveEntryRetry(req, res)) return true;
      if (req.path === "/" && req.query.view === "home" && req.query.join === undefined)
        req.teacherEntry = true;
    }
    if (desktop && this.openedAt && req.method === "POST" && req.path === "/api/rpc") {
      const started = this.openedAt;
      // 必須由頁面完成初始化，不能只憑登入回跳或首頁 HTML 就判定已開啟。
      res.once("finish", () => {
        if (this.openedAt === started && res.statusCode === 200 && req.body?.name === "getPublicInfo") {
          this.openedAt = 0;
          if (this.active) this.active.switched = false;
          if (this.diagnostic?.result === "pending") this.diagnostic.result = "connected";
        }
      });
    }
    if (probe || (!classroomPublic(a.ip) && req.path.startsWith("/handouts/")) || req.path === "/auth/ntpc/callback") return true;
    if (req.method === "GET" && req.path === "/" && req.query.join !== undefined) {
      if (req.query.join !== a.ticket) throw Error(message);
      const next = new URL(req.originalUrl, a.origin);
      next.searchParams.delete("join");
      res.append("Set-Cookie", cookie + a.ticket + "; Secure; HttpOnly; SameSite=Lax; Path=/");
      res.redirect(303,"/" + next.search + next.hash);
      return true;
    }
    if (!desktop && !(req.headers.cookie || "").split(/;\s*/).includes(cookie + a.ticket)) throw Error(message);
    return true;
  }
  retryNotice(attempt, total, confirming) {
    if (total === 3) {
      this.retryText = switchMessage + "（第 " + attempt + "／3 次）";
      return;
    }
    const label = confirming ? "換卡後再次確認連線" : "正在重試 DNS 與 HTTPS";
    this.retryText = label + "（第 " + attempt + "／" + total + " 次）";
  }
  cancelDNS() {
    if (this.opening) {
      this.opening.abort();
      return;
    }
    if (!this.waiting || !this.pending) return;
    this.waiting = false;
    if (this.current()) {
      // 已在授課，只取消這次檢查，保留使用中的連線與續期排程。
      this.pending.abort();
      this.report("waiting", "cancelled");
      this.notice = "已取消這次檢查。看板仍在運作，憑證會自動續期。";
      return;
    }
    // 開板前取消，須立即清除自動啟動設定，不能等 DNS 回覆或程式結束。
    try {
      this.stop();
      this.notice = "已取消等待，原教室與教材已保留。可直接重試。";
    } catch {
      this.notice = "本次等待已取消，但無法儲存停止設定。重開程式可能再試，請檢查磁碟空間及寫入權限。";
    }
    this.report("waiting", "cancelled");
  }
  async beforeOpen() {
    const a = this.current();
    if (!a || this.opening || this.busy) throw Error(message);
    const controller = this.opening = new AbortController();
    // Do not count time spent teaching before a later browser retry.
    const startupElapsed = this.diagnostic?.result === "ready" ? this.diagnostic.elapsed : 0;
    this.beginCheck("verifyDNS");
    this.startedAt -= startupElapsed;
    const attempt = this.attempt;
    const progress = step => {
      if (this.attempt === attempt && this.active === a) this.report(step);
    };
    this.openedAt = 0;
    try {
      await verifyReady(a, {
        switched:a.switched,
        ...this.deps, signal:controller.signal,
        valid:() => this.attempt === attempt && this.current() === a,
        onRetry:(...args) => this.retryNotice(...args),
      }, progress);
      if (a !== this.current()) {
        progress("adapter");
        throw Error(message);
      }
    } catch (error) {
      if (this.attempt === attempt && this.diagnostic)
        this.report(this.diagnostic.stage, controller.signal.aborted ? "cancelled" : "failed");
      throw error;
    } finally {
      if (this.opening === controller) {
        this.opening = undefined;
        this.retryText = "";
      }
    }
    this.browserRequested = true;
    this.openedAt = Date.now();
    this.report("browser", "pending");
  }
  browserFailed() {
    if (this.diagnostic?.result !== "pending") return;
    this.openedAt = 0;
    this.report("browser", "failed");
  }
  async recoverAdapter(scan, select) {
    const prior = this.active, saved = this.saved;
    if (!prior || this.closed || this.busy || !saved || !prior.publicTLS ||
        prior.expiry <= Date.now() || prior.ip !== this.selected() || this.current()) return;
    // 斷開後不得讓原邀請因網卡回來而復活。找不到唯一替代卡就等教師選定。
    clearTimeout(this.timer);
    this.opening?.abort();
    this.opening = undefined;
    this.retryText = "";
    this.active = null;
    this.openedAt = 0;
    this.adapterLost = true;
    this.busy = true;
    this.beginCheck("adapter");
    this.notice = "網卡已離線，正在檢查本次已驗證的網卡…";
    const valid = () => !this.closed && this.saved === saved && prior.expiry > Date.now() &&
      this.selected() === prior.ip;
    try {
      const rows = await scan();
      if (!valid()) throw Error(message);
      const matches = rows.filter(({url}) => this.verifiedAdapters.has(new URL(url).hostname));
      if (matches.length !== 1) throw Error(message);
      const url = matches[0].url;
      const ip = new URL(url).hostname;
      if (ip === prior.ip || !usable(ip)) throw Error(message);
      const mac = await this.deps.physical(ip);
      if (!valid() || !mac || mac !== this.verifiedAdapters.get(ip)) throw Error(message);
      const replacement = {ip, mac, terms:saved.terms};
      select(url);
      this.secret.write("enabled.bin", replacement);
      this.saved = replacement;
      this.adapterLost = false;
      this.busy = false;
      // 走完整啟動流程，包含公網來源、DNS、憑證、HTTPS 及最後一次硬體核對。
      await this.refresh(mac);
      const restored = this.current();
      if (!restored || this.diagnostic?.result !== "ready") return;
      if (this.notice === readyNotice)
        this.notice = "換卡後已恢復連線，學生請重掃本次 QR 碼。";
      return restored;
    } catch {
      if (!this.closed && this.saved === saved) {
        this.report("adapter", "failed");
        this.notice = "原網卡已離線。請重新偵測，選定網卡後會自動恢復連線。";
      }
    } finally {
      this.busy = false;
    }
  }
  // 在教師按下啟動的同一刻就能顯示換卡提示，無須等下一次狀態輪詢。
  switchHint(ip = this.selected?.()) {
    return ip && (this.switchPending || (this.lastVerifiedIP && ip !== this.lastVerifiedIP))
      ? switchMessage + "\n第 1／3 次 · 正在核對實體網卡…" : "";
  }
  status(selectedIP) {
    const a = this.current();
    let diagnostic;
    if (this.diagnostic) {
      diagnostic = {...this.diagnostic, elapsed: this.diagnostic.elapsed ?? performance.now() - this.startedAt};
      if (this.active && !a && !this.busy) {
        diagnostic.stage = this.active.expiry <= Date.now() ? "certificate" : "adapter";
        diagnostic.result = "failed";
      }
    }
    return { diagnostic, switchHint:this.switchHint(selectedIP), adapterLost:!!this.adapterLost, waiting:!!this.waiting || !!this.retryText, browserPending:!!a && !!this.openedAt,
      retryBrowser:!!a && !!this.openedAt && Date.now()-this.openedAt>=(a.switched ? 40000 : 8000), enabled: !!this.saved, reselect: !!this.saved && (this.saved.ip !== this.selected() || (!a && !this.busy)), busy: !!this.busy || !!this.opening, notice:this.active && !a ? "憑證已到期或網路已變動，請重新核對網卡並啟用。" : this.retryText || this.notice, origin:a?.origin,
      expiry:a?.expiry, qr:a?.qr, renewAt:a?.renewAt, fingerprint:a?.fingerprint };
  }
  start(port, selected, isDesktopAddress) {
    this.isDesktopAddress = isDesktopAddress;
    this.port = port;
    this.selected = selected;
    try {
      this.lastVerifiedIP = this.secret.read("verified-ip.bin")?.ip;
      this.switchPending = !!this.secret.read("lan-switch.bin")?.pending;
      this.saved = this.secret.read("enabled.bin");
    }
    catch {
      this.beginCheck("host");
      this.report("host", "failed");
      this.notice = "無法讀取加密設定，請確認 Windows 登入身分。";
    }
    if (this.saved && (this.saved.ip !== selected() || this.saved.terms !== "1.8")) {
      this.beginCheck("adapter");
      this.report(this.saved.ip !== selected() ? "adapter" : "plan", "failed");
      this.saved = null;
      this.notice = "網路或協議已變更，請核對網卡後重新啟用。";
    }
    if (this.saved) return this.refresh();
  }
  async enable() {
    const ip = this.selected();
    if (this.busy || this.opening || !usable(ip)) throw Error(message);
    this.beginCheck("adapter");
    let mac;
    const hint = this.switchHint();
    const checking = hint ? new AbortController() : undefined;
    if (checking) {
      this.pending = checking;
      this.waiting = true;
      this.notice = hint;
    }
    try {
      mac = await this.deps.physical(ip);
      if (checking?.signal.aborted) return;
      if (!mac || ip !== this.selected() || this.busy || this.opening || this.closed) throw Error(message);
    } catch (error) {
      if (checking?.signal.aborted) return;
      this.report("adapter", "failed");
      throw error;
    } finally {
      if (checking && this.pending === checking) {
        this.pending = undefined;
        this.waiting = false;
      }
    }
    const saved = { ip, mac, terms:"1.8" };
    try { this.secret.write("enabled.bin",saved); }
    catch (error) {
      this.report("host", "failed");
      throw error;
    }
    if (this.active && (this.active.ip !== ip || this.active.mac !== mac)) this.active = null;
    this.adapterLost = false;
    this.saved = saved;
    await this.refresh(mac,true);
  }
  stop(close = false) {
    this.dnsRetry = undefined;
    this.adapterLost = false;
    this.browserRequested = false;
    this.opening?.abort();
    this.opening = undefined;
    this.retryText = "";
    this.pending?.abort();
    this.diagnostic = undefined;
    this.waiting = false;
    this.openedAt = 0;
    this.closed = close;
    this.saved = this.active = this.candidate = null;
    this.notice = "";
    clearTimeout(this.timer);
    if (!close) this.secret.write("enabled.bin",null);
  }
  async refresh(checkedMac, manual = false) {
    if (!this.saved || this.busy || this.closed) return;
    if (this.opening) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.refresh(), 70000).unref();
      return;
    }
    const saved = this.saved;
    const {ip,mac} = saved;
    const controller = this.pending = new AbortController();
    const previous = this.dnsRetry;
    this.dnsRetry = undefined;
    const valid = () => !controller.signal.aborted && saved === this.saved && ip === this.selected() && saved.terms === "1.8";
    clearTimeout(this.timer);
    this.busy = true;
    if (!checkedMac || !this.diagnostic) this.beginCheck("adapter");
    const hint = this.switchHint();
    this.notice = hint || "正在核對實體網卡…";
    this.waiting = !!hint;
    try {
      if (!valid() || (checkedMac ?? await this.deps.physical(ip)) !== mac || !valid()) throw Error(message);
      // 除了核對實體網卡，也要核對網卡名稱與網段，不能沿用另一台裝置或舊教室。
      const identity = () => {
        for (const [key,rows] of Object.entries(networkInterfaces())) {
          const row = rows?.find(n => !n.internal && n.address === ip && n.mac === mac);
          if (row?.cidr) return JSON.stringify([key,row.cidr,mac]);
        }
      };
      const device = identity();
      const sameAdapter = device ? () => valid() && identity() === device : undefined;
      const retry = manual && device && privateIP(ip) ? {
        resume:previous?.device===device && previous.ip===ip && performance.now()<previous.until ? previous.domain : undefined,
        remember:domain=>{ if (sameAdapter()) this.dnsRetry={ip,device,domain,until:performance.now()+120000}; },
      } : undefined;
      this.report("plan");
      const previousIP = this.secret.read("verified-ip.bin")?.ip;
      const switched = !!((previousIP && previousIP !== ip) || this.secret.read("lan-switch.bin")?.pending ||
        (this.verifiedAdapters.has(ip) && this.verifiedAdapters.get(ip) !== mac));
      let addressAttempt = 1;
      const {info,material,warning} = await this.deps.prepareLan({
        broker:this.deps.lanBroker(this.secret), secret:this.secret, ip,
        expectedName:this.classroomName || retry?.resume, sameAdapter, retry,
        previousIP, switched, signal:controller.signal,
        progress:(stage,seconds,attempt)=>{
          if (!valid()) return;
          this.report(stage);
          this.waiting = stage === "waiting" || stage === "addressReconnect" ||
            (switched && ["plan","dns","address"].includes(stage));
          const label = {plan:"取得教室連線設定…",cleanup:"核對網域驗證紀錄…",dns:"核對 DNS…",
            address:"更新網路位址…",waiting:"等待 DNS 更新…",certificate:"檢查安全連線…",issue:"準備安全連線…"}[stage];
          if (switched && this.waiting) {
            if (stage === "address") this.switchPending = true;
            addressAttempt = attempt ?? addressAttempt;
            const detail = stage === "addressReconnect"
              ? seconds + " 秒後進行第 " + addressAttempt + "／3 次連線"
              : "第 " + addressAttempt + "／3 次 · " + label;
            this.notice = switchMessage + "\n" + detail;
          } else {
            this.notice = stage === "addressReconnect" ? "正在重新連線，您可以取消。" :
              stage === "waiting" ? "等待 DNS 指向所選網卡，最多再等 " + seconds + " 秒。只會重新查詢 DNS。" : label;
          }
        }
      });
      if (!valid()) throw Error(message);
      this.report("certificate");
      if (!trialName(info.name) || !info.publicTLS || !Number.isFinite(info.expiry) || info.expiry <= Date.now() || (this.classroomName && this.classroomName !== info.name)) throw Error(message);
      const origin = "https://" + info.name + ":" + this.port;
      const ticket = this.current()?.ticket || random();
      const next = {...info, origin, ip, mac, switched, context:createSecureContext({key:material.key,cert:material.cert,minVersion:"TLSv1.2",secureOptions:constants.SSL_OP_NO_TICKET}), ticket};
      this.candidate = next;
      this.notice = "啟動看板並測試 HTTPS 連線…";
      await verifyReady(next, {
        ...this.deps, signal:controller.signal, valid:sameAdapter || valid,
        switched,
        onRetry:(...args) => {
          this.waiting = true;
          this.retryNotice(...args);
        },
      }, step => {
        if (valid()) this.report(step);
      });
      this.waiting = false;
      this.retryText = "";
      next.qr = await QRCode.toDataURL(origin + "/?join=" + ticket, {width:320,margin:4});
      if (!valid() || next.expiry <= Date.now()) {
        if (valid()) this.report("certificate");
        throw Error(message);
      }
      this.report("adapter");
      if (await this.deps.physical(ip) !== mac || !valid() || (sameAdapter && !sameAdapter())) throw Error(message);
      if (next.expiry <= Date.now()) {
        this.report("certificate");
        throw Error(message);
      }
      this.report("host");
      this.secret.write("verified-ip.bin",{ip});
      if (this.secret.read("lan-switch.bin")?.pending) this.secret.write("lan-switch.bin", null);
      this.lastVerifiedIP = ip;
      this.switchPending = false;
      this.active = next;
      this.classroomName = info.name;
      this.verifiedAdapters.set(ip, mac);
      this.report("https", "ready");
      this.notice = warning || readyNotice;
    } catch (e) {
      if (this.saved && !controller.signal.aborted) {
        this.report(valid() ? this.diagnostic.stage : "adapter", "failed");
        this.notice = /^(已取消等待|專屬網址|尚未確認專屬網址|網址已送出更新|網卡已變動|無法核對公網|無法核對實體網卡|校內網址|無法完成網域|驗證紀錄|暫時無法取得)/.test(e.message) ? e.message : message;
      }
    } finally {
      this.waiting = false;
      this.retryText = "";
      this.pending = undefined;
      this.candidate = null;
      this.busy = false;
      if (this.saved) {
        const a = this.current();
        const delay = a && a.renewAt > Date.now() ? Math.min(12*hour,a.renewAt-Date.now()) : hour;
        this.timer = setTimeout(() => void this.refresh(),delay).unref();
      }
    }
  }
}
