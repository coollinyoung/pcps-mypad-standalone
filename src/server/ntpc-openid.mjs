/**
 * 新北市 OpenID 2.0 專用接收端。
 * 與 Google OIDC 分開處理；只信任官方 HTTPS 提供者，不接受使用者指定的伺服器。
 * node-openid 負責 discovery／簽章驗證；我們另外限制網路目的地、大小、時間、
 * 簽署欄位、一次性請求與資料庫 nonce，避免範例程式只檢查 result 是否存在。
 */
import { createRequire } from "node:module";
import { fail } from "../web/core.js";

export const NTPC_ORIGIN = "https://openid.ntpc.edu.tw";
export const NTPC_ENDPOINT = NTPC_ORIGIN + "/OpenId/Provider";
export const OPENID_NS = "http://specs.openid.net/auth/2.0";
const SREG_NS = "http://openid.net/extensions/sreg/1.1";

/** 只容許新北官方主機，連重新導向也重新檢查；不把登入回傳的 URL 當任意下載網址。 */
export function officialURL(value) {
  let url;
  try { url = new URL(value); } catch { fail("OPENID", "新北登入來源不正確。"); }
  if (url.origin !== NTPC_ORIGIN || url.username || url.password || value.length > 2048)
    fail("OPENID", "新北登入來源不正確。");
  return url;
}

export async function ntpcRequest(address, options = {}, fetcher = fetch) {
  let url = officialURL(address);
  const signal = AbortSignal.timeout(15000);
  for (let redirects = 0; redirects < 4; redirects++) {
    const response = await fetcher(url.href, { ...options, redirect: "manual", signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      // 簽章核對 POST 不跟隨重新導向，避免回傳內容被轉送到別的端點。
      if (options.method === "POST") throw Error("OpenID verification redirect rejected");
      url = officialURL(new URL(response.headers.get("location"), url).href);
      continue;
    }
    const reader = response.body?.getReader(), chunks = [];
    let size = 0;
    if (reader) {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 512 * 1024) throw Error("OpenID response too large");
          chunks.push(Buffer.from(value));
        }
      } catch (error) { await reader.cancel(); throw error; }
    }
    return { text: Buffer.concat(chunks).toString("utf8"), status: response.status,
      headers: Object.fromEntries(response.headers) };
  }
  throw Error("OpenID redirect limit");
}

// 此套件的預設 HTTP 層沒有 timeout。載入前接上只允許新北主機的有限制傳輸層；
// 不修改 node_modules，且本程式不把此 OpenID 2.0 套件用於其他登入提供者。
const require = createRequire(import.meta.url);
const transport = require("openid/http.js");
transport.get = (url, params, callback) => {
  ntpcRequest(url, { headers: { Accept: "application/xrds+xml,text/html" } })
    .then(r => callback(r.text, r.headers, r.status), () => callback(null, {}, 502));
};
transport.post = (url, data, callback) => {
  ntpcRequest(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(data).toString() })
    .then(r => callback(r.text, r.headers, r.status), () => callback(null, {}, 502));
};
const openid = require("openid");

/** 無 client secret；用已知官方端點提出 OpenID 2.0 的身分選擇要求。 */
export function ntpcLoginURL(returnTo, origin) {
  const url = new URL(NTPC_ENDPOINT);
  url.search = new URLSearchParams({
    "openid.ns": OPENID_NS, "openid.mode": "checkid_setup",
    "openid.claimed_id": OPENID_NS + "/identifier_select",
    "openid.identity": OPENID_NS + "/identifier_select",
    "openid.return_to": returnTo, "openid.realm": origin + "/",
    "openid.ns.sreg": SREG_NS,
    "openid.sreg.required": "fullname",
    "openid.sreg.optional": "email,nickname,country,language,timezone",
  }).toString();
  return url.href;
}

