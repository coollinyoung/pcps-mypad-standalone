/** 課程簡報快照：只有看板擁有者可建立／分享；下載能力碼不授予看板權限。
 * 輸出檔案與選取的附件放在專用目錄，不改動課程、登入或完整備份。
 */
import fs from "node:fs";
import path from "node:path";
import { randomId } from "./database.mjs";
import { fail, isOwner, isTeacher, postVisibleAt } from "../web/core.js";
import { safeFilename } from "../web/share-data.js";
import { postPreviewLinks } from "../web/link-preview.js";

export const PRESENTATION_CALLS = new Set([
  "preparePresentation",
  "presentationAsset",
  "uploadPresentation",
  "finishPresentation",
  "listPresentations",
  "stopPresentation",
]);
const KIND = "course-presentation",
  LIMIT = 100 * 1024 * 1024;
export const PRESENTATION_CHUNK = 2 * 1024 * 1024;
const MIME = {
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
};
const safeURL = (value) => {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
};
export class Presentations {
  constructor(store, boards, auth) {
    this.store = store;
    this.boards = boards;
    this.auth = auth;
    this.root = path.join(store.directory, "presentations");
    fs.mkdirSync(this.root, { recursive: true });
    this.prune();
  }
  owner(token, boardId) {
    const identity = this.auth.session(token).identity,
      row = this.boards.entry(boardId);
    if (!isOwner(row.data, identity))
      fail("FORBIDDEN", "只有看板擁有者可產生或管理課程簡報。");
    return { identity, row };
  }
  rows() {
    return this.store.db
      .prepare("SELECT id,value FROM records WHERE kind=?")
      .all(KIND)
      .map((r) => ({ ...JSON.parse(r.value), id: r.id }));
  }
  save(job) {
    this.store.put(KIND, job.id, job);
  }
  dir(id) {
    if (!/^[a-f0-9]{64}$/.test(id || "")) fail("PRESENTATION", "找不到簡報。");
    return path.join(this.root, id);
  }
  job(token, boardId, id) {
    const { identity } = this.owner(token, boardId),
      job = this.store.record(KIND, id);
    if (!job || job.boardId !== boardId || job.sub !== identity.sub)
      fail("PRESENTATION", "找不到此帳號的簡報。");
    return job;
  }
  summary(job, origin) {
    return {
      id: job.id,
      title: job.title,
      createdAt: job.createdAt,
      expiresAt: job.expiresAt,
      status: job.status,
      pages: job.pages,
      url: new URL("/handouts/" + job.id, origin).href,
      drive: job.drive
        ? {
            url: job.drive.url || "",
            email: job.drive.email,
            shared: job.drive.shared === true,
          }
        : null,
    };
  }
  call(token, boardId, name, args, origin) {
    const { identity } = this.owner(token, boardId);
    if (name === "preparePresentation")
      return this.prepare(token, boardId, args[0], origin);
    if (name === "listPresentations")
      return this.rows()
        .filter(
          (j) =>
            j.boardId === boardId &&
            j.sub === identity.sub &&
            j.status !== "preparing",
        )
        .map((j) => this.summary(j, origin))
        .reverse();
    const job = this.job(token, boardId, args[0]);
    if (name === "presentationAsset") {
      const a = job.assets.find((a) => a.key === args[1]);
      if (
        !a ||
        job.status !== "preparing" ||
        !/^image\/(png|jpeg|webp|gif)$/.test(a.mime) ||
        a.size > 12 * 1024 * 1024
      )
        return null;
      return {
        mime: a.mime,
        base64: fs
          .readFileSync(path.join(this.dir(job.id), a.key))
          .toString("base64"),
      };
    }
    if (name === "uploadPresentation")
      return this.upload(job, args[1], args[2], args[3]);
    if (name === "finishPresentation") {
      if (
        job.status !== "preparing" ||
        !Object.keys(MIME).every((k) => job.outputs[k]?.done)
      )
        fail("PRESENTATION", "簡報檔案尚未完整保存。");
      if (!Number.isInteger(args[1]) || args[1] < 1 || args[1] > 150)
        fail("PRESENTATION", "簡報頁數不正確。");
      job.status = "ready";
      job.pages = args[1];
      job.expiresAt = Date.now() + 7 * 86400000;
      this.save(job);
      return this.summary(job, origin);
    }
    if (name === "stopPresentation") {
      if (job.drive?.shared)
        fail(
          "PRESENTATION_DRIVE",
          "請先停止 Google Drive 分享，再停止本機下載。",
        );
      job.status = "stopped";
      this.save(job);
      this.discard(job);
      return { stopped: true };
    }
  }
  // 先按教師資格整理可用內容及附件，再交給畫面製作簡報。輸出下載資料時須另檢查公開範圍。
  prepare(token, boardId, options = {}, origin) {
    this.prune();
    const { row, identity } = this.owner(token, boardId),
      b = row.data;
    if (
      !Array.isArray(options.sections) ||
      !options.sections.length ||
      options.sections.some((id) => !b.sections.some((s) => s.id === id && s.hidden !== true))
    )
      fail("PRESENTATION", "請至少選擇一個現有欄位。");
    if (
      this.rows().filter(
        (j) => j.sub === identity.sub && j.status !== "stopped",
      ).length >= 10
    )
      fail("PRESENTATION_LIMIT", "最多保留 10 份簡報，請先停止舊的下載分享。");
    const sections = b.sections
      .filter((s) => options.sections.includes(s.id))
      .map((s) => ({ id: s.id, name: s.name }));
    // 身分、名單、權杖、抽籤與隱藏內容絕不進入快照。參與者及姓名預設排除。
    const selected = sections.flatMap((s) =>
      b.posts
        .filter(
          (p) =>
            p.sectionId === s.id &&
            p.status === "published" &&
            postVisibleAt(p) &&
            !p.deletedAt &&
            (options.participants === true ||
              isTeacher(b, { sub: p.authorSub })),
        )
        .sort((a, z) => Number(z.pinned) - Number(a.pinned)),
    );
    if (!selected.length)
      fail(
        "PRESENTATION_EMPTY",
        "選取範圍沒有已發布的教材；可調整欄位或勾選學員作品。",
      );
    if (selected.length > 100)
      fail("PRESENTATION_LIMIT", "一次最多匯出 100 篇貼文，請分欄位產生。");
    const sourceAssets = [
      ...new Set(
        selected.flatMap((p) => (p.attachments || []).map((a) => a.id)),
      ),
    ].map((id) => b.assets.find((a) => a.id === id));
    if (
      sourceAssets.some(
        (a) => !a || a.status !== "ready" || !this.store.file(a.fileId),
      )
    )
      fail("PRESENTATION_FILE", "教材附件尚未保存完整，請稍候再試。");
    if (sourceAssets.reduce((n, a) => n + a.size, 0) > LIMIT)
      fail("PRESENTATION_LIMIT", "附件總量超過 100 MB，請分欄位產生。");
    const id = randomId(),
      directory = this.dir(id);
    const assets = sourceAssets.map((a, i) => ({
      key: "a" + i,
      name: a.name,
      mime: a.mime,
      size: a.size,
    }));
    const posts = selected.map((p) => ({
      sectionId: p.sectionId,
      title: p.title,
      body: p.body,
      authorName: options.names === true ? p.authorName : "",
      links: [
        ...new Set(
          [...(p.links || []), ...(p.body.match(/https?:\/\/[^\s<>]+/g) || [])]
            .map(safeURL)
            .filter(Boolean),
        ),
      ],
      attachments: (p.attachments || []).map(
        (a) => assets[sourceAssets.findIndex((s) => s.id === a.id)],
      ),
      comments:
        options.comments === true
          ? (p.comments || [])
              .filter((c) => !c.deletedAt)
              .map((c) => ({
                body: c.body,
                authorName: options.names === true ? c.authorName : "",
              }))
          : [],
    }));
    const job = {
      id,
      boardId,
      sub: identity.sub,
      title: b.title,
      createdAt: new Date().toISOString(),
      status: "preparing",
      assets,
      outputs: {},
      bytes: 0,
    };
    fs.mkdirSync(directory);
    try {
      sourceAssets.forEach((a, i) =>
        fs.copyFileSync(
          this.store.filePath(a.fileId),
          path.join(directory, assets[i].key),
        ),
      );
      this.save(job);
    } catch (e) {
      this.discard(job);
      throw e;
    }
    return {
      id,
      previewReferences: selected.map((p) => ({
        postId: p.id,
        urls: postPreviewLinks(p),
      })),
      snapshot: {
        title: b.title,
        description: b.description,
        sections,
        posts,
        createdAt: job.createdAt,
      },
      url: this.summary(job, origin).url,
    };
  }
  upload(job, format, offset, data) {
    if (
      job.status !== "preparing" ||
      !Object.hasOwn(MIME, format) ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      !data ||
      typeof data.base64 !== "string" ||
      data.base64.length > Math.ceil(PRESENTATION_CHUNK / 3) * 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(data.base64)
    )
      fail("PRESENTATION_FILE", "簡報上傳格式不正確。");
    const bytes = Buffer.from(data.base64, "base64"),
      entry = job.outputs[format] || { size: 0, done: false };
    if (
      !bytes.length ||
      bytes.length > PRESENTATION_CHUNK ||
      offset !== entry.size ||
      entry.done ||
      job.bytes + bytes.length > LIMIT
    )
      fail("PRESENTATION_FILE", "簡報上傳進度不符或總量超過 100 MB。");
    if (
      !offset &&
      (format === "pdf"
        ? !bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))
        : !bytes.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])))
    )
      fail("PRESENTATION_FILE", "檔案不是指定的簡報格式。");
    const file = path.join(this.dir(job.id), format);
    // 先寫磁碟再提交進度；中斷重試同 offset 會截除未確認尾端，避免重複接續。
    const fd = fs.openSync(file, offset ? "r+" : "w");
    try {
      fs.ftruncateSync(fd, offset);
      fs.writeSync(fd, bytes, 0, bytes.length, offset);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    entry.size += bytes.length;
    entry.done = data.last === true;
    job.outputs[format] = entry;
    job.bytes += bytes.length;
    this.save(job);
    return { offset: entry.size, done: entry.done };
  }
  publicJob(id) {
    // 學員從 QR 碼進入，只需要可下載的教材資訊。教師用的工作資料不得整筆回傳。
    this.dir(id);
    const job = this.store.record(KIND, id);
    if (!job || job.status !== "ready" || job.expiresAt <= Date.now())
      fail("PRESENTATION_GONE", "此簡報分享已停止或到期，請向老師索取新連結。");
    try {
      const b = this.boards.entry(job.boardId);
      if (b.data.ownerSub !== job.sub) throw Error();
    } catch {
      fail("PRESENTATION_GONE", "此簡報所屬看板已無法分享。");
    }
    return job;
  }
  file(job, key) {
    const a = job.assets.find((a) => a.key === key);
    if (!Object.hasOwn(MIME, key) && !a)
      fail("PRESENTATION_FILE", "找不到檔案。");
    return {
      path: path.join(this.dir(job.id), key),
      name: a ? safeFilename(a.name) : safeFilename(job.title) + "." + key,
      mime: a ? "application/octet-stream" : MIME[key],
    };
  }
  discard(job) {
    const dir = this.dir(job.id);
    if (path.dirname(dir) !== this.root)
      throw Error("Invalid presentation path");
    fs.rmSync(dir, { recursive: true, force: true });
  }
  prune() {
    // 教材可能仍在產生或供學員下載。清理時依工作期限判斷，且避免刪除看板原始附件。
    for (const job of this.rows())
      if (
        (job.status === "preparing" &&
          Date.parse(job.createdAt) < Date.now() - 3600000) ||
        (job.status === "ready" && job.expiresAt < Date.now() && !job.drive)
      ) {
        this.discard(job);
        this.store.remove(KIND, job.id);
      }
  }
}
