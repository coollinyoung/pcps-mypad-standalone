import { request as httpsRequest } from "node:https";
import { privateIP } from "./lan-https.mjs";

// 僅將固定分類交給啟動器。不要傳遞網址、請求內容、服務訊息或例外原文。
export class AddressError extends Error {
  constructor(stage = "address", transient = false) {
    super("專屬網址更新尚未確認。");
    this.stage = stage;
    this.transient = transient;
  }
}

export async function addressRejection(response, ip) {
  const {status} = response;
  if (status === 429) return new AddressError("addressLimit");
  if (status === 403)
    return new AddressError(privateIP(ip) ? "addressDenied" : "addressPublic");
  if (status === 503) {
    const reply = await response.json().catch(() => null);
    if (reply?.error === "dns_unavailable") {
      switch (reply.stage) {
        case "DNS":
        case "DNS_429": return new AddressError("addressLimit");
        case "Conflict":
        case "Zone":
        case "DNS_401":
        case "DNS_403": return new AddressError("addressConfig");
        default: return new AddressError("addressProvider",
          reply.stage === "network" || (typeof reply.stage === "string" && /^DNS_(408|5\d\d)$/.test(reply.stage)));
      }
    }
  }
  return new AddressError(status >= 500 ? "addressService" : "address");
}

// 只在連線還沒建立時重連。已收到回應、讀取逾時或連線中斷都不能推定寫入失敗。
export function connectionFailure(error) {
  const code = error?.cause?.code ?? error?.code;
  if (code === "EAI_AGAIN" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ECONNREFUSED")
    return new AddressError("addressConnect");
  return new AddressError();
}

// 一次可取消的等待。倒數只更新畫面，不依賴視窗計時器來發起下一次請求。
async function waitForRetry(attempt, pause, signal, progress) {
  const deadline = performance.now() + 10000;
  progress("addressReconnect", 10, attempt);
  const timer = setInterval(() => {
    const seconds = Math.ceil((deadline - performance.now()) / 1000);
    if (seconds > 0 && !signal?.aborted) progress("addressReconnect", seconds, attempt);
  }, 1000);
  try {
    await pause(10000, undefined, {signal});
  } finally {
    clearInterval(timer);
  }
}

export async function publishAddress({ip, update, progress, signal, pause, sameAdapter, switched}) {
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    progress("address", undefined, switched ? attempt : undefined);
    signal?.throwIfAborted();
    try {
      await update("address", ip);
      signal?.throwIfAborted();
      return;
    } catch (error) {
      signal?.throwIfAborted();
      const stage = error instanceof AddressError ? error.stage : "address";
      // 僅向原登入站重新核對同一目標。登入站先查唯一 A 紀錄，符合就不再寫入。
      // 讀取逾時或回覆不明、拒絕、限流及設定錯誤皆不重送。
      const canRetry = switched
        ? attempt < 3 && (stage === "addressConnect" || (stage === "addressProvider" && error.transient))
        : attempt === 1 && privateIP(ip) && stage === "addressConnect";
      if (!canRetry || !sameAdapter) {
        progress(stage);
        throw error;
      }
      if (switched) {
        await waitForRetry(attempt + 1, pause, signal, progress);
      } else {
        progress("addressReconnect");
        await pause(800, undefined, {signal});
      }
      signal?.throwIfAborted();
      if (!await sameAdapter()) {
        progress("adapter");
        throw new Error("網卡已變動，請重新偵測。");
      }
    }
  }
}

// 不沿用上張網卡的連線池。私有位址仍由系統選擇對外路由，僅允許原登入服務。
export function freshAddressRequest(url, options, send = httpsRequest) {
  if (url !== "https://mypad-login-lab.pages.dev/v2/lan" ||
      options.body.get("action") !== "address" || !privateIP(options.body.get("value")))
    throw new AddressError();
  return new Promise((resolve, reject) => {
    const req = send(url, {
      method:"POST", agent:false, signal:options.signal,
      headers:{...options.headers, "Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"}
    }, res => {
      let data = "";
      res.setEncoding("utf8");
      res.on("error", () => reject(new AddressError()));
      res.on("data", chunk => {
        data += chunk;
        if (data.length > 4096) res.destroy(new AddressError());
      });
      res.on("end", () => resolve({ok:res.statusCode === 200, status:res.statusCode,
        json:async()=>JSON.parse(data)}));
    });
    // 僅確定在建立連線前失敗才允許重連。讀取、寫入、TLS 與中途斷線不重送。
    req.on("error", error => reject(connectionFailure({cause:error})));
    req.end(options.body.toString());
  });
}
