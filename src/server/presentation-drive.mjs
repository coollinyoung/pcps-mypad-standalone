/** 課後教材 ZIP：沿用 drive.file，僅分享本次建立的單一 ZIP，絕不公開備份資料夾。
 * 先完成大小與 SHA-256 校驗再開放 anyone/reader。中斷後保留遠端 ID 供停止分享。
 */
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createHash } from "node:crypto";
import yazl from "yazl";
import { fileHash } from "./database.mjs";
import { fail } from "../web/core.js";
import { safeFilename } from "../web/share-data.js";
const ID = /^[\w-]{1,200}$/;
export class PresentationDrive {
  constructor(presentations, drive) {
    this.presentations = presentations;
    this.drive = drive;
    this.busy = new Set();
  }
  async run(token, boardId, id, stop = false) {
    // 同一份教材可在本機供下載或交給 Drive。跨網路步驟要重新核對教師的工作與連線狀態。
    const p = this.presentations,
      d = this.drive,
      job = p.job(token, boardId, id),
      who = d.teacher(token, boardId);
    if (this.busy.has(id))
      fail("PRESENTATION_BUSY", "此簡報正在傳送，請稍候。");
    if (!stop && job.status !== "ready")
      fail("PRESENTATION", "請先完成本機簡報。");
    this.busy.add(id);
    try {
      let grant = await d.access(who.sub);
      const connection = grant.connectionId;
      const check = () => {
        const latest = p.job(token, boardId, id);
        if (!stop && latest.status !== "ready")
          fail("PRESENTATION", "簡報已停止。");
        d.assertCurrent(token, who.sub, connection, boardId);
      };
      check();
      // Google 重新授權會產生新 connectionId。以 Google 官方 permissionId
      // 核對同一帳號，讓原教師重新連接後仍能撤權；不以可變 Email 判斷。
      const sameAccount = job.drive?.accountId &&
        job.drive.accountId === grant.profile.accountId &&
        job.drive.clientId === grant.clientId;
      if (job.drive && job.drive.connectionId !== connection && !sameAccount)
        fail(
          "PRESENTATION_DRIVE",
          "請連接當時上傳簡報的 Google 帳號，或至該帳號的 Drive 手動停止分享。",
        );
      if (stop) {
        if (!job.drive?.fileId) return { stopped: true };
        let nextPage;
        do {
          const data = await (
            await d.request(
              grant,
              `files/${job.drive.fileId}/permissions?fields=permissions(id,type),nextPageToken` +
                (nextPage ? "&pageToken=" + encodeURIComponent(nextPage) : ""),
            )
          ).json();
          check();
          for (const permission of data.permissions || [])
            if (permission.type === "anyone" && ID.test(permission.id)) {
              await d.request(
                grant,
                `files/${job.drive.fileId}/permissions/${permission.id}`,
                { method: "DELETE" },
              );
              check();
            }
          nextPage = data.nextPageToken;
        } while (nextPage);
        job.drive.shared = false;
        job.drive.url = "";
        p.save(job);
        return { stopped: true };
      }
      if (job.drive?.shared)
        fail(
          "PRESENTATION_DRIVE",
          "此份簡報已分享或分享狀態待確認，請先停止分享再重試。",
        );
      const zipPath = path.join(p.dir(id), "handout.zip");
      if (!job.drive?.fileId) {
        const zip = new yazl.ZipFile();
        zip.on("error", (error) => zip.outputStream.destroy(error));
        zip.addFile(p.file(job, "pptx").path, "課程簡報.pptx");
        zip.addFile(p.file(job, "pdf").path, "課程簡報.pdf");
        for (const a of job.assets)
          zip.addFile(
            p.file(job, a.key).path,
            "教材附件/" + a.key + "-" + safeFilename(a.name),
          );
        zip.addBuffer(
          Buffer.from(
            `MyPad 課程講義\n${job.title}\n匯出時間：${job.createdAt}\n\nPPTX 可編輯；PDF 的文字為影像。外部網站及影片需要連網。\n附件以原檔複本放在「教材附件」。這是內容快照，不包含看板登入或編輯權限。\n`,
          ),
          "閱讀說明.txt",
        );
        const written = pipeline(
          zip.outputStream,
          fs.createWriteStream(zipPath),
        );
        zip.end();
        await written;
        check();
        const size = fs.statSync(zipPath).size,
          sha256 = fileHash(zipPath);
        const folder = await (
          await d.request(grant, "files?fields=id", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: "MyPad 課程簡報 · " + job.createdAt.slice(0, 10),
              mimeType: "application/vnd.google-apps.folder",
              appProperties: { mypadPresentation: id },
            }),
          })
        ).json();
        check();
        if (!ID.test(folder.id || ""))
          fail("PRESENTATION_DRIVE", "Google 未確認簡報資料夾。");
        const start = await d.request(
          grant,
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Upload-Content-Type": "application/zip",
              "X-Upload-Content-Length": String(size),
            },
            body: JSON.stringify({
              name: safeFilename(job.title) + "-課程簡報.zip",
              parents: [folder.id],
              mimeType: "application/zip",
              appProperties: { mypadPresentation: id },
            }),
          },
        );
        check();
        const location = start.headers.get("location");
        if (
          !location?.startsWith(
            "https://www.googleapis.com/upload/drive/v3/files?",
          )
        )
          fail("PRESENTATION_DRIVE", "Google 未回傳有效上傳位置。");
        const fd = fs.openSync(zipPath, "r");
        let result;
        try {
          for (let offset = 0; offset < size;) {
            check();
            grant = await d.access(who.sub);
            check();
            const bytes = Buffer.alloc(
              Math.min(4 * 1024 * 1024, size - offset),
            );
            if (
              fs.readSync(fd, bytes, 0, bytes.length, offset) !== bytes.length
            )
              fail("PRESENTATION_DRIVE", "簡報讀取不完整。");
            const r = await d.request(grant, location, {
              method: "PUT",
              headers: {
                "Content-Type": "application/zip",
                "Content-Range": `bytes ${offset}-${offset + bytes.length - 1}/${size}`,
              },
              body: bytes,
            });
            check();
            offset += bytes.length;
            if (r.status === 308) {
              if (
                r.headers.get("range") !== `bytes=0-${offset - 1}` ||
                offset >= size
              )
                fail("PRESENTATION_DRIVE", "Drive 上傳進度不一致。");
            } else {
              if (offset !== size)
                fail("PRESENTATION_DRIVE", "Drive 提早結束上傳。");
              result = await r.json();
            }
          }
        } finally {
          fs.closeSync(fd);
        }
        if (!ID.test(result?.id || ""))
          fail("PRESENTATION_DRIVE", "Google 未確認簡報檔案。");
        // 在進行分享之前先保存 ID，網路失敗也能找到已上傳檔案。
        job.drive = {
          fileId: result.id,
          connectionId: connection,
          accountId: grant.profile.accountId,
          clientId: grant.clientId,
          email: grant.profile.email,
          shared: false,
        };
        p.save(job);
        const meta = await (
          await d.request(
            grant,
            `files/${result.id}?fields=size,sha256Checksum,parents`,
          )
        ).json();
        check();
        if (Number(meta.size) !== size || !meta.parents?.includes(folder.id))
          fail("PRESENTATION_DRIVE", "Drive 檔案校驗未通過，未開放下載。");
        // Google 不保證提供 SHA-256；欄位缺少時完整讀回串流，仍須校驗後才能分享。
        let actualHash = meta.sha256Checksum;
        if (!actualHash) {
          const downloaded = await d.request(
              grant,
              `files/${result.id}?alt=media`,
            ),
            digest = createHash("sha256");
          let total = 0;
          for await (const chunk of downloaded.body || []) {
            check();
            total += chunk.length;
            if (total > size)
              fail("PRESENTATION_DRIVE", "Drive 簡報大小不一致，未開放下載。");
            digest.update(chunk);
          }
          check();
          if (total !== size)
            fail("PRESENTATION_DRIVE", "Drive 簡報讀取不完整，未開放下載。");
          actualHash = digest.digest("hex");
        }
        if (actualHash !== sha256)
          fail("PRESENTATION_DRIVE", "Drive 檔案校驗未通過，未開放下載。");
        job.drive.verified = true;
        p.save(job);
      }
      if (!job.drive.verified)
        fail("PRESENTATION_DRIVE", "此檔案未通過校驗，請重新產生簡報。");
      // 權限要求可能已抵達 Google 但回應中斷；先記錄待停止狀態，不能誤稱私人。
      job.drive.shared = true;
      p.save(job);
      await d.request(grant, `files/${job.drive.fileId}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "anyone",
          role: "reader",
          allowFileDiscovery: false,
        }),
      });
      check();
      job.drive.url =
        "https://drive.google.com/file/d/" + job.drive.fileId + "/view";
      p.save(job);
      return { url: job.drive.url, email: job.drive.email };
    } finally {
      this.busy.delete(id);
    }
  }
}
