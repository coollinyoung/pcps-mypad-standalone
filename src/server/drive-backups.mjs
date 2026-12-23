/** 私人完整備份。Drive 的檔名僅用於顯示，永遠不用作本機下載路徑。 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { ensureSpace } from "./backup-archive.mjs";
import { fail } from "../web/core.js";

export const backupFields =
  "id,name,mimeType,size,createdTime,ownedByMe,trashed,capabilities(canDownload),appProperties,sha256Checksum,md5Checksum";

// 整機備份的班級或科目是檔名的一部分，不接受路徑或控制字元。
export function serverLabel(value = "") {
  if (typeof value !== "string" || /[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value))
    fail("INVALID_INPUT", "整機備份前綴含有無法使用的檔名字元，請改用班級或科目。");
  const label = value.trim().normalize("NFC");
  if (label.length > 40 || /^\.+$/.test(label) || /[\ud800-\udfff]/u.test(label))
    fail("INVALID_INPUT", "請輸入 40 字以內的有效備份前綴，或留空沿用原名。");
  return label;
}

export function backupDatePrefix(date = new Date(), value = "") {
  const label = serverLabel(value);
  // 檔名以臺灣日期分日。不能直接截 UTC 日期，否則臺灣凌晨會延用前一天的序號。
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .replaceAll("-", "");
  return (label ? label + "-" : "") + "MyPad-" + day;
}

// 只接受 MyPad 標記的整機備份，或本人用 Google 選檔器明確授權的舊 ZIP。
export function backupInfo(file, picked = false) {
  const size = Number(file?.size);
  if (
    !/^[A-Za-z0-9_-]{1,200}$/.test(file?.id || "") ||
    !/\.zip$/i.test(file.name) ||
    ![
      "application/zip",
      "application/x-zip-compressed",
      "application/octet-stream",
    ].includes(file.mimeType) ||
    file.ownedByMe !== true ||
    file.trashed ||
    file.capabilities?.canDownload === false ||
    (!picked && file.appProperties?.mypadBackup !== "1") ||
    !Number.isSafeInteger(size) ||
    size <= 0
  )
    return null;
  const checksum = file.sha256Checksum || file.md5Checksum;
  if (!/^(?:[a-f0-9]{64}|[a-f0-9]{32})$/i.test(checksum || "")) return null;
  return {
    fileId: file.id,
    name: file.name
      .replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, "")
      .slice(0, 180),
    createdTime: file.createdTime || "",
    size,
    checksum: checksum.toLowerCase(),
  };
}

export async function downloadBackup({
  file,
  stage,
  source,
  request,
  check,
  report,
  signal,
}) {
  // 先下載到暫存位置並檢查長度及校驗，通過後仍須交給備份模組核對內容與擁有者。
  ensureSpace(stage, file.size);
  const response = await request("files/" + file.fileId + "?alt=media", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30 * 60 * 1000)]),
  });
  const digest = createHash(file.checksum.length === 64 ? "sha256" : "md5");
  let total = 0,
    percent = -1;
  // 大型 ZIP 直接串流落地，避免受貼文單檔大小限制或一次耗盡記憶體。
  await pipeline(
    response.body,
    async function* (chunks) {
      for await (const chunk of chunks) {
        total += chunk.length;
        if (total > file.size)
          fail("DRIVE_INTEGRITY", "備份大小不符，已停止匯入。");
        const next = Math.floor((total * 100) / file.size);
        if (next !== percent) {
          check();
          percent = next;
          report("正在下載 " + file.name + "（" + percent + "%）");
        }
        digest.update(chunk);
        yield chunk;
      }
    },
    fs.createWriteStream(source, { flags: "wx" }),
    { signal },
  );
  check();
  if (total !== file.size || digest.digest("hex") !== file.checksum)
    fail("DRIVE_INTEGRITY", "備份大小或校驗值不符，未還原任何資料。");
}
