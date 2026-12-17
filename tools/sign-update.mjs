// 更新程式依收到的原始清單文字驗簽。發布前要固定安裝檔內容與版本，之後若重新封裝就要重新計算大小和雜湊並簽署。
/** 發布者簽署正式更新清單。私鑰只在被 Git 忽略的 resources，不進安裝包。 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
const { version, releaseLabel } = JSON.parse(fs.readFileSync('package.json'));
if (releaseLabel !== version) throw Error('更新顯示版號與安裝程式不一致，請先修正 package.json 的 releaseLabel');
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Online channel only accepts stable releases');
const file = path.resolve('release', `MyPad-PCPS-Setup-${version}-x64.exe`);
const key = fs.readFileSync('resources/update-signing-private.pem');
const publicKey = fs.readFileSync('src/desktop/update-public.pem');
const payload = JSON.stringify({ schema: 1, product: 'pcps-mypad-standalone', arch: 'x64', version, releaseLabel,
  url: `https://github.com/coollinyoung/pcps-mypad-standalone/releases/download/v${version}/${path.basename(file)}`,
  bytes: fs.statSync(file).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') });
const signature = crypto.sign(null, Buffer.from(payload), key);
if (!crypto.verify(null, Buffer.from(payload), publicKey, signature)) throw Error('Update signing key does not match packaged public key');
fs.writeFileSync('release/MyPad-Update.json', JSON.stringify({ payload, signature: signature.toString('base64') }, null, 2));
console.log('Signed update manifest for ' + version);
