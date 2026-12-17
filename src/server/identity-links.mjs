/**
 * 登入提供者與 MyPad 作品作者分開：原 Google sub 保持不變，新北帳號另有 namespace。
 * 綁定只建立對應，不修改貼文／留言／投票的作者欄位；完整 ZIP 會攜帶這些對應。
 * 對應存於 settings（非 records），所以備份會清除 session 而保留帳號關係。
 */
import { hash } from "./database.mjs";
import { fail } from "../web/core.js";

export const identitySubject = (provider, subject) => provider === "google" ? subject : "ntpc:" + hash(subject);
const key = (provider, subject) => hash(provider + ":" + subject);
export class IdentityLinks {
  constructor(store) { this.store = store; }
  links() { return this.store.setting("identityLinks", {}); }
  resolve(provider, subject, profile) {
    // 供應者與 subject 一起決定外部帳號。電子郵件與姓名可以變更，不可用作跨帳號自動合併的依據。
    const sub = this.links()[key(provider, subject)]?.sub || identitySubject(provider, subject);
    const saved = this.store.setting("identityProfile:" + hash(sub));
    return { ...(saved || { ...profile, sub, emailVerified: provider === "google" }), authProvider: provider };
  }
  providers(identity) {
    const result = new Set([identity.sub.startsWith("ntpc:") ? "ntpc" : "google"]);
    for (const link of Object.values(this.links())) if (link.sub === identity.sub) result.add(link.provider);
    return [...result];
  }
  /** 原帳號已參與課程時不偷偷合併；請從有課程的原帳號綁定尚未使用的另一種登入。 */
  assertAvailable(provider, subject, target) {
    const base = identitySubject(provider, subject), old = this.links()[key(provider, subject)];
    if (old && old.sub !== target.sub) fail("IDENTITY_IN_USE", "這個帳號已綁定另一個 MyPad 身分。");
    const occupied = Object.values(this.links()).some(link => link.sub === target.sub && link.provider === provider && link.subject !== subject);
    if (occupied || (provider === 'google' && !target.sub.startsWith('ntpc:') && base !== target.sub) ||
        (provider === 'ntpc' && target.sub.startsWith('ntpc:') && base !== target.sub))
      fail("IDENTITY_IN_USE", "每種登入方式只能綁定一個帳號；此身分已連結該登入方式。");
    if (base === target.sub || old?.sub === target.sub) return;
    const reference = JSON.stringify(base);
    if (this.store.setting("owner")?.sub === base ||
        this.store.boards().some(row => JSON.stringify(row).includes(reference)))
      fail("IDENTITY_IN_USE", "這個帳號已有課程或作品，不能直接合併。請先登入原有課程的帳號，再綁定尚未加入課程的帳號。");
  }
  bind(provider, subject, profile, target) {
    // 連結前再次檢查此外部身分是否已被使用，避免兩個確認畫面相繼送出而改寫歸屬。
    this.assertAvailable(provider, subject, target);
    const links = this.links();
    links[key(provider, subject)] = { provider, subject, sub: target.sub };
    this.store.setSetting("identityLinks", links);
    // Google 已驗證 Email 可授權協同教師；新北顯示用 Email 不自動取得既有 Google 權限。
    const identity = { ...target, ...(provider === "google" ? { email: profile.email, emailVerified: true } : {}) };
    delete identity.authProvider;
    this.store.setSetting("identityProfile:" + hash(target.sub), identity);
    this.store.profile(identity);
    return { ...identity, authProvider: target.authProvider || "google" };
  }
}
