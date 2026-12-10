/* 公開中繼頁不保存資料或使用分析服務。只允許 IPv4／localhost 的固定 callback。
 * 校園可能配發公有 IPv4，此時僅接受 MyPad 固定埠 43120；伺服器另核對 state、PKCE 與實際網卡。 */
try {
  const query = new URLSearchParams(location.search),
    state = query.get("state");
  if (!state || state.length > 4096)
    throw Error("登入請求不完整，請回到老師提供的看板重新登入。");
  const decoded = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(state.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
        c.charCodeAt(0),
      ),
    ),
  );
  const url = new URL(decoded.returnTo),
    ip = url.hostname.split(".").map(Number);
  const privateHost =
    url.hostname === "localhost" ||
    (ip.length === 4 &&
      ip.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
      (ip[0] === 10 ||
        ip[0] === 127 ||
        (ip[0] === 192 && ip[1] === 168) ||
        (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31)));
  const campusHost =
    ip.length === 4 &&
    ip.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
    ip[0] > 0 &&
    ip[0] < 224 &&
    !(ip[0] === 169 && ip[1] === 254) &&
    url.port === "43120";
  if (
    decoded.v !== 1 ||
    !(privateHost || campusHost) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.pathname !== "/auth/callback" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("回跳網址不符合校園網路 MyPad 格式。");
  for (const key of ["code", "state", "error"]) {
    const value = query.get(key);
    if (value) url.searchParams.set(key, value);
  }
  history.replaceState(null, "", location.pathname);
  const link = document.getElementById("return");
  link.href = url.href;
  link.hidden = false;
  location.replace(url.href);
} catch (error) {
  document.getElementById("status").textContent = error.message;
}
