/**
 * 新北市教育帳號專用登入。官方簽章、一次性 state/nonce、瀏覽器 verifier 都必須通過。
 * 舊 Google 主體 ID 只作為資料歸屬識別碼保留，不再用於 Google 登入或外部服務。
 * 擁有者建立與舊身分轉換只能由受限的 Electron IPC 發起；網頁不能自行升權。
 */
import { createHash } from "node:crypto";
import { randomId, hash } from "./database.mjs";
import { fail } from "../web/core.js";
import { IdentityLinks } from "./identity-links.mjs";
import { NativeIdentityMigration } from "./ntpc-migration.mjs";
import { LoginDiagnostics } from "./login-diagnostics.mjs";
import {
  ntpcLoginURL,
  inspectNtpcAssertion,
  verifyNtpcAssertion,
} from "./ntpc-openid.mjs";
const digest = (v) => createHash("sha256").update(v).digest("base64url");
export class Authentication {
  constructor(store, boards, vault, { verifyNtpc = verifyNtpcAssertion } = {}) {
    this.store = store;
    this.boards = boards;
    this.verifyNtpc = verifyNtpc;
    this.links = new IdentityLinks(store);
    this.migrations = new NativeIdentityMigration(store, this.links);
    this.diagnostics = new LoginDiagnostics(store);
    // 第一次切換專用版時使舊登入失效；不修改課程、附件、綁定或歷史作者。
    // 不需要解密舊憑證；舊設定只留在資料庫供原版復原，專用版絕不讀取或使用。
    if (!store.setting("ntpcOnlySessionsV1"))
      store.transaction(() => {
        store.db.exec(
          "DELETE FROM records WHERE kind IN ('session','oauth','firebase-request','handoff','identity-confirm','grant-drive','grant-classroom')",
        );
        store.setSetting("ntpcOnlySessionsV1", true);
      });
    this.diagnostics.record("service-start");
  }
  /** 專用版只公開新北登入能力。 */
  providers() {
    return { ntpc: true };
  }
  ready() {
    return !!this.store.setting("owner");
  }
  /** 只有 Electron 主程序可呼叫，未提供網路 RPC；避免 LAN 使用者搶先取得本機擁有權。 */
  prepareNtpcOwner(origin) {
    if (this.store.setting("owner"))
      fail("OWNER_SETUP", "已有授課教師，請從本機管理程式轉換舊帳號。");
    const capability = randomId();
    this.store.put("ntpc-owner", hash(capability), { origin }, 600000);
    this.diagnostics.record("desktop-setup");
    const url = new URL("/?view=home", origin);
    url.hash = new URLSearchParams({ ntpcSetup: capability }).toString();
    return url.href;
  }
  beginNtpc(
    boardId,
    verifierHash,
    origin,
    view = "home",
    token = null,
    kind = "login",
    setup = null,
    browserProof = null,
  ) {
    // 記錄本次要登入的看板與目的。一般登入、設定擁有者與連結帳號不能只依回呼中的參數區分。
    const browserMode = browserProof !== null;
    if (
      !(browserMode ? /^[a-f0-9]{64}$/.test(browserProof) : /^[A-Za-z0-9_-]{43}$/.test(verifierHash || "")) ||
      !["login", "link"].includes(kind)
    )
      fail("OPENID", "新北登入請求不正確。");
    const identity = kind === "link" ? this.session(token).identity : null;
    let ownerSetup = false;
    let migration = null;
    if (
      typeof setup === "string" &&
      this.store.record("ntpc-migration", hash(setup))
    ) {
      migration = this.store.record("ntpc-migration", hash(setup));
      if (migration.origin !== origin || kind !== "login")
        fail("OPENID", "轉換連結不屬於這個入口。");
      this.store.remove("ntpc-migration", hash(setup));
      kind = "migration";
    }
    if (setup && this.store.setting("owner") && !migration)
      fail("OPENID", "轉換連結已使用或過期，請由本機管理程式重新產生。");
    if (!this.store.setting("owner")) {
      const pending =
        typeof setup === "string" &&
        this.store.record("ntpc-owner", hash(setup));
      if (!pending || pending.origin !== origin)
        fail(
          "OWNER_SETUP",
          "請先由老師在桌面程式按「使用新北帳號建立教學空間」。",
        );
      this.store.remove("ntpc-owner", hash(setup));
      ownerSetup = true;
    }
    const state = randomId(),
      returnTo = new URL("/auth/ntpc/callback", origin);
    returnTo.searchParams.set("state", state);
    this.store.put(
      "ntpc-request",
      hash(state),
      {
        boardId,
        verifierHash: browserMode ? digest(browserProof) : verifierHash,
        proofMethod: browserMode ? "browser-cookie-v1" : "legacy-verifier",
        ...(browserMode ? { browserCookieId: state } : {}),
        origin,
        view,
        kind,
        ownerSetup,
        migration,
        sub: identity?.sub,
        sessionHash: token ? hash(token) : null,
        returnTo: returnTo.href,
      },
      600000,
    );
    this.diagnostics.record("request-created", { ownerSetup, browserCookieMode: browserMode });
    return { url: ntpcLoginURL(returnTo.href, origin), ...(browserMode ? { browserCookieId: state } : {}) };
  }
  /** 只能由 HTTP 層讀到的 Cookie 進入，不能採用 JSON 本文傳來的持有證明。 */
  requireBrowserProof(proof) {
    if (!/^[a-f0-9]{64}$/.test(proof || "")) {
      this.diagnostics.record("browser-rejected", { reason: "NTPC-B01", browserCookieMode: true });
      fail("OPENID_COOKIE", "瀏覽器未保留本次登入 Cookie [NTPC-B01]。請允許這個 MyPad 網址使用 Cookie，並由桌面重新開始。");
    }
    return proof;
  }
  beginNtpcBrowser(boardId, proof, origin, view = "home", setup = null) {
    return this.beginNtpc(boardId, null, origin, view, null, "login", setup, this.requireBrowserProof(proof));
  }
  finishNtpcBrowser(boardId, code, proof) {
    return this.finish(boardId, code, proof || "", "browser-cookie-v1");
  }
  browserCookieId(code) {
    if (!/^[a-f0-9]{64}$/.test(code || "")) return null;
    return this.store.record("handoff", hash(code))?.browserCookieId || null;
  }
  async ntpcCallback(params, origin) {
    // 身分提供者的回覆先通過 OpenID 檢查，再交回瀏覽器。此時還要核對原始請求，不能直接建立授課權限。
    const state = params?.state;
    if (!/^[a-f0-9]{64}$/.test(state || ""))
      fail("OPENID", "新北登入請求不正確。");
    const pending = this.store.record("ntpc-request", hash(state));
    if (!pending || pending.origin !== origin)
      fail("OPENID", "登入請求已過期，請回到原看板重新登入。");
    this.store.remove("ntpc-request", hash(state));
    const { subject, nonce, profile } = inspectNtpcAssertion(
      params,
      pending.returnTo,
    );
    const nonceKey = hash(nonce);
    if (this.store.record("ntpc-nonce", nonceKey))
      fail("OPENID", "新北登入回應已使用。");
    try {
      await this.verifyNtpc(params, pending.returnTo);
    } catch {
      fail("OPENID", "新北身分驗證未通過，請回到原看板重新登入。");
    }
    // 驗證等待期間可能有另一個 callback；成功後再次檢查並立即占用 nonce。
    if (this.store.record("ntpc-nonce", nonceKey))
      fail("OPENID", "新北登入回應已使用。");
    this.store.put("ntpc-nonce", nonceKey, true, 600000);
    this.diagnostics.record("callback-verified", { ownerSetup: pending.ownerSetup });
    if (!pending.ownerSetup && !this.store.setting("owner"))
      fail("OWNER_SETUP", "請先完成本機教師設定。");
    const identity = this.links.resolve("ntpc", subject, profile);
    if (
      pending.ownerSetup &&
      !profile.affiliations.some((x) => x.role === "教師")
    )
      fail(
        "OWNER_SETUP",
        "新北帳號未提供教師身分，不能建立本機教學空間。請確認登入帳號及資料授權。",
      );
    if (pending.kind === "migration") {
      this.migrations.validate(pending.migration.sub, {
        provider: "ntpc",
        subject,
        profile,
      });
    }
    // 此資料只能來自官方簽章驗證成功的回應，協同教師授權不採信使用者輸入的職稱。
    this.store.setSetting("ntpcVerified:" + hash(identity.sub), {
      ...profile,
      sub: identity.sub,
    });
    return this.handoff(pending, identity, {
      provider: "ntpc",
      subject,
      profile,
    });
  }
  handoff(pending, identity, external = null) {
    // 回跳只攜帶一次性交接碼。由 finish 核對看板與原瀏覽器的證明後，才能繼續登入或連結流程。
    if (pending.kind === "link") {
      const current = this.store.record("session", pending.sessionHash);
      if (!current || current.identity.sub !== pending.sub)
        fail("LOGIN_REQUIRED", "原登入已過期，請重新登入後綁定。");
      this.links.assertAvailable(
        external.provider,
        external.subject,
        current.identity,
      );
    }
    const code = randomId();
    this.store.put(
      "handoff",
      hash(code),
      {
        identity,
        external,
        ownerSetup: pending.ownerSetup,
        migration: pending.migration,
        verifierHash: pending.verifierHash,
        proofMethod: pending.proofMethod || "legacy-verifier",
        ...(pending.browserCookieId ? { browserCookieId: pending.browserCookieId } : {}),
        boardId: pending.boardId,
        kind: pending.kind,
        sessionHash: pending.sessionHash,
        sub: pending.sub,
      },
      600000,
    );
    const target = new URL(
      this.boards.url(pending.origin, pending.boardId, pending.view),
    );
    target.hash = new URLSearchParams({ login: code }).toString();
    this.diagnostics.record("handoff-created", { ownerSetup: pending.ownerSetup });
    return { url: target.href, kind: pending.kind };
  }
  account(token) {
    const identity = this.session(token).identity;
    return {
      identity,
      linked: this.links.providers(identity),
      available: this.providers(),
    };
  }
  confirmLink(token, ticket) {
    // 連結只改變日後如何找到同一個本機身分。既有貼文和看板仍以原 sub 辨認作者。
    return this.store.transaction(() => {
      const current = this.session(token),
        key = hash(String(ticket)),
        pending = this.store.record("identity-confirm", key);
      if (
        !pending ||
        pending.sessionHash !== hash(token) ||
        pending.sub !== current.identity.sub
      )
        fail("OPENID", "帳號綁定確認已過期，請重試。");
      const { provider, subject, profile } = pending.external;
      const identity = this.links.bind(
        provider,
        subject,
        profile,
        current.identity,
      );
      this.store.remove("identity-confirm", key);
      // 綁定後讓目前分頁更新顯示；不延長登入期限（原 records expires 保留）。
      this.store.db
        .prepare("UPDATE records SET value=? WHERE kind='session' AND id=?")
        .run(JSON.stringify({ ...current, identity }), hash(token));
      return { token, identity };
    });
  }
  cancelLink(token, ticket) {
    this.session(token);
    const key = hash(String(ticket)),
      pending = this.store.record("identity-confirm", key);
    if (pending?.sessionHash === hash(token))
      this.store.remove("identity-confirm", key);
    return true;
  }
  session(token) {
    if (!/^[a-f0-9]{64}$/.test(token || ""))
      fail("LOGIN_REQUIRED", "請先登入 MyPad。");
    const session = this.store.record("session", hash(token));
    if (!session)
      fail("LOGIN_REQUIRED", "登入已過期，請重新登入；資料仍保存在老師電腦。");
    // 顯示層可以反映新北最新資料與目前 Drive 帳號；不覆寫 sub/email 等課程授權欄位。
    // 瀏覽器已登入 Google 並不是 MyPad 已取得其身分的證據，僅顯示實際 Drive API 確認的帳號。
    const verified = this.store.setting("ntpcVerified:" + hash(session.identity.sub));
    // 由目前啟用的 Drive 連接器核對 clientId；不能只因舊授權記錄存在就顯示已連接。
    const drive = this.driveAccount?.(session.identity.sub) || null;
    return { ...session, identity: { ...session.identity,
      loginProfile: verified ? { name: verified.name, email: verified.email || "", school: verified.school || "" } : null,
      googleDriveAccount: drive ? { name: drive.name, email: drive.email } : null } };
  }
  finish(boardId, code, verifier, proofMethod = "legacy-verifier") {
    // 代碼有效、看板相同、證明方式與內容一致，三者都成立才消耗紀錄。診斷只保留檢查結果。
    // 四種失敗不可再共用同一訊息；代碼只描述檢查結果，不公開憑證或身分。
    const reject = (reason, message, checks = {}) => {
      this.diagnostics.record("handoff-rejected", { ...checks, reason });
      fail("OAUTH", message + " [" + reason + "]");
    };
    if (typeof code !== "string" || typeof verifier !== "string")
      reject("NTPC-H04", "登入交接資料格式不正確。");
    const key = hash(code),
      r = this.store.record("handoff", key);
    const checks = {
      recordFound: !!r,
      codeShape: /^[a-f0-9]{64}$/.test(code),
      ...(r ? { ownerSetup: r.ownerSetup === true,
        boardMatch: r.boardId === boardId,
        browserCookieMode: r.proofMethod === "browser-cookie-v1",
        proofMatch: (r.proofMethod || "legacy-verifier") === proofMethod && digest(verifier) === r.verifierHash } : {}),
    };
    if (!r)
      reject("NTPC-H01", "登入交接資料不存在、已使用或已過期。", checks);
    if (!checks.boardMatch)
      reject("NTPC-H02", "登入交接的課程與目前頁面不一致。", checks);
    if (proofMethod === "browser-cookie-v1" && !verifier)
      reject("NTPC-B01", "瀏覽器未保留本次登入 Cookie，請由桌面重新開始。", checks);
    if (!checks.proofMatch)
      reject("NTPC-H03", "登入交接的瀏覽器驗證資料不一致。", checks);
    this.store.remove("handoff", key);
    this.diagnostics.record("handoff-accepted", checks);
    // 舊身分轉移還需要管理端確認。這裡只建立短效票據，不能直接換掉既有課程的擁有者。
    if (r.kind === "migration") {
      this.migrations.validate(r.migration.sub, r.external);
      const ticket = randomId();
      this.store.put(
        "ntpc-migration-confirm",
        hash(ticket),
        { sub: r.migration.sub, external: r.external },
        600000,
      );
      return { migrationPending: true };
    }
    // 等待外部登入時原使用者可能已經登出。必須重查原 session 與 sub，再交給使用者確認。
    if (r.kind === "link") {
      const current = this.store.record("session", r.sessionHash);
      if (!current || current.identity.sub !== r.sub)
        fail("LOGIN_REQUIRED", "原登入已過期。");
      this.links.assertAvailable(
        r.external.provider,
        r.external.subject,
        current.identity,
      );
      const ticket = randomId();
      this.store.put("identity-confirm", hash(ticket), r, 300000);
      return {
        confirmLink: true,
        ticket,
        current: current.identity,
        provider: r.external.provider,
        profile: r.external.profile,
      };
    }
    if (r.kind !== "login") return { connected: true, kind: r.kind };
    if (r.ownerSetup) {
      if (this.store.setting("owner"))
        fail("OWNER_SETUP", "本機擁有者已設定，不能重複指定。");
      this.boards.initialize(r.identity);
      this.diagnostics.record("owner-created");
    }
    if (!this.store.setting("owner"))
      fail("OWNER_SETUP", "請先由老師完成本機設定。");
    this.store.profile(r.identity);
    const token = randomId();
    this.store.put(
      "session",
      hash(token),
      { identity: r.identity },
      12 * 60 * 60 * 1000,
    );
    this.diagnostics.record("session-created");
    // 登入完成後由服務端資格決定起始畫面；不從前端姓名或角色推定教師權限。
    // 只影響本次登入導向，既有 session 的課程瀏覽與重新整理仍保留原頁。
    return {
      token,
      identity: this.session(token).identity,
      landingView: this.boards.canCreate(r.identity) ? "board" : "home",
    };
  }
  logout(token) {
    this.session(token);
    this.store.remove("session", hash(token));
    return true;
  }
}
