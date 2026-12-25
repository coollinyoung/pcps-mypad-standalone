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
import { privateIP, classroomPublic, trialName, prepareLan } from "./lan-https.mjs";

const random = () => randomBytes(32).toString("base64url");
const addr = s => (s || "").replace(/^::ffff:/, "");
const cookie = "__Host-MyPadSchool=";
const hour = 3600000;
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
  return { async lan(action, name, value) {
    const send = action === "address" && classroomPublic(value) && request === fetch
      ? (url,args) => boundAddressRequest(url,args,value) : request;
    const res = await send("https://mypad-login-lab.pages.dev/v2/lan", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bearer " + key, "X-MyPad-Host": id },
      body: new URLSearchParams(action === "plan" ? { action, terms:"1.8" } : { action, name, value })
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (action !== "plan" && data.ok !== true) throw Error();
    return data;
  }};
}

export async function physicalAdapters() {
  const exe = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const query = () => promisify(execFile)(exe, ["-NoProfile","-NonInteractive","-Command",
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8;$ErrorActionPreference='Stop';Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object {$_.Name}"],
    { encoding:"utf8", timeout:12000, windowsHide:true });
  // A busy Windows host may time out during the initial adapter query.
  // Retry once using the same physical-only filter, never a cached IP list.
  const { stdout } = await query().catch(async (error) => {
    if (error.killed) {
      try { return await query(); } catch {}
    }
    throw Error("無法核對實體網卡。請確認網路連線後按「重新偵測」。");
  });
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

export function probe(origin, ip, fingerprint, ca) {
  return new Promise((resolve, reject) => {
    const req = https.get(origin + "/health", { agent:false, ca, signal:AbortSignal.timeout(12000) }, res => {
      const peer = res.socket;
      res.resume();
      if (res.statusCode === 200 && addr(peer.remoteAddress) === ip &&
          peer.authorized && peer.getPeerCertificate().fingerprint256 === fingerprint) resolve();
      else reject(Error(message));
    });
    req.on("error",reject);
  });
}

export class School {
  constructor(secret, deps = {}) {
    this.secret = secret;
    this.deps = { physical, prepareLan, probe, lanBroker, ...deps };
    this.notice = "";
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
  // 每次請求都重新核對教室名稱、有效期限、網卡與邀請。
  route(req,res) {
    const socket = req.socket;
    const host = req.headers.host || "";
    const probe = req.method === "GET" && req.path === "/health";
    const a = (probe && this.candidate) || this.current();
    const remote = addr(socket.remoteAddress);
    if (!a || !trialName(socket.servername) || socket.servername !== a.name || "https://" + host !== a.origin ||
        addr(socket.localAddress) !== a.ip || !(privateIP(remote) || (classroomPublic(a.ip) && classroomPublic(remote)))) throw Error(message);
    req.mypadOrigin = a.origin;
    if (probe || (!classroomPublic(a.ip) && req.path.startsWith("/handouts/")) || req.path === "/auth/ntpc/callback") return true;
    if (req.method === "GET" && req.path === "/" && req.query.join !== undefined) {
      if (req.query.join !== a.ticket) throw Error(message);
      const next = new URL(req.originalUrl, a.origin);
      next.searchParams.delete("join");
      res.append("Set-Cookie", cookie + a.ticket + "; Secure; HttpOnly; SameSite=Lax; Path=/");
      res.redirect(303,"/" + next.search + next.hash);
      return true;
    }
    if (remote !== a.ip && !(req.headers.cookie || "").split(/;\s*/).includes(cookie + a.ticket)) throw Error(message);
    return true;
  }
  status() {
    const a = this.current();
    return { enabled: !!this.saved, reselect: !!this.saved && (this.saved.ip !== this.selected() || (!a && !this.busy)), busy: !!this.busy, notice:this.active && !a ? "憑證已到期或網路已變動，請重新核對網卡並啟用。" : this.notice, origin:a?.origin,
      expiry:a?.expiry, qr:a?.qr, renewAt:a?.renewAt, fingerprint:a?.fingerprint };
  }
  start(port, selected) {
    this.port = port;
    this.selected = selected;
    try { this.saved = this.secret.read("enabled.bin"); }
    catch { this.notice = "無法讀取加密設定，請確認 Windows 登入身分。"; }
    if (this.saved && (this.saved.ip !== selected() || this.saved.terms !== "1.8")) {
      this.saved = null;
      this.notice = "網路或協議已變更，請核對網卡後重新啟用。";
    }
    if (this.saved) return this.refresh();
  }
  async enable() {
    const ip = this.selected();
    if (this.busy || !usable(ip)) throw Error(message);
    const mac = await this.deps.physical(ip);
    if (!mac || ip !== this.selected() || this.busy || this.closed) throw Error(message);
    const saved = { ip, mac, terms:"1.8" };
    this.secret.write("enabled.bin",saved);
    if (this.active && (this.active.ip !== ip || this.active.mac !== mac)) this.active = null;
    this.saved = saved;
    await this.refresh();
  }
  stop(close = false) {
    if (!close) this.secret.write("enabled.bin",null);
    this.closed = close;
    this.saved = this.active = this.candidate = null;
    this.notice = "";
    clearTimeout(this.timer);
  }
  async refresh() {
    if (!this.saved || this.busy || this.closed) return;
    const saved = this.saved;
    const {ip,mac} = saved;
    const valid = () => saved === this.saved && ip === this.selected() && saved.terms === "1.8";
    clearTimeout(this.timer);
    this.busy = true;
    this.notice = "正在核對專屬網址、DNS 與憑證，首次設定可能需要幾分鐘。";
    try {
      if (!valid() || await this.deps.physical(ip) !== mac || !valid()) throw Error(message);
      const {info,material,warning} = await this.deps.prepareLan({
        broker:this.deps.lanBroker(this.secret), secret:this.secret, ip
      });
      if (!valid() || !trialName(info.name) || !info.publicTLS || !Number.isFinite(info.expiry) || info.expiry <= Date.now() || (this.active && this.active.name !== info.name)) throw Error(message);
      const origin = "https://" + info.name + ":" + this.port;
      const ticket = this.current()?.ticket || random();
      const next = {...info, origin, ip, mac, context:createSecureContext({key:material.key,cert:material.cert,minVersion:"TLSv1.2",secureOptions:constants.SSL_OP_NO_TICKET}), ticket};
      this.candidate = next;
      await this.deps.probe(origin,ip,info.fingerprint);
      next.qr = await QRCode.toDataURL(origin + "/?join=" + ticket, {width:320,margin:4});
      if (!valid() || next.expiry <= Date.now() || await this.deps.physical(ip) !== mac || !valid()) throw Error(message);
      this.active = next;
      this.notice = warning || "專屬網址已驗證，iPad 可用 Safari 掃碼登入。";
    } catch (e) {
      if (this.saved) this.notice = /^(無法核對公網|無法核對實體網卡|校內網址|無法完成網域|驗證紀錄|暫時無法取得)/.test(e.message) ? e.message : message;
    } finally {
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
