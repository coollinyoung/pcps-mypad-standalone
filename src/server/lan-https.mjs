import { publishAddress } from "./address-update.mjs";
import acme from "acme-client";
import { X509Certificate, createPrivateKey } from "node:crypto";
import { lookup } from "node:dns/promises";
import { connect, createServer, rootCertificates } from "node:tls";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { isIPv4 } from "node:net";
const PORT = 43120;
export const privateIP = ip => typeof ip === "string" && isIPv4(ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);
// 公網必須是單播 IPv4。剔除共享、文件、測試、保留和多播位址。
export function classroomPublic(ip) {
  if (!isIPv4(ip) || privateIP(ip)) return false;
  const [a,b,c] = ip.split(".").map(Number);
  return a > 0 && a < 224 && a !== 127 &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) &&
    !(a === 192 && ((b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}
export const trialName = name => typeof name === "string" && /^mp-[a-f0-9]{24}\.mypad\.dns\.army$/.test(name);

const isrgRoots = rootCertificates.filter(pem => {
  const { subject } = new X509Certificate(pem);
  return /^C=US\nO=Internet Security Research Group\nCN=ISRG Root X[12]$/.test(subject)
    || /^C=US\nO=ISRG\nCN=Root Y[ER]$/.test(subject);
});

export function publicRoots(leaf) {
  if (!isrgRoots.length || !leaf.issuer.split("\n").includes("O=Let's Encrypt"))
    throw Error("需要有效的 Let’s Encrypt 公開憑證。");
  return [...isrgRoots];
}

const day = 86400000;
const dnsBudget = 75000;
const message = {
  adapter: "網卡已變動，請重新偵測。",
  address: "尚未確認專屬網址更新成功。請查看啟動診斷，原教室及資料已保留。",
  waiting: "網址已送出更新，但 Windows 尚未確認 DNS 指向所選網卡。請查看啟動診斷，若持續失敗請資訊組核對校園 DNS。",
  publicUpdate: "尚未確認專屬網址更新成功。請先核對公網 IP 的對外連線來源，再查看啟動診斷。",
  publicDNS: "無法核對公網 IP 或 DNS。請確認所選實體網卡能以該 IP 直連網際網路，或改選可達的私有 IP。",
  plan: "暫時無法取得專屬網址，可能是連線異常或新網址配額已滿。請檢查網路後再試。",
  dns: "校內網址尚未指向所選網卡。請稍候再試，並確認校園 DNS 允許解析至內網。",
  issue:
    "無法完成網域驗證或簽發憑證。請確認網路與系統時間，稍後再試。請勿略過 Safari 安全警告。",
  cleanup: "驗證紀錄尚未清除。請重新連線後再啟動，系統會重試。",
};
// getaddrinfo 可能比系統 DNS 的正常快取時間更慢。只接受本次查詢的結果，
// 遲到的回應不能啟動教室，也不能阻止教師取消。不要清除整台電腦的 DNS 快取。
export async function addressMatches(...args) {
  return await addressResult(...args) === "match";
}

async function addressResult(name, ip, resolve = lookup, timeout = 2500, signal) {
  signal?.throwIfAborted();
  let timer, cancel;
  try {
    const answers = await Promise.race([
      resolve(name, { all: true }),
      new Promise(done => {
        cancel = () => done(null);
        timer = setTimeout(cancel, timeout);
        signal?.addEventListener("abort", cancel, {once:true});
      }),
    ]);
    if (answers === null) return "dnsSlow";
    if (!answers.length) return "dnsEmpty";
    if (answers.every(row => row.address === ip)) return "match";
    return new Set(answers.map(row => row.address)).size > 1 ? "dnsMixed" : "dnsDifferent";
  } catch (error) {
    if (error?.code === "ENOTFOUND" || error?.code === "ENODATA") return "dnsEmpty";
    if (error?.code === "ETIMEOUT" || error?.code === "ETIMEDOUT") return "dnsSlow";
    return "waiting";
  } finally {
    clearTimeout(timer);
    if (cancel) signal?.removeEventListener("abort", cancel);
    signal?.throwIfAborted();
  }
}

// 換卡先更新 A 紀錄，避免剛好在換卡前再將舊 IP 放進 Windows DNS 快取。
// 同卡私有位址且解析一致時直接通過。公網仍須每次核對來源。
export async function syncAddress({name, ip, previousIP, switched = false, fresh = false, update, resolve, pause = wait,
  progress = () => {}, signal, sameAdapter, retry, clock = Date.now}) {
  const changed = previousIP && previousIP !== ip;
  if (!fresh && !classroomPublic(ip) && !changed && await addressMatches(name, ip, resolve, 2500, signal)) return;
  const resume = !!retry?.resume && retry.resume === name && privateIP(ip) && !!sameAdapter;
  if (sameAdapter && !await sameAdapter()) {
    progress("adapter");
    throw Error(message.adapter);
  }
  if (!resume) await publishAddress({ip, update, progress, signal, pause, sameAdapter, switched:switched || !!changed});
  const started = clock();
  let slept = 0, reason = "waiting", budget = dnsBudget;
  const left = () => budget - Math.max(clock() - started, slept);
  for (let attempt = 0; ; attempt++) {
    const remaining = left();
    if (remaining <= 0) {
      // 只有已完成更新的換卡流程遇到舊值或混合結果才續查，絕不補寫 A 紀錄。
      if (budget !== dnsBudget || !changed || !sameAdapter ||
          !["dnsDifferent", "dnsMixed"].includes(reason)) break;
      signal?.throwIfAborted();
      if (!await sameAdapter()) {
        progress("adapter");
        throw Error(message.adapter);
      }
      signal?.throwIfAborted();
      budget += 45000;
      continue;
    }
    progress("waiting", Math.ceil(remaining / 1000));
    // 少數校園解析器回覆較慢。保留原本的總上限，最後一次短查詢不覆蓋已取得的有效診斷。
    const limit = reason === "dnsSlow" ? 6500 : 2500;
    const result = await addressResult(name, ip, resolve, Math.min(limit, remaining), signal);
    signal?.throwIfAborted();
    if (result === "match" && left() > 0) {
      if (changed && sameAdapter && !await sameAdapter()) {
        progress("adapter");
        throw Error(message.adapter);
      }
      signal?.throwIfAborted();
      if (left() > 0) return;
    }
    if (result !== "match" && (result !== "dnsSlow" || remaining >= limit)) reason = result;
    const delay = Math.min(250 * 2 ** attempt, 3000, left());
    if (delay <= 0) continue;
    await pause(delay, undefined, {signal});
    slept += delay;
  }
  signal?.throwIfAborted();
  if (!resume && privateIP(ip) && retry && await sameAdapter?.() && !signal?.aborted) retry.remember(name);
  if (reason !== "waiting") progress(reason);
  throw Error(message.waiting);
}
const production = (accountKey, accountUrl) => {
  acme.axios.defaults.timeout = 15000;
  return new acme.Client({
    directoryUrl: acme.directory.letsencrypt.production,
    accountKey,
    accountUrl,
    backoffAttempts: 8,
    backoffMin: 2000,
    backoffMax: 12000,
  });
};

// 先在回環介面用正常 TLS 驗證整條鏈，避免用一張不能信任的憑證取代現有憑證。
export async function verifyMaterial(name, material, ca) {
  const leaf = new X509Certificate(material.cert);
  if (
    !trialName(name) ||
    leaf.ca ||
    leaf.subjectAltName !== "DNS:" + name ||
    !leaf.checkPrivateKey(createPrivateKey(material.key)) ||
    Date.parse(leaf.validTo) <= Date.now() + 600000
  )
    throw Error(message.issue);
  const roots = ca ?? publicRoots(leaf);
  const server = createServer({key:material.key,cert:material.cert}, (s) => s.end());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const socket = connect({
      host: "127.0.0.1",
      port: server.address().port,
      servername: name,
      ca: roots,
      rejectUnauthorized: true,
    });
    socket.setTimeout(5000, () => socket.destroy(Error(message.issue)));
    try {
      await once(socket, "secureConnect");
    } finally {
      socket.destroy();
    }
  } finally {
    server.close();
  }
  return {
    name,
    origin: "https://" + name + ":" + PORT,
    publicTLS: true,
    expiry: Date.parse(leaf.validTo),
    renewAt:
      Date.parse(leaf.validTo) -
      Math.min(
        30 * day,
        (Date.parse(leaf.validTo) - Date.parse(leaf.validFrom)) / 3,
      ),
    fingerprint: leaf.fingerprint256,
  };
}

// 只公開本機 IP 與一次性的 DNS 驗證值。帳戶金鑰、葉憑證私鑰都留在 Windows 加密儲存區。
export function prepareLan(options) {
  return provision(options, false);
}

// 維護端可只驗證網域控制權。這條路徑不產生連線網址或 QR，桌面啟動仍須驗證實體網卡和線上服務。
export async function prepareCertificate(options) {
  const { info, warning } = await provision(options, true);
  return {
    name: info.name,
    expiry: info.expiry,
    fingerprint: info.fingerprint,
    warning,
  };
}

async function provision(
  {
    broker,
    ip,
    secret,
    resolve = lookup,
    client = production,
    ca,
    pause = wait,
    now = Date.now,
    previousIP,
    switched: reconnecting = false,
    sameAdapter,
    retry: addressRetry,
    expectedName,
    progress = () => {},
    signal,
  },
  onlyCertificate,
) {
  let phase = "plan", lastAddressAttempt;
  try {
    if (onlyCertificate ? ip !== undefined : !(privateIP(ip) || classroomPublic(ip))) throw Error();
    signal?.throwIfAborted();
    progress("plan");
    const { name } = await broker.lan("plan");
    signal?.throwIfAborted();
    // 換卡只更新位址。若回傳了不同教室，須在寫入 DNS 或申請憑證之前停止。
    if (!trialName(name) || (expectedName && name !== expectedName)) throw Error();
    const file = "lan-" + name + ".bin",
      pending = "txt-" + name + ".bin";
    const update = (action, value) => action === "address" && signal
      ? broker.lan(action, name, value, signal) : broker.lan(action, name, value);
    async function cleanup() {
      const previous = secret.read(pending);
      if (!previous) return;
      if (phase === "cleanup") progress("cleanup");
      await update("cleanup", previous.value);
      secret.write(pending, null);
    }
    phase = "cleanup";
    await cleanup();
    signal?.throwIfAborted();
    phase = "issue";
    const old = secret.read(file);
    if (!onlyCertificate) {
      phase = classroomPublic(ip) ? "publicDNS" : "dns";
      progress("dns");
      // 在 A 紀錄送出後按取消，Windows 仍可能快取上一次成功的 IP。
      // 下次選回舊網卡時也要先核對伺服器端指向，不能只相信本機快取。
      const switched = reconnecting || (previousIP && previousIP !== ip);
      const pendingSwitch = previousIP && secret.read("lan-switch.bin")?.pending;
      if (switched && !pendingSwitch) secret.write("lan-switch.bin", {pending:true});
      await syncAddress({name, ip, previousIP, sameAdapter, retry:addressRetry,
        switched:!!(switched || pendingSwitch), fresh:pendingSwitch || (!old && !previousIP), update, resolve, pause, signal,
        progress(stage, seconds, addressAttempt) {
          if (stage === "address" && addressAttempt) lastAddressAttempt = addressAttempt;
          if (stage.startsWith("address")) phase = classroomPublic(ip) ? "publicUpdate" : "address";
          if (stage === "waiting" || stage === "adapter") phase = stage;
          progress(stage, seconds, addressAttempt);
        },
      });
      signal?.throwIfAborted();
    }

    phase = "issue";
    progress("certificate");
    let current;
    if (old) {
      try {
        current = await verifyMaterial(name, old, ca);
      } catch {}
      if (current && now() < current.renewAt)
        return { info: current, material: old };
    }
    progress("issue");
    let account = secret.read("lan-account.bin");
    if (!account) {
      account = { key: (await acme.crypto.createPrivateKey()).toString() };
      secret.write("lan-account.bin", account);
    }
    // 重新啟動也保留退避時間，避免反覆點擊耗盡簽發額度。
    const retry = "retry-" + name + ".bin";
    if (now() < (secret.read(retry)?.after || 0)) {
      if (current)
        return { info: current, material: old, warning: message.issue };
      throw Error();
    }
    secret.write(retry, { after: now() + 300000 });
    try {
      const [key, csr] = await acme.crypto.createCsr({
        commonName: name,
        altNames: [name],
      });
      const agent = client(account.key, account.url);
      // 首次註冊即保存 ACME 帳戶網址，續期直接使用，避免再送空白的帳戶更新。
      if (!account.url) {
        await agent.createAccount({ termsOfServiceAgreed: true });
        account.url = agent.getAccountUrl();
        secret.write("lan-account.bin", account);
      }
      let issued,
        cleanupFailed = false;
      try {
        issued = await agent.auto({
          csr,
          termsOfServiceAgreed: true,
          challengePriority: ["dns-01"],
          challengeCreateFn: async (auth, c, value) => {
            if (
              auth.identifier.type !== "dns" ||
              auth.identifier.value !== name ||
              c.type !== "dns-01" ||
              !/^[\w-]{43}$/.test(value)
            )
              throw Error();
            secret.write(pending, { value });
            await update("present", value);
          },
          challengeRemoveFn: async () => {
            try {
              await cleanup();
            } catch {
              cleanupFailed = true;
            }
          },
        });
      } finally {
        if (cleanupFailed || secret.read(pending)) {
          phase = "cleanup";
          await cleanup();
          phase = "issue";
        }
      }
      const material = { key: key.toString(), cert: issued.toString() };
      const info = await verifyMaterial(name, material, ca);
      secret.write(file, material);
      secret.write(retry, null);
      return { info, material };
    } catch (error) {
      if (current)
        return { info: current, material: old, warning: message[phase] };
      throw error;
    }
  } catch {
    if (signal?.aborted) throw Error("已取消等待。請重新核對網卡後啟用，資料仍保留。");
    if ((phase === "address" || phase === "publicUpdate") && lastAddressAttempt === 3) throw Error(message[phase] + "換網卡連線已嘗試 3 次。");
    throw Error(message[phase]);
  }
}
