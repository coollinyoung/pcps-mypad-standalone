/** 每台電腦獨立的 HTTPS 身分。CA 與網站私鑰均經 Windows safeStorage 加密，
 * 只匯出公開根憑證；課程 ZIP 不包含本目錄，換電腦還原不會複製私鑰。 */
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const forge = require('node-forge');
const DAY = 86400000;
const ROOT_PREFIX = 'MyPad Local HTTPS ';

function atomicJson(file, value) {
  const temp = file + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(temp, file);
}
function keys(bits) {
  const pair = crypto.generateKeyPairSync('rsa', { modulusLength: bits,
    publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  return { ...pair, public: forge.pki.publicKeyFromPem(pair.publicKey), private: forge.pki.privateKeyFromPem(pair.privateKey) };
}
function makeCertificate(pair, name, days, now) {
  const cert = forge.pki.createCertificate();
  cert.publicKey = pair.public;
  cert.serialNumber = '01' + crypto.randomBytes(15).toString('hex');
  cert.validity.notBefore = new Date(now - 5 * 60000);
  cert.validity.notAfter = new Date(now + days * DAY);
  cert.setSubject([{ name: 'commonName', value: name }]);
  return cert;
}
function rootInfo(pem) {
  const cert = new crypto.X509Certificate(pem);
  if (!cert.ca || !cert.subject.startsWith('CN=' + ROOT_PREFIX) || cert.issuer !== cert.subject || !cert.verify(cert.publicKey))
    throw Error('MyPad HTTPS 根憑證格式不正確，已停止操作。');
  return cert;
}
function verifyKey(cert, key) {
  if (!cert.checkPrivateKey(crypto.createPrivateKey(key))) throw Error('HTTPS 憑證與私鑰不一致。');
}
function hostList(addresses) {
  if (!Array.isArray(addresses) || addresses.some(ip => !net.isIP(ip))) throw Error('HTTPS 網路位址不正確。');
  return [...new Set(['127.0.0.1', ...addresses])].sort();
}
function createTlsManager(directory, vault, options = {}) {
  const now = options.now || (() => Date.now());
  const folder = path.join(directory, 'tls');
  const rootFile = path.join(folder, 'authority.json');
  const leafFile = path.join(folder, 'server.json');
  const externalCert = path.join(directory, 'tls-cert.pem'), externalKey = path.join(directory, 'tls-key.pem');
  const external = fs.existsSync(externalCert) || fs.existsSync(externalKey);
  let authority, ca, caKey, current, signature;
  if (external) {
    if (!fs.existsSync(externalCert) || !fs.existsSync(externalKey)) throw Error('學校 HTTPS 憑證或私鑰缺漏，請補齊後啟動。');
  } else {
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    if (fs.existsSync(rootFile)) {
      authority = JSON.parse(fs.readFileSync(rootFile, 'utf8'));
      ca = rootInfo(authority.cert);
      caKey = vault.decrypt(authority.key);
      verifyKey(ca, caKey);
    } else {
      // 不覆蓋不完整的舊憑證：避免原本已信任的身分被悄悄更換。
      if (fs.readdirSync(folder).length) throw Error('HTTPS 憑證資料不完整，請由資訊組檢查 tls 資料夾。');
      const pair = keys(3072), name = ROOT_PREFIX + crypto.randomBytes(8).toString('hex');
      const cert = makeCertificate(pair, name, 1825, now());
      cert.setIssuer(cert.subject.attributes);
      cert.setExtensions([
        { name: 'basicConstraints', cA: true, pathLenConstraint: 0, critical: true },
        { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
        { name: 'subjectKeyIdentifier' },
      ]);
      cert.sign(pair.private, forge.md.sha256.create());
      authority = { schema: 1, cert: forge.pki.certificateToPem(cert), key: vault.encrypt(pair.privateKey) };
      ca = rootInfo(authority.cert); caKey = pair.privateKey;
      atomicJson(rootFile, authority);
    }
  }
  function refresh(addresses) {
    // 學校外部憑證只讀取及驗證。本機簽發的網站憑證則要涵蓋目前網卡 IP，換網路時可沿用已受信任的根憑證換發網站憑證。
    const hosts = hostList(addresses);
    if (external) {
      const cert = fs.readFileSync(externalCert, 'utf8'), key = fs.readFileSync(externalKey, 'utf8');
      const leaf = new crypto.X509Certificate(cert);
      verifyKey(leaf, key);
      if (Date.parse(leaf.validFrom) > now() || Date.parse(leaf.validTo) <= now()) throw Error('學校 HTTPS 憑證尚未生效或已過期。');
      // 外部憑證可只包含學校選定的介面；開啟網址時另外核對 SAN。
      current = { cert, key };
      return current;
    }
    if (Date.parse(ca.validFrom) > now() || Date.parse(ca.validTo) <= now() + DAY)
      throw Error('MyPad HTTPS 根憑證尚未生效或即將過期，請由資訊組換發並重新派送信任。');
    const requested = hosts.join(',');
    if (current && signature === requested && Date.parse(new crypto.X509Certificate(current.cert).validTo) > now() + 30 * DAY) return current;
    let record;
    if (fs.existsSync(leafFile)) {
      record = JSON.parse(fs.readFileSync(leafFile, 'utf8'));
      const leaf = new crypto.X509Certificate(record.cert);
      const key = vault.decrypt(record.key);
      verifyKey(leaf, key);
      if (!leaf.verify(ca.publicKey) || leaf.ca) throw Error('MyPad HTTPS 網站憑證無法驗證。');
      if (Date.parse(leaf.validFrom) <= now() && Date.parse(leaf.validTo) > now() + 30 * DAY &&
          record.hosts === requested && leaf.checkHost('localhost') && hosts.every(ip => leaf.checkIP(ip))) {
        current = { cert: record.cert + authority.cert, key }; signature = requested; return current;
      }
    }
    const pair = keys(2048), root = forge.pki.certificateFromPem(authority.cert);
    const remainingDays = Math.floor((Date.parse(ca.validTo) - now()) / DAY);
    const cert = makeCertificate(pair, 'MyPad classroom', Math.min(90, remainingDays), now());
    cert.setIssuer(root.subject.attributes);
    cert.setExtensions([
      { name: 'basicConstraints', cA: false, critical: true },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...hosts.map(ip => ({ type: 7, ip }))] },
      { name: 'subjectKeyIdentifier' },
    ]);
    cert.sign(forge.pki.privateKeyFromPem(caKey), forge.md.sha256.create());
    record = { schema: 1, cert: forge.pki.certificateToPem(cert), key: vault.encrypt(pair.privateKey), hosts: requested };
    atomicJson(leafFile, record);
    current = { cert: record.cert + authority.cert, key: pair.privateKey }; signature = requested;
    return current;
  }
  return {
    mode: external ? 'external' : 'local', folder, refresh,
    publicCertificate: () => { if (!ca) throw Error('學校憑證請由資訊組提供根憑證。'); return Buffer.from(ca.raw); },
    status: () => ({ mode: external ? 'external' : 'local', fingerprint: ca?.fingerprint256 || '', expires: ca?.validTo || '' }),
    assertHost: url => {
      const target = new URL(url), cert = new crypto.X509Certificate(current.cert);
      if (target.protocol !== 'https:' || !(net.isIP(target.hostname) ? cert.checkIP(target.hostname) : cert.checkHost(target.hostname)))
        throw Error('HTTPS 憑證未涵蓋此網址，請重新偵測網路或聯絡資訊組。');
    },
  };
}
module.exports = { createTlsManager, rootInfo, atomicJson };
