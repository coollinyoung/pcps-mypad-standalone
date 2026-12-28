import { setTimeout as wait } from "node:timers/promises";

// 兩階段都立即試第一次。只重查 DNS 和 HTTPS，不重進位址更新或憑證申請流程。
const delays = [0, 300, 900, 1800, 3000, 5000, 7000, 8000, 8000, 8000, 8000, 8000];
const reconnectDelays = [0, 10000, 10000];
const budget = 65000;
const transient = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ABORT_ERR", "EHOSTUNREACH", "ENETUNREACH"]);

export async function verifyConnection(info, ip, {
  matches, probe, pause = wait, progress = () => {}, onRetry = () => {},
  switched = false, valid = () => true, signal, clock = () => performance.now(),
}) {
  const deadline = clock() + budget;
  const limit = AbortSignal.timeout(budget);
  const stop = signal ? AbortSignal.any([signal, limit]) : limit;
  function check() {
    if (signal?.aborted) throw Error("已取消等待，原教室及資料已保留。");
    if (!valid()) {
      progress("adapter");
      throw Error("網卡已變動，請重新偵測。");
    }
    if (!Number.isFinite(info.expiry) || Date.now() >= info.expiry) {
      progress("certificate");
      throw Error("公開憑證已過期，請重新啟動看板。");
    }
    if (limit.aborted || clock() >= deadline) {
      progress("timeout");
      throw Error("專屬網址連線檢查逾時，請確認網路後重試。");
    }
  }
  async function sleep(ms) {
    try { await pause(ms, undefined, {signal: stop}); }
    catch (error) { check(); throw error; }
    check();
  }
  const schedule = switched ? reconnectDelays : delays;
  let failure;
  for (const [index, delay] of schedule.entries()) {
    check();
    if (switched || delay) onRetry(index + 1, schedule.length, false);
    check();
    if (delay) await sleep(delay);
    // 換卡每次連線都需要兩次一致的安全核對。確認失敗也要等滿 10 秒再試。
    for (let pass = 0; pass < (switched ? 2 : 1); pass++) {
      if (pass) await sleep(1000);
      progress("verifyDNS");
      const timeout = index >= 2 && failure === "dns" ? 6500 : 2500;
      let matched;
      try { matched = await matches(info.name, ip, undefined, timeout, stop); }
      catch (error) { check(); throw error; }
      check();
      if (!matched) {
        failure = "dns";
        break;
      }
      progress("https");
      let result;
      try { result = await probe(stop); }
      catch (error) {
        check();
        if (!transient.has(error.code))
          throw Error("專屬網址或看板安全核對失敗。請確認憑證與系統時間，請勿略過安全警告。");
        failure = error.code;
        break;
      }
      check();
      if (!switched || pass === 1) return result;
    }
  }
  if (failure === "dns") {
    throw Error("專屬網址尚未穩定指向這張網卡，請稍後重試並確認校園 DNS。");
  }
  if (failure === "ECONNREFUSED") progress("refused");
  if (failure === "ETIMEDOUT" || failure === "ABORT_ERR") progress("timeout");
  throw Error("看板服務暫時無法連線。請確認網卡仍連線，再重試開啟看板。");
}

// 主機探測與瀏覽器可能使用不同的 DNS 快取。僅在教師本機的入口頁註冊，
// 不儲存頁面、邀請或帳號。HTTP 回覆（包括 403）直接交還，不重試 POST。
const scope = "/?view=home";
const script = "/teacher-entry-retry.js";
export const registerEntryRetry = `try { if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("${script}", {scope:"${scope}", updateViaCache:"none"}).catch(() => {}); } catch {}`;

const worker = `
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/" || !/^\\?view=home(?:&vault=(?:load|save))?$/.test(url.search)) return;
  event.respondWith(loadEntry(request));
});

async function loadEntry(request) {
  const until = performance.now() + ${budget};
  for (const delay of ${JSON.stringify(reconnectDelays)}) {
    if (request.signal.aborted || performance.now() + delay >= until) break;
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (request.signal.aborted || performance.now() >= until) break;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    request.signal.addEventListener("abort", cancel, {once:true});
    const timer = setTimeout(cancel, Math.min(6500, until - performance.now()));
    try {
      return await fetch(request, {signal:controller.signal});
    } catch (error) {
      if (request.signal.aborted || (error.name !== "TypeError" && !controller.signal.aborted)) throw error;
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", cancel);
    }
  }
  return Response.error();
}`;

export function serveEntryRetry(req, res) {
  if (req.method !== "GET" || req.originalUrl !== script) return false;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Service-Worker-Allowed", scope);
  res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  res.end(worker);
  return true;
}
