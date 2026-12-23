import { keepCopy, activeBoardBackup } from "./board-backup.mjs";
/**
 * 教師選用的 Google Drive 連接器。
 * 新北 session 是 MyPad 的唯一登入來源；Drive 權杖不能建立帳號或授予課程權限。
 * 授權使用系統瀏覽器、PKCE 及只監聽 127.0.0.1 的短期 callback，不使用外部中繼。
 * 權杖僅經 Windows safeStorage 加密存入 records；完整備份會移除整張 records 表。
 */
import http from "node:http";
import { DesktopDrive } from "./desktop-drive.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { randomId, hash, md5, fileHash } from "./database.mjs";
import {
  backupFields,
  backupDatePrefix, serverLabel,
  backupInfo,
  downloadBackup,
} from "./drive-backups.mjs";
import { discardStage } from "./backup-archive.mjs";
import { requireTeacher, MAX_FILE_BYTES, fail } from "../web/core.js";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const FOLDER_ROLE = "pcps-mypad-standalone-exports-v1";
const FOLDER_FIELDS =
  "id,name,mimeType,ownedByMe,shared,trashed,appProperties,capabilities(canAddChildren)";
const folderRoles = [
  "mypad-standalone-exports-v1",
  "pcps-mypad-standalone-exports-v1",
];
const idPattern = /^[A-Za-z0-9_-]{1,200}$/;
const assetPattern = /^[a-f0-9]{64}$/;
const key = (sub) => hash(sub);
const sessionKey = (token) =>
  token instanceof DesktopDrive ? token.sessionKey : hash(token);
const cleanName = (name) =>
  String(name || "Drive 教材")
    .replace(/[\x00-\x1f]/g, "")
    .slice(0, 150);
const html = (text) =>
  `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>MyPad Drive 授權</title><main style="font:20px/1.8 system-ui;max-width:680px;margin:15vh auto;padding:30px"><h1>MyPad Google Drive</h1><p>${text}</p><p>請關閉這個分頁，回到 MyPad。</p></main></html>`;

/** 壓縮與逐檔校驗在工作執行緒執行，學生的本機教學服務可繼續回應。 */
function exportInWorker(directory, destination, progress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("../desktop/backup-worker.mjs", import.meta.url),
      { workerData: { action: "export", directory, destination } },
    );
    let result, error;
    worker.on("message", (m) => {
      if (m.progress) progress(m.progress);
      if (m.result) result = m.result;
      if (m.error) error = Error("ZIP 備份建立失敗；原資料保留。");
    });
    worker.on("error", (e) => {
      error = e;
    });
    worker.on("exit", (code) =>
      error || code || !result
        ? reject(error || Error("ZIP 備份未完成。"))
        : resolve(result),
    );
  });
}

