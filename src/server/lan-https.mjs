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
const message = {
  publicDNS: "無法核對公網 IP 或 DNS。請確認所選實體網卡能以該 IP 直連網際網路，或改選可達的私有 IP。",
  plan: "暫時無法取得專屬網址，可能是連線異常或新網址配額已滿。請檢查網路後再試。",
  dns: "校內網址尚未指向所選網卡。請稍候再試，並確認校園 DNS 允許解析至內網。",
  issue:
    "無法完成網域驗證或簽發憑證。請確認網路與系統時間，稍後再試。請勿略過 Safari 安全警告。",
  cleanup: "驗證紀錄尚未清除。請重新連線後再啟動，系統會重試。",
};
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
  },
  onlyCertificate,
) {
  let phase = "plan";
  try {
    if (onlyCertificate ? ip !== undefined : !(privateIP(ip) || classroomPublic(ip))) throw Error();
    const { name } = await broker.lan("plan");
    if (!trialName(name)) throw Error();
    const file = "lan-" + name + ".bin",
      pending = "txt-" + name + ".bin";
    const update = (action, value) => broker.lan(action, name, value);
    async function cleanup() {
      const previous = secret.read(pending);
      if (!previous) return;
      await update("cleanup", previous.value);
      secret.write(pending, null);
    }
    phase = "cleanup";
    await cleanup();
    if (!onlyCertificate) {
      phase = classroomPublic(ip) ? "publicDNS" : "dns";
      // 已經完全吻合時不重寫 DNS。換網路仍須等所有解析結果一致才可繼續。
      const matches = async () => {
        const answers = await resolve(name, { all: true }).catch(() => []);
        return answers.length > 0 && answers.every(row => row.address === ip);
      };
      if (classroomPublic(ip) || !await matches()) {
        await update("address", ip);
        for (let i = 0; !await matches(); i++) {
          if (i >= 9) throw Error();
          await pause(3000);
        }
      }
    }

    phase = "issue";
    const old = secret.read(file);
    let current;
    if (old) {
      try {
        current = await verifyMaterial(name, old, ca);
      } catch {}
      if (current && now() < current.renewAt)
        return { info: current, material: old };
    }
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
    throw Error(message[phase]);
  }
}
