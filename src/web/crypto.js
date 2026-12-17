/**
 * 【繁體中文註解版】Google ID token 的簽章驗證
 * 先以 Google 公開金鑰驗證 JWT 的 RSA 簽章，再由核心規則核對 audience、issuer、nonce 與有效期限。
 * 只有解開 JWT 的 Base64 並不能證明內容可信；不可省略簽章步驟或把瀏覽器自報的 email 當作權限依據。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Load the RS256 verifier's modules, not unrelated TLS/PKCS/SSH algorithms on every RPC.
import forge from 'node-forge/lib/forge.js';
import 'node-forge/lib/rsa.js';
import 'node-forge/lib/sha256.js';
import { validateClaims, fail } from './core.js';

/**
 * decode：將 JWT 的 Base64URL 欄位解碼，解碼本身不代表已驗證。
 */
function decode(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) fail('LOGIN_INVALID', '登入格式不正確。');
  const base = part.replace(/-/g, '+').replace(/_/g, '/');
  return forge.util.decode64(base + '='.repeat((4 - (base.length % 4)) % 4));
}
/**
 * verifyGoogleJwt：以 Google 公開金鑰驗證 JWT 簽章，拒絕偽造的身分內容。
 */
export function verifyGoogleJwt(token, jwks, options) {
  // 驗證簽章和判斷身分聲明是兩個步驟。只有核對了預期的用戶端、時效等條件，才能用於登入。
  if (typeof token !== 'string' || token.length > 16000) fail('LOGIN_INVALID', '登入資料不正確。');
  const parts = token.split('.');
  if (parts.length !== 3) fail('LOGIN_INVALID', '登入格式不正確。');
  let header, payload;
  try {
    header = JSON.parse(forge.util.decodeUtf8(decode(parts[0])));
    payload = JSON.parse(forge.util.decodeUtf8(decode(parts[1])));
  } catch {
    fail('LOGIN_INVALID', '登入格式不正確。');
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.crit)
    fail('LOGIN_INVALID', '不支援的登入簽章。');
  const jwk = jwks?.keys?.find(
    (k) => k.kid === header.kid && k.kty === 'RSA' && k.alg === 'RS256' && k.use === 'sig',
  );
  if (!jwk) fail('KEY_UNKNOWN', 'Google 登入簽章金鑰已更新，請重新登入。');
  let valid = false;
  try {
    const key = forge.pki.rsa.setPublicKey(
      new forge.jsbn.BigInteger(forge.util.bytesToHex(decode(jwk.n)), 16),
      new forge.jsbn.BigInteger(forge.util.bytesToHex(decode(jwk.e)), 16),
    );
    if (key.n.bitLength() < 2048) fail('LOGIN_INVALID', '登入金鑰長度不足。');
    const digest = forge.md.sha256.create();
    digest.update(parts[0] + '.' + parts[1], 'utf8');
    valid = key.verify(digest.digest().getBytes(), decode(parts[2]));
  } catch {
    valid = false;
  }
  if (!valid) fail('LOGIN_INVALID', 'Google 登入簽章驗證失敗。');
  return validateClaims(payload, options);
}
