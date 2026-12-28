import { request as httpsRequest } from "node:https";
import { privateIP } from "./lan-https.mjs";

// 僅將固定分類交給啟動器。不要傳遞網址、請求內容、服務訊息或例外原文。
export class AddressError extends Error {
  constructor(stage = "address") {
    super("專屬網址更新尚未確認。");
    this.stage = stage;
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
        default: return new AddressError("addressProvider");
      }
    }
  }
  return new AddressError(status >= 500 ? "addressService" : "address");
}

// 只在連線還沒建立時重連。已收到回應、讀取逾時或連線中斷都不能推定寫入失敗。
export function connectionFailure(error) {
  const code = error?.cause?.code;
  if (code === "EAI_AGAIN" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ECONNREFUSED")
    return new AddressError("addressConnect");
  return new AddressError();
}

export async function publishAddress({ip, update, progress, signal, pause, sameAdapter}) {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    progress("address");
    try {
      await update("address", ip);
      return;
    } catch (error) {
      const stage = error instanceof AddressError ? error.stage : "address";
      if (stage !== "addressConnect" || attempt > 0 || !privateIP(ip) || !sameAdapter) {
        progress(stage);
        throw error;
      }
      progress("addressReconnect");
      await pause(800, undefined, {signal});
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
    // 僅確定在建立連線前失敗才允許一次重連。讀取、寫入、TLS 與中途斷線不重送。
    req.on("error", error => reject(connectionFailure({cause:error})));
    req.end(options.body.toString());
  });
}