/** 限制 Google 回應大小，不把伺服器傳回的任意錯誤內容、網址或權杖印到紀錄。 */
async function bytes(response, max = 1024 * 1024) {
  if (Number(response.headers.get("content-length") || 0) > max) {
    await response.body?.cancel();
    fail("DRIVE_SIZE", "檔案超過大小限制。");
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body || []) {
    total += chunk.length;
    if (total > max) fail("DRIVE_SIZE", "檔案超過大小限制。");
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
async function json(response) {
  try {
    return JSON.parse((await bytes(response)).toString("utf8"));
  } catch {
    fail("DRIVE_RESPONSE", "Google 回應不完整，請稍後重試。");
  }
}

export class TeacherDrive {
  constructor(
    store,
    boards,
    auth,
    vault,
    {
      clientId = "",
      clientSecret = "",
      fetcher = fetch,
      exporter = exportInWorker,
      restoreBackup,
    } = {},
  ) {
    Object.assign(this, {
      store,
      boards,
      auth,
      vault,
      clientId,
      clientSecret,
      fetcher,
      exporter,
      restoreBackup,
    });
    this.shutdown = new AbortController();
    // 身分顯示與 Drive 面板共用目前用戶端的判斷；升級換用戶端後，
    // 舊授權記錄仍保留，但重新授權前不能把舊 Google 帳號顯示為已連接。
    this.auth.driveAccount = (sub) => this.account(sub);
    this.pending = new Map();
    this.jobs = new Map();
    this.refreshing = new Map();
    this.imports = new Set();
    this.starting = new Set();
    this.folderLocks = new Map();
    this.beginning = new Set();
    this.closed = false;
  }
  enabled() {
    return (
      /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(this.clientId) &&
      !!this.vault?.encrypt &&
      !!this.vault?.decrypt
    );
  }
  teacher(token, boardId = null, ownerOnly = false) {
    if (this.closed) fail("DRIVE_CLOSED", "程式正在關閉，請稍後重新開啟。");
    // 僅主程序建立的實例可走本機管理通道，JSON 與 IPC 傳入的純物件仍須通過網頁登入。
    const identity =
      token instanceof DesktopDrive
        ? token.ownerFor(this)
        : this.auth.session(token).identity;
    if (ownerOnly) {
      if (this.store.setting("owner")?.sub !== identity.sub)
        fail("FORBIDDEN", "整機備份僅供本機教學空間擁有者使用。");
    } else if (boardId !== null)
      requireTeacher(this.boards.entry(boardId).data, identity);
    else if (!this.boards.canCreate(identity))
      fail("FORBIDDEN", "只有授課或協同教師可以連接 Google Drive。");
    return identity;
  }
  grant(sub) {
    // 授權依教師身分保存。讀取舊資料時要區分本機登入者、外部 Drive 帳號與目前啟用的 OAuth 用戶端。
    if (this.closed) fail("DRIVE_CLOSED", "程式正在關閉。");
    const sealed = this.store.record("teacher-drive-grant", key(sub));
    if (!sealed) return null;
    try {
      const value = JSON.parse(this.vault.decrypt(sealed));
      return value.clientId === this.clientId ? value : null;
    } catch {
      fail(
        "DRIVE_RECONNECT",
        "無法解密 Drive 授權，請在原 Windows 帳號重新連接。",
      );
    }
  }
  save(sub, grant) {
    if (this.closed) fail("DRIVE_CLOSED", "程式正在關閉。");
    // 不容許明文降級；safeStorage 不可用時整個保存失敗。
    const sealed = this.vault.encrypt(JSON.stringify(grant));
    this.store.transaction(() => {
      this.store.put("teacher-drive-grant", key(sub), sealed);
      this.store.put("teacher-drive-account", key(sub), {
        ...grant.profile,
        clientId: this.clientId,
      });
    });
  }
  readableGrant(sub) {
    // 帳號顯示必須與可解密的授權一致。搬移資料或 Windows 金鑰不同時，
    // 不可僅憑公開姓名紀錄顯示「已連接」，也不可阻止新北登入。
    try {
      return this.grant(sub);
    } catch (error) {
      if (error.code === "DRIVE_RECONNECT") return null;
      throw error;
    }
  }
  account(sub) {
    const p = this.readableGrant(sub)?.profile;
    return p ? { name: p.name, email: p.email } : null;
  }
  status(token, local = false) {
    const who = this.teacher(token),
      grant = this.readableGrant(who.sub),
      account = grant
        ? { name: grant.profile.name, email: grant.profile.email }
        : null;
    const pending = [...this.pending.values()].find(
      (p) => p.sub === who.sub && p.sessionHash === sessionKey(token),
    );
    const backup = this.store.record("teacher-drive-backup", key(who.sub));
    // Windows 關機或中斷後不能永遠顯示「正在備份」，也不能把未校驗的上傳視為成功。
    if (
      backup?.status === "running" &&
      !this.jobs.has(who.sub) &&
      !this.starting.has(who.sub)
    ) {
      backup.status = "error";
      backup.message =
        "上次備份因程式關閉而中斷，尚未確認完成。原資料保留，請重新備份。";
      this.store.put("teacher-drive-backup", key(who.sub), backup);
    }
    return {
      available: this.enabled(),
      local,
      account,
      connected: !!account,
      canBackup: this.store.setting("owner")?.sub === who.sub,
      selected:
        this.store.record("teacher-drive-selection", key(who.sub)) || [],
      pending: pending
        ? {
            status: pending.status,
            message: pending.message || "",
            ...(local &&
            pending.backup &&
            pending.connectionId === grant?.connectionId
              ? { backup: pending.backup }
              : {}),
          }
        : null,
      backup:
        account && (!backup?.email || backup.email === account.email)
          ? backup || null
          : null,
      canRestore: !!(
        local &&
        this.restoreBackup &&
        this.store.setting("owner")?.sub === who.sub
      ),
      restore:
        local &&
        this.restore?.sub === who.sub &&
        this.restore.connectionId === grant?.connectionId
          ? { status: this.restore.status, message: this.restore.message }
          : null,
    };
  }
  async tokenRequest(params) {
    let response;
    try {
      response = await this.fetcher("https://oauth2.googleapis.com/token", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.clientId,
          ...(this.clientSecret ? { client_secret: this.clientSecret } : {}),
          ...params,
        }),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      fail("DRIVE_NETWORK", "無法連線 Google 授權服務，請稍後重試。");
    }
    if (!response.ok) {
      await response.body?.cancel();
      fail(
        "DRIVE_RECONNECT",
        "Google 授權未完成或已失效，請重新連接 Google Drive。",
      );
    }
    const data = await json(response);
    if (!data.access_token || !Number.isFinite(Number(data.expires_in)))
      fail("DRIVE_RESPONSE", "Google 沒有回傳完整授權。");
    return data;
  }
  async access(sub) {
    // 取得短效存取權與建立新連線是不同流程。更新權杖期間可能被中斷連線，不能把舊回覆存到新的授權。
    const grant = this.grant(sub);
    if (!grant) fail("DRIVE_RECONNECT", "請先連接 Google Drive。");
    if (grant.expiresAt > Date.now() + 60000) return grant;
    if (!this.refreshing.has(sub)) {
      const task = (async () => {
        if (!grant.refreshToken)
          fail("DRIVE_RECONNECT", "授權已到期，請重新連接 Google Drive。");
        const next = await this.tokenRequest({
          grant_type: "refresh_token",
          refresh_token: grant.refreshToken,
        });
        if (next.scope && !next.scope.split(" ").includes(DRIVE_SCOPE))
          fail("DRIVE_SCOPE", "尚未取得選取檔案權限。");
        const current = this.grant(sub);
        if (!current || current.connectionId !== grant.connectionId)
          fail("DRIVE_CHANGED", "Drive 帳號已變更，請重試。");
        const result = {
          ...grant,
          accessToken: next.access_token,
          expiresAt: Date.now() + Number(next.expires_in) * 1000,
          refreshToken: next.refresh_token || grant.refreshToken,
        };
        this.save(sub, result);
        return result;
      })().finally(() => this.refreshing.delete(sub));
      this.refreshing.set(sub, task);
    }
    return this.refreshing.get(sub);
  }
  async request(grant, resource, { signal, ...options } = {}) {
    // 只允許固定 Google API；不跟隨轉址，避免把 Bearer 送到任意主機。
    const url = new URL(resource, API);
    if (
      url.origin !== "https://www.googleapis.com" ||
      !/^\/(?:upload\/)?drive\/v3\//.test(url.pathname)
    )
      fail("DRIVE_URL", "Drive API 路徑不正確。");
    // Google 續傳使用 HTTP 308「Resume Incomplete」回報已收的區段。
    // fetch 的 redirect:error 會先把 308 當成轉址而失敗，造成 >4 MB 備份中斷。
    // 僅續傳 PUT 使用 manual 讀取狀態，絕不跟隨 Location，也不轉送 Bearer。
    const resumable =
      options.method === "PUT" && url.pathname === "/upload/drive/v3/files";
    let response;
    try {
      response = await this.fetcher(url.href, {
        ...options,
        redirect: resumable ? "manual" : "error",
        headers: {
          ...options.headers,
          Authorization: "Bearer " + grant.accessToken,
        },
        signal: signal || AbortSignal.timeout(60000),
      });
    } catch {
      fail("DRIVE_NETWORK", "Drive 連線中斷，請稍後重試；原教材仍保留。");
    }
    if (
      ![200, 201].includes(response.status) &&
      !(response.status === 206 && options.headers?.Range) &&
      !(options.method === "DELETE" && response.status === 204) &&
      !(resumable && response.status === 308)
    ) {
      await response.body?.cancel();
      fail(
        response.status === 401 ? "DRIVE_RECONNECT" : "DRIVE_ACCESS",
        response.status === 401
          ? "Drive 授權已失效，請重新連接。"
          : "Drive 無法完成操作。請確認檔案已授權、API 已啟用、空間足夠，且學校允許此應用程式。",
      );
    }
    return response;
  }
  assertCurrent(token, sub, connectionId, boardId = null, owner = false) {
    // 長時間下載與上傳每次等待後都要重查連線，防止帳號切換後仍沿用舊帳號的檔案選擇。
    if (this.closed) fail("DRIVE_CLOSED", "程式正在關閉。");
    const who = this.teacher(token, boardId, owner),
      current = this.grant(sub);
    if (who.sub !== sub || !current || current.connectionId !== connectionId)
      fail("DRIVE_CHANGED", "登入或 Drive 帳號已變更，請重試。");
    return who;
  }
  // 由 MyPad 工作階段發起 Drive 同意流程。允許選取檔案不代表已完成本機教學帳號的登入。
  async begin(token, { local, pick = false, switchAccount = false } = {}) {
    const who = this.teacher(token);
    if (!local)
      fail("DRIVE_LOCAL", "請在安裝 MyPad 的老師電腦操作 Google Drive 授權。");
    if (pick === "backup") this.restoreOwner(token, local);
    if (!this.enabled())
      fail(
        "DRIVE_CONFIG",
        "此安裝包尚未內建 Drive 授權設定，請聯絡維護者取得更新；老師無需填寫 JSON。",
      );
    if (this.beginning.has(who.sub))
      fail("DRIVE_BUSY", "正在開啟 Google 授權，請稍候。");
    this.beginning.add(who.sub);
    try {
      return await this.beginCallback(token, who, pick, switchAccount);
    } finally {
      this.beginning.delete(who.sub);
    }
  }
  async beginCallback(token, who, pick, switchAccount = false) {
    // 同帳號只能保留一個請求；再次操作會取消舊請求，避免晚到的回跳換錯帳號。
    for (const p of this.pending.values()) if (p.sub === who.sub) this.stop(p);
    const state = randomId(),
      verifier = randomId(),
      id = randomId();
    const pending = {
      id,
      sub: who.sub,
      sessionHash: sessionKey(token),
      status: "waiting",
      used: false,
      pick,
      until: Date.now() + 600000,
    };
    const listener = http.createServer(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      );
      const reply = (code, text) => {
        // 回呼要對應發起授權時的待辦。核對所屬帳號與用途後，再決定保存連線或處理選檔。
        res.writeHead(code, { "Content-Type": "text/html; charset=utf-8" });
        res.end(html(text));
      };
      try {
        const query = new URL(req.url, pending.redirect).searchParams;
        if (
          req.method !== "GET" ||
          req.headers.host !== new URL(pending.redirect).host ||
          new URL(req.url, pending.redirect).pathname !== "/callback" ||
          [...query.keys()].some((k) => query.getAll(k).length !== 1) ||
          query.get("state") !== state ||
          pending.used ||
          pending.status !== "waiting"
        ) {
          reply(400, "回傳已過期或不屬於這次授權，請回原看板重試。");
          return;
        }
        pending.used = true;
        pending.status = "processing";
        if (query.has("error"))
          fail("DRIVE_CANCELLED", "已取消 Google 授權，原帳號與教材未變更。");
        const code = query.get("code");
        if (!code || code.length > 8192)
          fail("DRIVE_RESPONSE", "Google 未回傳授權碼。");
        const data = await this.tokenRequest({
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          redirect_uri: pending.redirect,
        });
        if (
          !String(data.scope || "")
            .split(" ")
            .includes(DRIVE_SCOPE)
        )
          fail("DRIVE_SCOPE", "請允許存取您選取的 Drive 檔案，再重試。");
        const provisional = { accessToken: data.access_token };
        const about = await json(
          await this.request(
            provisional,
            "about?fields=user(displayName,emailAddress,permissionId)",
          ),
        );
        const user = about.user;
        if (
          !user?.permissionId ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.emailAddress || "")
        )
          fail("DRIVE_IDENTITY", "Google 未提供可確認的 Drive 帳號。");
        // Google 已登入也必須走授權；不讀瀏覽器 cookie、不拼接新北帳號猜測 Email。
        if (
          this.teacher(token).sub !== who.sub ||
          !this.pending.has(id) ||
          this.closed ||
          pending.until < Date.now() ||
          pending.status !== "processing"
        )
          fail("DRIVE_CHANGED", "授權已取消或登入已變更。");
        // 舊授權無法解密時，仍接受本人剛完成的新授權；不得因嘗試沿用
        // refresh token 而卡住復原。沒有新的 refresh token 仍明確失敗。
        const previous = this.readableGrant(who.sub);
        const profile = {
          name: cleanName(user.displayName),
          email: user.emailAddress.toLowerCase(),
          accountId: String(user.permissionId),
        };
        const grant = {
          clientId: this.clientId,
          connectionId: randomId(),
          profile,
          accessToken: data.access_token,
          refreshToken:
            data.refresh_token ||
            (previous?.profile.accountId === profile.accountId
              ? previous.refreshToken
              : ""),
          expiresAt: Date.now() + Number(data.expires_in) * 1000,
        };
        if (!grant.refreshToken)
          fail(
            "DRIVE_REFRESH",
            "Google 未提供可保存的授權，請重新按連接並允許。",
          );
        const ids = [
          ...new Set(
            (query.get("picked_file_ids") || "").split(",").filter(Boolean),
          ),
        ];
        if (ids.length > 10 || ids.some((x) => !idPattern.test(x)))
          fail("DRIVE_SELECTION", "一次最多選取 10 個教材檔案。");
        if (pick === "backup") {
          if (
            ids.length !== 1 ||
            previous?.profile.accountId !== profile.accountId
          )
            fail(
              "DRIVE_SELECTION",
              "請用目前連接的 Google 帳號選取一份 MyPad 完整備份 ZIP。",
            );
          const meta = await json(
            await this.request(
              grant,
              "files/" + ids[0] + "?fields=" + backupFields,
            ),
          );
          if (
            this.restoreOwner(token, true).sub !== who.sub ||
            !this.pending.has(id) ||
            pending.status !== "processing" ||
            this.grant(who.sub)?.connectionId !== previous.connectionId
          )
            fail("DRIVE_CHANGED", "連接的帳號已變更，請重新選取。");
          pending.backup = backupInfo(meta, true);
          if (!pending.backup || pending.backup.fileId !== ids[0])
            fail("DRIVE_SELECTION", "請選擇自己擁有、可下載的完整備份 ZIP。");
          pending.connectionId = grant.connectionId;
        }
        this.save(who.sub, grant);
        // 完整備份只供本次還原使用，不會列在下一篇貼文的附件選單。
        if (pick !== "backup")
          this.store.put(
            "teacher-drive-selection",
            key(who.sub),
            ids.map((fileId) => ({ fileId })),
          );
        pending.status = "done";
        pending.message =
          pick === "backup"
            ? "已選取 ZIP，請回 MyPad 檢查備份。"
            : pick
              ? "已選取教材，請回 MyPad 匯入。"
              : "Google Drive 已連接。";
        reply(200, pending.message);
      } catch (e) {
        pending.status = "error";
        pending.message = e.code
          ? e.message
          : "Google 授權暫時無法完成，請重試。";
        reply(400, pending.message);
      } finally {
        if (pending.used) {
          clearTimeout(pending.timer);
          listener.close();
        }
      }
    });
    await new Promise((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(0, "127.0.0.1", resolve);
    });
    try {
      this.teacher(token);
    } catch (e) {
      listener.close();
      throw e;
    }
    pending.listener = listener;
    pending.redirect = `http://127.0.0.1:${listener.address().port}/callback`;
    pending.timer = setTimeout(() => {
      pending.status = "error";
      pending.message = "授權已逾時，請重試。";
      listener.close();
    }, 600000);
    pending.timer.unref();
    this.pending.set(id, pending);
    const existing = this.readableGrant(who.sub);
    // 登入提示只使用官方已回傳的 Email，不自行拼接 @apps.ntpc.edu.tw，亦不讀瀏覽器帳號。
    // 桌面 Picker 規定 trigger_onepick 必須搭配 prompt=consent，讓老師確認新選取檔案的存取權。
    // 沿用已驗證帳號提示，只有明確更換帳號才要求 select_account；重整／備份不會走這段授權。
    const hint = switchAccount
      ? ""
      : existing?.profile.email || who.loginProfile?.email || who.email;
    const query = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: pending.redirect,
      response_type: "code",
      scope: DRIVE_SCOPE,
      state,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      access_type: "offline",
      prompt: switchAccount ? "consent select_account" : "consent",
      ...(hint && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hint)
        ? { login_hint: hint }
        : {}),
      ...(pick
        ? {
            trigger_onepick: "true",
            allow_multiple: pick === "backup" ? "false" : "true",
          }
        : {}),
    });
    return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + query };
  }
  stop(p) {
    clearTimeout(p.timer);
    p.listener.close();
    this.pending.delete(p.id);
  }
  disconnect(token) {
    const who = this.teacher(token);
    for (const p of this.pending.values()) if (p.sub === who.sub) this.stop(p);
    for (const kind of [
      "teacher-drive-grant",
      "teacher-drive-account",
      "teacher-drive-selection",
    ])
      this.store.remove(kind, key(who.sub));
    return true; // 僅移除本機連接，不撤銷其他 MyPad 安裝或刪除雲端教材。
  }
  async selected(token) {
    const who = this.teacher(token),
      grant = await this.access(who.sub);
    const selected =
      this.store.record("teacher-drive-selection", key(who.sub)) || [];
    const files = [];
    for (const item of selected) {
      const f = await json(
        await this.request(
          grant,
          `files/${encodeURIComponent(item.fileId)}?fields=${backupFields}&supportsAllDrives=true`,
        ),
      );
      files.push({
        fileId: f.id,
        name: cleanName(f.name),
        mime: f.mimeType,
        size: Number(f.size || 0),
        allowed:
          f.appProperties?.mypadBackup !== "1" &&
          !f.trashed &&
          f.capabilities?.canDownload !== false &&
          ![
            "application/vnd.google-apps.folder",
            "application/vnd.google-apps.shortcut",
          ].includes(f.mimeType),
      });
    }
    this.assertCurrent(token, who.sub, grant.connectionId);
    return files;
  }
  async importMaterial(token, boardId, input) {
    const identity = this.teacher(token, boardId);
    if (this.restore?.status === "running" || this.imports.has(identity.sub))
      fail("DRIVE_BUSY", "正在匯入教材，請等待完成。");
    this.imports.add(identity.sub);
    try {
      return await this.importOne(token, boardId, input);
    } finally {
      this.imports.delete(identity.sub);
    }
  }
  async importOne(token, boardId, input) {
    // 教材匯入是把選定的 Drive 檔案轉成看板資源，與會取代本機資料的完整備份還原分開。
    const who = this.teacher(token, boardId);
    if (
      !assetPattern.test(input?.id || "") ||
      !idPattern.test(input?.fileId || "")
    )
      fail("INVALID_INPUT", "教材選取資料不正確。");
    if (
      !(this.store.record("teacher-drive-selection", key(who.sub)) || []).some(
        (f) => f.fileId === input.fileId,
      )
    )
      fail("DRIVE_SELECTION", "請先使用 Google 選檔介面選取這份教材。");
    const grant = await this.access(who.sub);
    const meta = await json(
      await this.request(
        grant,
        `files/${input.fileId}?fields=${backupFields}&supportsAllDrives=true`,
      ),
    );
    if (meta.appProperties?.mypadBackup === "1")
      fail("DRIVE_SELECTION", "完整備份含私人資料，不能加入貼文。");
    if (meta.trashed || meta.capabilities?.canDownload === false)
      fail("DRIVE_ACCESS", "這份教材無法下載。");
    const native = /^application\/vnd\.google-apps\./.test(meta.mimeType);
    const exportable = [
      "application/vnd.google-apps.document",
      "application/vnd.google-apps.presentation",
      "application/vnd.google-apps.spreadsheet",
      "application/vnd.google-apps.drawing",
    ].includes(meta.mimeType);
    if (native && !exportable)
      fail("DRIVE_TYPE", "這種 Google 檔案無法匯入，請先匯出成 PDF。");
    if (
      !native &&
      (!Number.isSafeInteger(Number(meta.size)) ||
        Number(meta.size) < 1 ||
        Number(meta.size) > MAX_FILE_BYTES)
    )
      fail("DRIVE_SIZE", "單份教材上限 100 MB，且不能是空檔案。");
    const download = await this.request(
      grant,
      native
        ? `files/${input.fileId}/export?mimeType=application%2Fpdf`
        : `files/${input.fileId}?alt=media&supportsAllDrives=true`,
    );
    const content = await bytes(
      download,
      native ? 10 * 1024 * 1024 : MAX_FILE_BYTES,
    );
    if (
      !content.length ||
      (!native &&
        (content.length !== Number(meta.size) ||
          (meta.md5Checksum && md5(content) !== meta.md5Checksum)))
    )
      fail("DRIVE_INTEGRITY", "教材下載不完整，尚未加入貼文，請重試。");
    const identity = this.assertCurrent(
      token,
      who.sub,
      grant.connectionId,
      boardId,
    );
    // 保存副本進既有 assets/files；學生讀取本機附件，不需要 Google Drive 授權。
    return this.store.transaction(() =>
      this.boards.saveAsset(
        this.boards.entry(boardId),
        identity,
        {
          id: input.id,
          name: native
            ? cleanName(meta.name).replace(/\.pdf$/i, "") + ".pdf"
            : cleanName(meta.name),
          mime: native ? "application/pdf" : meta.mimeType,
        },
        content,
        "upload",
      ),
    );
  }
  restoreOwner(token, local) {
    const who = this.teacher(token, null, true);
    if (!local || !this.restoreBackup)
      fail(
        "DRIVE_LOCAL",
        "請在安裝 MyPad 的教師電腦開啟桌面程式，再匯入完整備份。",
      );
    return who;
  }
  async listBackups(token, local, pageToken = "") {
    const who = this.restoreOwner(token, local);
    if (typeof pageToken !== "string" || pageToken.length > 4096)
      fail("INVALID_INPUT", "請重新載入備份清單。");
    const grant = await this.access(who.sub);
    this.assertCurrent(token, who.sub, grant.connectionId, null, true);
    // 同時列出舊版存在根目錄的備份，不建立資料夾或改動任何 Drive 檔案。
    const params = new URLSearchParams({
      q: "trashed = false and 'me' in owners and appProperties has { key='mypadBackup' and value='1' }",
      spaces: "drive",
      fields: "nextPageToken,incompleteSearch,files(" + backupFields + ")",
      orderBy: "createdTime desc",
      pageSize: "50",
      ...(pageToken ? { pageToken } : {}),
    });
    const result = await json(await this.request(grant, "files?" + params));
    this.assertCurrent(token, who.sub, grant.connectionId, null, true);
    if (!Array.isArray(result.files) || result.incompleteSearch)
      fail("DRIVE_RESPONSE", "無法完整讀取備份清單，請重新整理。");
    return {
      files: result.files.map((f) => backupInfo(f)).filter(Boolean),
      nextPageToken: result.nextPageToken || "",
    };
  }
  startRestore(token, local, input) {
    // 使用者選檔到真正下載之間，雲端內容可能改變。以 fileId 及校驗值重查，再把隔離副本交給桌面確認。
    const who = this.restoreOwner(token, local);
    if (typeof input?.fileId !== "string" || !idPattern.test(input.fileId))
      fail("INVALID_INPUT", "請先選擇要匯入的備份。");
    if (
      this.restore?.status === "running" ||
      this.jobs.size ||
      this.starting.size ||
      this.imports.size
    )
      fail("DRIVE_BUSY", "正在處理其他備份或教材，請稍後重試。");
    const connectionId = this.grant(who.sub)?.connectionId;
    if (!connectionId) fail("DRIVE_RECONNECT", "請先連接 Google Drive。");
    const check = () =>
      this.assertCurrent(token, who.sub, connectionId, null, true);
    const job = {
      sub: who.sub,
      connectionId,
      status: "running",
      message: "正在核對備份資訊…",
    };
    this.restore = job;
    const report = (message) => {
      job.message = message;
    };
    const run = async () => {
      const parent = path.dirname(this.store.directory);
      const stage = fs.mkdtempSync(path.join(parent, ".mypad-drive-import-"));
      const source = path.join(stage, "backup.zip");
      let discarded = false;
      const discard = () => {
        if (!discarded) discardStage(stage, parent);
        discarded = true;
      };
      try {
        this.downloadingBackup = true;
        this.imports.add(who.sub);
        const grant = await this.access(who.sub);
        check();
        const request = (resource, options) =>
          this.request(grant, resource, options);
        const meta = await json(
          await request("files/" + input.fileId + "?fields=" + backupFields),
        );
        check();
        // 另選的 ZIP 必須來自這次登入與連線。不能只憑檔名相同便視為已選取的備份。
        const picked = [...this.pending.values()].some(
          (p) =>
            p.sessionHash === sessionKey(token) &&
            p.connectionId === connectionId &&
            p.status === "done" &&
            p.backup?.fileId === input.fileId &&
            p.backup.checksum === input.checksum,
        );
        const file = backupInfo(meta, picked);
        if (
          !file ||
          file.fileId !== input.fileId ||
          file.checksum !== input.checksum
        )
          fail(
            "DRIVE_SELECTION",
            "檔案已變更或不是可用的備份，請重新選取自己擁有的 MyPad ZIP。",
          );
        await downloadBackup({
          file,
          stage,
          source,
          request,
          check,
          report,
          signal: this.shutdown.signal,
        });
        check();
        this.downloadingBackup = false;
        this.imports.delete(who.sub);
        report("正在檢查 ZIP 與附件，請稍候…");
        // 桌面端使用原有隔離驗證與確認視窗。此時不佔用 HTTP 或下載鎖，避免還原關機等待自己。
        const result = await this.restoreBackup({
          source,
          file,
          check,
          discard,
          report,
        });
        job.status = result ? "done" : "cancelled";
        report(
          result
            ? "備份還原完成，請重新開啟 MyPad。"
            : "已取消還原，原有資料未變更。",
        );
      } finally {
        this.downloadingBackup = false;
        this.imports.delete(who.sub);
        discard();
      }
    };
    this.restoreTask = run().catch((error) => {
      job.status = "error";
      report(
        String(error.code).startsWith("DRIVE_")
          ? error.message
          : "備份匯入未完成。請確認選擇 MyPad 完整備份 ZIP、磁碟空間及網路連線。",
      );
    });
    return { status: job.status, message: job.message };
  }
  async startBackup(token, operationId, value = "") {
    const label = serverLabel(value);
    // 備份以工作識別追蹤。畫面更新進度時應繼續查詢同一筆工作，不再次產生新 ZIP。
    const who = this.teacher(token, null, true);
    if (this.restore?.status === "running")
      fail("DRIVE_BUSY", "正在還原備份，請稍後重試。");
    if (!assetPattern.test(operationId || ""))
      fail("INVALID_INPUT", "備份識別碼不正確。");
    const old = this.store.record("teacher-drive-backup", key(who.sub));
    if (this.jobs.has(who.sub)) return old;
    if (this.starting.has(who.sub))
      fail("DRIVE_BUSY", "正在準備備份，請稍候。");
    if (old?.operationId === operationId && old.status === "done") return old;
    this.restore = null;
    this.starting.add(who.sub);
    let grant;
    try {
      grant = await this.access(who.sub);
      this.assertCurrent(token, who.sub, grant.connectionId, null, true);
    } finally {
      this.starting.delete(who.sub);
    }
    const job = {
      email: grant.profile.email,
      operationId, label,
      status: "running",
      message: "正在建立完整 ZIP 備份…",
      startedAt: new Date().toISOString(),
    };
    const report = (message) => {
      Object.assign(job, { message });
      this.store.put("teacher-drive-backup", key(who.sub), job);
    };
    report(job.message);
    const task = this.backup(token, who, grant, job, report)
      .catch((e) => {
        job.status = "error";
        report(e.code ? e.message : "備份未完成；原本機資料保留，請稍後重試。");
      })
      .finally(() => this.jobs.delete(who.sub));
    this.jobs.set(who.sub, task);
    return job;
  }
  /** 查找同一 Google 帳號中由 MyPad 建立的匯出資料夾；不擴大為整個 Drive 權限。
   * 以應用程式標記及 ownedByMe 辨識，不能把其他人分享的同名資料夾當成備份目的地。
   * 每次查雲端，可在重裝或換機後重用；已刪除／無寫入權限者不採用。
   */
  async vaultFolder(token, who, grant, boardId = null) {
    const root = await this.exportFolder(token, who, grant, boardId);
    const name = boardId === null ? "Server" : "Pad";
    return this.exportFolder(token, who, grant, boardId, root.id, name);
  }
  async exportFolder(token, who, grant, boardId = null, parent = "root", name = "MyPad") {
    // 同一帳號的多次請求可能同時發現沒有 MyPad 資料夾。共用建立中的結果，避免備份散落到多個同名目錄。
    const lockKey = key(this.clientId + ":" + grant.profile.accountId + ":" + parent + ":" + name);
    if (!this.folderLocks.has(lockKey)) {
      const task = (async () => {
        const valid = (f) =>
          idPattern.test(f?.id || "") &&
          f.name === name &&
          f.shared !== true &&
          f.mimeType === FOLDER_MIME &&
          !f.trashed &&
          f.ownedByMe === true &&
          f.capabilities?.canAddChildren === true &&
          folderRoles.includes(f.appProperties?.mypadRole);
        const roles = folderRoles.map(
          (role) =>
            "appProperties has { key='mypadRole' and value='" + role + "' }",
        );
        const query =
          "trashed = false and name = '" + name + "' and '" + parent + "' in parents and mimeType = '" +
          FOLDER_MIME +
          "' and 'me' in owners and (" +
          roles.join(" or ") +
          ")";
        let next;
        for (let page = 0; page < 10; page++) {
          this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
          const params = new URLSearchParams({
            q: query,
            spaces: "drive",
            pageSize: "100",
            orderBy: "createdTime",
            fields: `nextPageToken,incompleteSearch,files(${FOLDER_FIELDS})`,
            ...(next ? { pageToken: next } : {}),
          });
          const result = await json(
            await this.request(grant, "files?" + params),
          );
          this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
          if (!Array.isArray(result.files) || result.incompleteSearch)
            fail(
              "DRIVE_FOLDER",
              "無法確認 MyPad 資料夾，請稍後重試；尚未上傳備份。",
            );
          const found = result.files.find(valid);
          if (found) return { id: found.id, name: cleanName(found.name) };
          next = result.nextPageToken;
          if (!next) break;
          if (page === 9)
            fail("DRIVE_FOLDER", "MyPad 資料夾搜尋尚未完成，請稍後重試。");
        }
        this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
        const created = await json(
          await this.request(
            grant,
            "files?fields=" + encodeURIComponent(FOLDER_FIELDS),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name,
                mimeType: FOLDER_MIME,
                parents: [parent],
                appProperties: { mypadRole: FOLDER_ROLE },
              }),
            },
          ),
        );
        this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
        if (!valid(created))
          fail(
            "DRIVE_FOLDER",
            "Google 尚未確認 MyPad 資料夾建立成功，請重試。",
          );
        return { id: created.id, name: cleanName(created.name) };
      })().finally(() => this.folderLocks.delete(lockKey));
      this.folderLocks.set(lockKey, task);
    }
    const folder = await this.folderLocks.get(lockKey);
    this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
    return folder;
  }
  async nextBackupName(token, who, grant, folder, startedAt, prefix, boardId = null) {
    // 以工作開始日決定前綴。若今天只有第 1、3 份，下一份仍取 4，不能以檔案總數推算或重用缺號。
    const base = prefix || backupDatePrefix(new Date(startedAt));
    const match = new RegExp("^" + Array.from(base.split(""), c => "\\u" + c.charCodeAt(0).toString(16).padStart(4,"0")).join("") + "(?:-([0-9]+))?\\.zip$", "i");
    // 剛上傳的 ZIP 可能尚未被 Drive 搜尋索引收錄，沿用同資料夾最後驗證成功的序號當下限。
    const last = this.store.record("teacher-drive-sequence", key(folder.id));
    let next = "",
      highest = Number(match.exec(last || "")?.[1] || 0);
    // Drive 允許同名檔，從已存在的最大序號往後排，不以項目總數或本機計數器猜測。
    do {
      this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
      const params = new URLSearchParams({
        q:
          "trashed = false and 'me' in owners and '" +
          folder.id +
          "' in parents and name contains '" +
          base.replaceAll("'", "\\'") +
          "'",
        spaces: "drive",
        fields: "nextPageToken,incompleteSearch,files(name,trashed)",
        pageSize: "1000",
        ...(next ? { pageToken: next } : {}),
      });
      const result = await json(await this.request(grant, "files?" + params));
      this.assertCurrent(token, who.sub, grant.connectionId, boardId, boardId === null);
      if (
        !Array.isArray(result.files) ||
        result.incompleteSearch ||
        (next && result.nextPageToken === next)
      )
        fail("DRIVE_RESPONSE", "無法確認今天的備份編號，請稍後重試。");
      for (const file of result.files) {
        const parts = !file.trashed && match.exec(file.name);
        if (parts) highest = Math.max(highest, Number(parts[1] || 0));
      }
      next = result.nextPageToken;
    } while (next);
    if (!Number.isSafeInteger(highest + 1))
      fail("DRIVE_RESPONSE", "備份編號超出範圍。");
    return base + "-" + (highest + 1) + ".zip";
  }
  async backup(token, who, grant, job, report) {
    // 先在本機形成完整備份，再分段送往 Drive。傳輸完成後仍須核對遠端檔案才算成功。
    const connectionId = grant.connectionId;
    const parent = path.dirname(this.store.directory),
      stage = fs.mkdtempSync(path.join(parent, ".mypad-drive-"));
    const file = path.join(stage, "backup.zip");
    try {
      const snapshot = await this.exporter(this.store.directory, file, report);
      this.assertCurrent(token, who.sub, grant.connectionId, null, true);
      const length = fs.statSync(file).size,
        expected = fileHash(file);
      report("ZIP 已通過本機檢查，正在準備 Google Drive 的 MyPad 資料夾…");
      // 大型備份壓縮可能超過存取權杖有效期；刷新後仍核對原連接，避免中途換帳號。
      grant = await this.access(who.sub);
      this.assertCurrent(token, who.sub, connectionId, null, true);
      const prefix = backupDatePrefix(new Date(job.startedAt), job.label);
      let folder, minimum = 1;
      try {
        folder = await this.vaultFolder(token, who, grant);
        const remote = await this.nextBackupName(token, who, grant, folder, job.startedAt, prefix);
        minimum = Number(remote.slice(prefix.length + 1, -4));
      } finally {
        this.assertCurrent(token, who.sub, grant.connectionId, null, true);
        job.localName = await keepCopy(this.store.directory, file, prefix, minimum, false);
        report("已保存本機 MyPad／Server／" + job.localName);
      }
      const filename = job.filename = job.localName;
      await this.uploadZip(token, who, grant, job, report, file, snapshot, folder, filename, length, expected, null);
    } finally {
      discardStage(stage, parent);
    }
  }
  // 單板與整機共用分段傳送與遠端校驗。Drive 的備份標記保持互斥。
  async uploadZip(token, who, grant, job, report, file, snapshot, folder, filename, length, expected, boardId) {
  const connectionId = grant.connectionId;
      job.folder = {
        id: folder.id,
        name: folder.name,
        url: "https://drive.google.com/drive/folders/" + folder.id,
      };
      report("正在上傳至 " + grant.profile.email + "／" + folder.name + "…");
      // 每次新建獨立 ZIP，不覆寫既有雲端備份；Google 回傳的續傳網址亦限制主機與路徑。
      const start = await this.request(
        grant,
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,sha256Checksum,md5Checksum",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Upload-Content-Type": "application/zip",
            "X-Upload-Content-Length": String(length),
          },
          body: JSON.stringify({
            name: filename,
            mimeType: "application/zip",
            parents: [folder.id],
            description: boardId === null ? "MyPad 完整備份" : "MyPad 單一看板備份",
            appProperties: { ...(boardId === null ? { mypadBackup: "1" } : { mypadBoardBackup: "1", teacher: key(who.sub) }), operationId: job.operationId },
          }),
        },
      );
      const location = start.headers.get("location");
      if (
        !location ||
        !location.startsWith(
          "https://www.googleapis.com/upload/drive/v3/files?",
        )
      )
        fail("DRIVE_RESPONSE", "Google 未回傳有效的上傳位置。");
      const fd = fs.openSync(file, "r");
      let final;
      try {
        // 每次只保留當段資料。下一段起點以實際確認的進度為準，斷線時不可先把整段計為成功。
        for (let offset = 0; offset < length;) {
          this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
          grant = await this.access(who.sub);
          this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
          const block = Buffer.alloc(
            Math.min(4 * 1024 * 1024, length - offset),
          );
          const count = fs.readSync(fd, block, 0, block.length, offset);
          if (count !== block.length)
            fail("DRIVE_INTEGRITY", "本機備份檔案讀取不完整。");
          const response = await this.request(grant, location, {
            method: "PUT",
            headers: {
              "Content-Type": "application/zip",
              "Content-Range": `bytes ${offset}-${offset + count - 1}/${length}`,
            },
            body: block,
          });
          if (response.status === 308) {
            if (
              response.headers.get("range") !==
                `bytes=0-${offset + count - 1}` ||
              offset + count >= length
            )
              fail("DRIVE_INTEGRITY", "Google 上傳進度不一致，請重新備份。");
          } else {
            if (offset + count !== length)
              fail("DRIVE_INTEGRITY", "Google 過早結束上傳，未確認完整保存。");
            final = await json(response);
          }
          offset += count;
          report("正在上傳 ZIP：" + Math.round((offset * 100) / length) + "%");
        }
      } finally {
        fs.closeSync(fd);
      }
      this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
      if (!idPattern.test(final?.id || ""))
        fail("DRIVE_INTEGRITY", "Google 未確認備份檔案。");
      const verified = await json(
        await this.request(
          grant,
          `files/${final.id}?fields=id,name,size,sha256Checksum,md5Checksum,parents`,
        ),
      );
      this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
      let actualHash = verified.sha256Checksum;
      if (
        !Array.isArray(verified.parents) ||
        !verified.parents.includes(folder.id)
      )
        fail("DRIVE_FOLDER", "備份未保存到預期的 MyPad 資料夾，尚未確認成功。");
      if (verified.name && verified.name !== filename)
        fail("DRIVE_INTEGRITY", "雲端備份檔名不符，請重新檢查。");
      if (Number(verified.size) !== length)
        fail("DRIVE_INTEGRITY", "雲端備份大小不一致，尚未確認成功。");
      if (!actualHash) {
        // Google 的 SHA-256 欄位為 if available；沒有時讀回串流驗證，不能直接報成功。
        report("正在讀回雲端備份並校驗，請保持 MyPad 開啟…");
        const downloaded = await this.request(
          grant,
          `files/${final.id}?alt=media`,
        );
        const digest = createHash("sha256");
        let total = 0;
        for await (const chunk of downloaded.body || []) {
          this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
          total += chunk.length;
          if (total > length)
            fail("DRIVE_INTEGRITY", "雲端備份大小不一致，尚未確認成功。");
          digest.update(chunk);
        }
        if (total !== length)
          fail("DRIVE_INTEGRITY", "雲端備份讀取不完整，尚未確認成功。");
        actualHash = digest.digest("hex");
      }
      this.assertCurrent(token, who.sub, connectionId, boardId, boardId === null);
      if (actualHash !== expected)
        fail(
          "DRIVE_INTEGRITY",
          "雲端備份大小或 SHA-256 不一致，尚未確認成功。",
        );
      job.status = "done";
      job.fileId = final.id;
      job.url = "https://drive.google.com/file/d/" + final.id + "/view";
      this.store.put(
        "teacher-drive-sequence",
        key(folder.id),
        filename,
        48 * 60 * 60 * 1000,
      );
      job.sha256 = expected;
      job.bytes = length;
      job.summary = {
        boards: snapshot.boards,
        posts: snapshot.posts,
        files: snapshot.files,
      };
      report(
        "ZIP 已保存到本機備份資料夾及 Google Drive／MyPad／" +
          folder.name +
          "／" +
          filename +
          "，雲端大小及 SHA-256 核對一致。",
      );
  }
  async close() {
    await activeBoardBackup(this.store)?.catch(() => {});
    this.closed = true;
    this.shutdown.abort();
    if (this.downloadingBackup) await this.restoreTask;
    for (const p of this.pending.values()) this.stop(p);
    await Promise.allSettled([
      ...this.jobs.values(),
      ...this.refreshing.values(),
    ]);
  }
}
