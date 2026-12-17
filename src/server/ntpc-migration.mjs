/**
 * 本機管理員確認的舊帳號轉換。這不是 Google 與新北的雙重登入綁定。
 * 操作權來自教師電腦的原生管理程式；官方新北驗證完成後仍需原生視窗核對。
 * 只增加身分對應，絕不改寫原課程、貼文、附件或權限的主體識別碼。
 */
import { randomId, hash } from "./database.mjs";
import { fail } from "../web/core.js";
export class NativeIdentityMigration {
  constructor(store, links) {
    this.store = store;
    this.links = links;
  }
  candidates() {
    // 這份清單用於人工辨認舊帳號。資料相似並不代表已通過外部驗證或同意轉移。
    const map = new Map(),
      owner = this.store.setting("owner");
    const add = (value) => {
      if (value?.sub && typeof value.sub === "string" && !map.has(value.sub))
        map.set(value.sub, {
          sub: value.sub,
          name: value.name || "舊帳號",
          email: value.email || "",
          owner: value.sub === owner?.sub,
        });
    };
    add(owner);
    for (const row of this.store.boards())
      for (const member of row.data.members || []) add(member);
    // 已綁定者直接登入，不提供換綁入口。
    return [...map.values()].filter(
      (x) => !this.links.providers(x).includes("ntpc"),
    );
  }
  validate(sub, external) {
    const target = this.candidates().find((x) => x.sub === sub);
    if (!target) fail("IDENTITY_IN_USE", "舊帳號已轉換或不存在，請重新載入。");
    if (external?.provider !== "ntpc") fail("OPENID", "只接受新北市教育帳號。");
    if (
      target.owner &&
      !external.profile.affiliations?.some((x) => x.role === "教師")
    )
      fail("OWNER_SETUP", "原授課教師必須轉換為經新北驗證的教師帳號。");
    this.links.assertAvailable("ntpc", external.subject, target);
    return target;
  }
  prepare(sub, origin) {
    if (!this.candidates().some((x) => x.sub === sub))
      fail("IDENTITY_IN_USE", "請選擇尚未轉換的舊帳號。");
    const capability = randomId();
    this.store.put("ntpc-migration", hash(capability), { sub, origin }, 600000);
    const url = new URL("/?view=home", origin);
    url.hash = new URLSearchParams({ ntpcSetup: capability }).toString();
    return url.href;
  }
  pending() {
    return this.store.db
      .prepare(
        "SELECT id,value FROM records WHERE kind='ntpc-migration-confirm' AND expires>?",
      )
      .all(Date.now())
      .map((row) => {
        const r = JSON.parse(row.value);
        return {
          id: row.id,
          previous: this.candidates().find((x) => x.sub === r.sub),
          verified: r.external.profile,
        };
      });
  }
  confirm(id) {
    // 確認時再次比較身分及目前的連結狀態。不可直接以先前清單中的名稱替換擁有者。
    return this.store.transaction(() => {
      const pending = this.store.record("ntpc-migration-confirm", id);
      if (!pending) fail("OPENID", "轉換確認已過期，請重新驗證。");
      const target = this.validate(pending.sub, pending.external);
      const { subject, profile } = pending.external;
      this.links.bind("ntpc", subject, profile, target);
      this.store.setSetting("ntpcVerified:" + hash(target.sub), {
        ...profile,
        sub: target.sub,
      });
      // 取消此舊身分尚未完成的所有轉換請求，並使其舊登入失效。
      for (const row of this.store.db
        .prepare("SELECT kind,id,value FROM records")
        .all()) {
        if (
          !["session", "ntpc-migration", "ntpc-migration-confirm"].includes(
            row.kind,
          )
        )
          continue;
        const r = JSON.parse(row.value);
        if (r.sub === target.sub || r.identity?.sub === target.sub)
          this.store.remove(row.kind, row.id);
      }
      return { name: target.name, converted: true };
    });
  }
  cancel(id) {
    this.store.remove("ntpc-migration-confirm", id);
  }
}
