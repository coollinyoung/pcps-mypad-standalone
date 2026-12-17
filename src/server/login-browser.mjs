/**
 * 新北登入的瀏覽器持有證明。256-bit 亂數只放在 HttpOnly Cookie，JS 不讀取或計算。
 * 名稱按連接埠隔離；開始登入後再用請求 ID 固定專用 Cookie，避免初開多分頁互相覆寫。
 * Cookie 最多保留 20 分鐘（請求與交接各最多 10 分鐘）；成功後清除專用 Cookie。
 * 這不是登入 session，單獨持有不能取得身分；仍需官方簽章及一次性交接碼。
 */
import { randomId } from "./database.mjs";
export function loginBrowserCookie(port, secure = false) {
  // 這份 Cookie 證明回呼回到發起登入的瀏覽器。它本身不能代替登入後才建立的課程工作階段。
  const name = "mypad_ntpc_browser_" + Number(port);
  const cookieName = (attempt) => attempt === undefined ? name : /^[a-f0-9]{64}$/.test(attempt || "") ? name + "_" + attempt : null;
  const read = (header = "", attempt) => {
    const key = cookieName(attempt);
    if (!key) return null;
    const values = String(header).split(";").map(x => x.trim())
      .filter(x => x.startsWith(key + "=")).map(x => x.slice(key.length + 1));
    return values.length === 1 && /^[a-f0-9]{64}$/.test(values[0]) ? values[0] : null;
  };
  const header = (value, attempt, clear = false) => {
    if (!/^[a-f0-9]{64}$/.test(value || "")) throw Error("Invalid browser proof");
    const key = cookieName(attempt);
    if (!key) throw Error("Invalid browser binding");
    return key + "=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + (clear ? "0" : "1200") + (secure ? "; Secure" : "");
  };
  return { read, header, prepare: (cookies) => read(cookies) || randomId() };
}