/** 所有權限資料必須在 signed 清單內；未簽名的附加欄位一律不使用。 */
export function inspectNtpcAssertion(params, returnTo, now = Date.now()) {
  // 這一步核對回傳資料與登入要求的關係。欄位格式正確仍須經提供者核實，不能直接採信顯示名稱。
  if (!params || Object.values(params).some(v => typeof v !== "string" || v.length > 16384))
    fail("OPENID", "新北登入回傳格式不正確。");
  if (params["openid.mode"] === "cancel") fail("OPENID_CANCEL", "已取消新北帳號登入。");
  const signed = new Set((params["openid.signed"] || "").split(","));
  const required = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"];
  if (params["openid.ns"] !== OPENID_NS || params["openid.mode"] !== "id_res" ||
      params["openid.op_endpoint"] !== NTPC_ENDPOINT || params["openid.return_to"] !== returnTo ||
      !params["openid.sig"] || required.some(k => !params["openid." + k] || !signed.has(k)))
    fail("OPENID", "新北登入驗證資料不完整或來源不符。");
  officialURL(params["openid.claimed_id"]);
  officialURL(params["openid.identity"]);
  const nonce = params["openid.response_nonce"], timestamp = nonce.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/);
  if (!timestamp || nonce.length > 256 || nonce.length <= timestamp[0].length ||
      !Number.isFinite(Date.parse(timestamp[0])) || Math.abs(now - Date.parse(timestamp[0])) > 300000)
    fail("OPENID", "新北登入回應已過期，請重新登入。");
  // alias 以提供者回傳的 namespace 為準；防止未簽署欄位冒充 email 或教師角色。
  const aliases = Object.keys(params).filter(k => k.startsWith("openid.ns.") &&
    [SREG_NS, "http://openid.net/sreg/1.0"].includes(params[k]));
  if (aliases.length > 1) fail("OPENID", "新北登入資料重複。");
  const alias = aliases[0]?.slice("openid.ns.".length) || "sreg";
  if ((aliases.length && !signed.has('ns.' + alias)) || (!aliases.length && params['openid.ns.sreg']))
    fail("OPENID", "新北登入欄位命名空間尚未簽署或不受支援。");
  const field = key => signed.has(alias + "." + key) ? (params["openid." + alias + "." + key] || "") : "";
  const name = (field("fullname") || field("nickname")).trim().slice(0, 100);
  if (!name) fail("OPENID", "尚未取得已驗證的姓名，請在新北登入頁同意基本資料授權。");
  const email = field("email").trim().toLowerCase();
  let affiliations = [];
  try {
    const data = JSON.parse(field("timezone") || "[]");
    if (Array.isArray(data)) affiliations = data.slice(0, 30).filter(x => x && typeof x === "object").map(x => ({
      id: String(x.id || "").slice(0, 80), name: String(x.name || "").slice(0, 100),
      role: String(x.role || "").slice(0, 30),
    }));
  } catch { /* 非必要的單位資料格式錯誤不影響一般登入，但不能據以認定教師。 */ }
  return { subject: params["openid.claimed_id"], nonce, profile: {
    name, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "",
    school: field("country").slice(0, 100), classSeat: field("language").slice(0, 30), affiliations,
  } };
}

/** 一律以官方端點直接確認簽章；claim discovery 仍由套件依規範驗證。 */
export function verifyNtpcAssertion(params, returnTo) {
  // 只有經確認的回覆才能交給身分連結層。改動回呼格式時也要驗證逾時、取消與重送情況。
  const rp = new openid.RelyingParty(returnTo, new URL(returnTo).origin + "/", true, true, []);
  const assertion = new URL(returnTo);
  for (const [k, v] of Object.entries(params)) if (k.startsWith("openid.")) assertion.searchParams.set(k, v);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("OpenID verification timeout")), 20000);
    rp.verifyAssertion(assertion.href, (error, result) => {
      clearTimeout(timer);
      if (error || result?.authenticated !== true || result.claimedIdentifier !== params["openid.claimed_id"])
        reject(Error("OpenID assertion rejected"));
      else resolve(true);
    });
  });
}
