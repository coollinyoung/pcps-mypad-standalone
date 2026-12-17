/** 單一教師課程的轉移交易。所有匯出／續傳都重新查身分；不匯入全機 settings。 */
import { unlinkSync, existsSync } from "node:fs";
import * as C from "../web/bundle.js";
import {
  portableTeacherBoard,
  validateTeacherCourse,
  remapCourseIdentities,
  TEACHER_COURSE_FORMAT,
} from "../web/teacher-course.js";
import { randomId, hash } from "./database.mjs";

export const TRANSFER_CALLS = new Set([
  "exportTeacherCourse",
  "getTeacherCourseFile",
  "beginTeacherCourseImport",
  "uploadTeacherCourseFile",
  "finishTeacherCourseImport",
  "cancelTeacherCourseImport",
]);
const CHUNK = 4 * 1024 * 1024;
const now = () => new Date().toISOString();
export class TeacherCourses {
  constructor(boards) {
    this.boards = boards;
    this.store = boards.store;
  }
  /** 只使用本機經驗證的既有映射；ZIP 絕不能向全站新增帳號綁定。 */
  identityMap(importing = false) {
    const map = new Map();
    for (const link of Object.values(this.store.setting("identityLinks", {})))
      if (link.provider === "ntpc") {
        const canonical = "ntpc:" + hash(link.subject);
        map.set(
          importing ? canonical : link.sub,
          importing ? link.sub : canonical,
        );
      }
    return map;
  }
  owner(row, identity) {
    if (!C.isOwner(row.data, identity))
      C.fail("FORBIDDEN", "只有此看板的授課擁有者可以匯出完整課程。");
  }
  call(id, name, args, identity, origin) {
    if (name === "exportTeacherCourse")
      return this.snapshot(this.boards.entry(id), identity);
    if (name === "getTeacherCourseFile")
      return this.read(id, identity, ...args);
    this.boards.requireCreator(identity);
    if (name === "beginTeacherCourseImport")
      return this.begin(identity, args[0], origin);
    if (
      name === "cancelTeacherCourseImport" &&
      typeof args[0] === "string" &&
      /^[a-f0-9]{64}$/.test(args[0]) &&
      !this.store.board(args[0])
    )
      return { cancelled: true };
    const row = this.stage(identity, args[0]);
    if (name === "uploadTeacherCourseFile")
      return this.upload(row, args[1], args[2]);
    if (name === "finishTeacherCourseImport") {
      if (row.meta.status === "ready") return this.boards.result(row, origin);
      if (row.data.assets.some((a) => a.status !== "ready"))
        C.fail("COURSE_INCOMPLETE", "附件尚未全部保存，請接續匯入。");
      for (const a of row.data.assets) {
        delete a.courseKey;
        delete a.transferMd5;
        delete a.offset;
      }
      row.meta.status = "ready";
      this.store.saveBoard(row);
      return this.boards.result(row, origin);
    }
    if (name === "cancelTeacherCourseImport") {
      if (row.meta.status !== "preparing")
        C.fail("COURSE_COMPLETE", "已完成的看板不能以取消匯入刪除。");
      // 檔案 ID 全由伺服器產生，filePath 再驗證 64 位十六進位且限定 files/，不接受 ZIP 路徑。
      for (const a of row.data.assets) {
        for (const part of [true, false]) {
          const p = this.store.filePath(a.fileId, part);
          if (existsSync(p)) unlinkSync(p);
        }
        this.store.db.prepare("DELETE FROM files WHERE id=?").run(a.fileId);
      }
      this.store.db.prepare("DELETE FROM boards WHERE id=?").run(row.id);
      return { cancelled: true };
    }
  }
  snapshot(row, identity) {
    // 這條路徑只搬移指定課程。整台主機的使用者設定與授權不應跟著教材一起交付。
    this.owner(row, identity);
    const mapping = this.identityMap(),
      board = remapCourseIdentities(portableTeacherBoard(row.data), mapping);
    const referenced = new Set(
      row.data.posts.flatMap((p) => (p.attachments || []).map((a) => a.id)),
    );
    if (row.data.backgroundId) referenced.add(row.data.backgroundId);
    const source = [...referenced].map((id) => {
      const a = (row.data.assets || []).find((a) => a.id === id),
        meta = a && this.store.file(a.fileId);
      if (!a || a.status !== "ready" || !meta || meta.size !== a.size)
        C.fail("COURSE_FILE", "課程附件尚未保存完整，請稍後再匯出。");
      return a;
    });
    const files = source.map((a, i) => ({
      key: "f" + i,
      assetId: a.id,
      name: a.name,
      mime: a.mime,
      size: a.size,
      md5: "0".repeat(32),
      source: a.source,
      ownerSub: mapping.get(a.ownerSub) || a.ownerSub,
      postId: a.postId || null,
      backgroundTeacher: a.backgroundTeacher === true,
    }));
    const manifest = validateTeacherCourse({
      format: TEACHER_COURSE_FORMAT,
      version: 1,
      board,
      files,
    });
    const exportId = randomId();
    this.store.put(
      "teacher-course-export",
      exportId,
      {
        boardId: row.id,
        sub: identity.sub,
        files: source.map((a) => ({
          id: a.id,
          fileId: a.fileId,
          size: a.size,
          name: a.name,
          mime: a.mime,
        })),
      },
      30 * 60000,
    );
    return {
      exportId,
      manifest,
      references: source.map((a) => ({ assetId: a.id })),
    };
  }
  read(id, identity, exportId, assetId, offset) {
    this.owner(this.boards.entry(id), identity);
    const job =
      typeof exportId === "string" &&
      this.store.record("teacher-course-export", exportId);
    if (!job || job.boardId !== id || job.sub !== identity.sub)
      C.fail("FORBIDDEN", "匯出已過期或不屬於此帳號，請重新匯出。");
    const a = job.files.find((a) => a.id === assetId);
    if (
      !a ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset >= a.size ||
      offset % CHUNK
    )
      C.fail("INVALID_FILE", "附件讀取範圍不正確。");
    return {
      offset,
      size: a.size,
      base64: this.store.readRange(a.fileId, offset, CHUNK).toString("base64"),
    };
  }
  begin(identity, input, origin) {
    // 同一操作可能因網路中斷重來。先比對匯入者、清單與標題，分辨可續傳的工作及識別碼衝突。
    const op = C.boardCopyInput({ ...input, baseVersion: 1 }),
      m = validateTeacherCourse(input?.manifest);
    const signature = hash(JSON.stringify([identity.sub, m, op.title]));
    const old = this.store.board(op.operationId);
    if (old) {
      if (
        !old.meta.teacherTransfer ||
        old.meta.importer !== identity.sub ||
        old.meta.signature !== signature
      )
        C.fail("OPERATION_CONFLICT", "匯入識別碼或內容不同。");
      if (old.meta.status === "deleted")
        C.fail("BOARD_DELETED", "此匯入看板已刪除。");
      return old.meta.status === "ready"
        ? this.boards.result(old, origin)
        : { saved: false, boardId: old.id };
    }
    // 重新選同包可續傳；取消才刪除未完成資料，避免填滿多個未完成的 1 GB 匯入。
    if (
      this.store
        .boards()
        .filter(
          (r) =>
            r.meta.teacherTransfer &&
            r.meta.importer === identity.sub &&
            r.meta.status === "preparing",
        ).length >= 2
    )
      C.fail(
        "IMPORT_PENDING",
        "已有兩個未完成匯入，請先選回原 ZIP 接續或取消。",
      );
    const map = this.identityMap(true),
      data = remapCourseIdentities(m.board, map);
    Object.assign(data, {
      ownerSub: identity.sub,
      ownerEmail: C.teacherEmail(identity),
      ownerName: identity.name || "",
      title: op.title,
      version: 1,
      coTeachers: [],
      teacherRevision: 1,
    });
    data.assets = m.files.map((f) => ({
      id: f.assetId,
      name: f.name,
      mime: f.mime,
      size: f.size,
      source: f.source,
      ownerSub: map.get(f.ownerSub) || f.ownerSub,
      postId: f.postId || undefined,
      backgroundTeacher: f.source === "background",
      fileId: randomId(),
      status: "uploading",
      createdAt: now(),
      courseKey: f.key,
      transferMd5: f.md5,
    }));
    // 先以正式的所有教師資料投影檢查巢狀結構；損壞活動不能進入可見看板。
    try {
      C.publicBoard(data, identity);
      C.groupRoster(data, identity);
      C.peerReviewState(data, identity);
      C.getLotteryState(data, identity);
      C.activityScheduleState(data, identity);
      for (const a of data.wordClouds || [])
        C.publicWordCloud(data, identity, a.id);
    } catch {
      C.fail(
        "TRANSFER_FORMAT",
        "課程活動資料不完整，請使用原版 MyPad 重新匯出。",
      );
    }
    const row = {
      id: op.operationId,
      data,
      meta: {
        status: "preparing",
        revision: 1,
        joinRevision: 1,
        joinCode: this.boards.joinCode(),
        teacherTransfer: true,
        importer: identity.sub,
        signature,
      },
    };
    this.store.saveBoard(row);
    return { saved: false, boardId: row.id };
  }
  stage(identity, id) {
    // 匯入中的狀態屬於特定教師。後續即使知道看板 ID 也必須再次確認匯入資格。
    const row =
      typeof id === "string" &&
      /^[a-f0-9]{64}$/.test(id) &&
      this.store.board(id);
    if (
      !row ||
      !row.meta.teacherTransfer ||
      row.meta.importer !== identity.sub ||
      row.meta.status === "deleted"
    )
      C.fail("FORBIDDEN", "只有開始匯入的教師可以接續此課程。");
    return row;
  }
  upload(row, key, input) {
    // 附件落盤與課程切換分開處理。上傳時須沿用清單中原始檔案與目標識別碼的對應。
    if (row.meta.status !== "preparing")
      C.fail("COURSE_COMPLETE", "課程已匯入完成。");
    const a = row.data.assets.find((a) => a.courseKey === key);
    if (!a) C.fail("INVALID_FILE", "此課程沒有指定附件。");
    if (!input || a.status === "ready") return this.boards.progress(a);
    if (
      !Number.isSafeInteger(input.offset) ||
      input.offset < 0 ||
      input.offset % CHUNK ||
      typeof input.base64 !== "string" ||
      input.base64.length % 4 ||
      input.base64.length > Math.ceil(CHUNK / 3) * 4 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(input.base64)
    )
      C.fail("INVALID_FILE", "附件區塊格式不正確。");
    const bytes = Buffer.from(input.base64, "base64");
    const result = this.store.appendFile(
      a.fileId,
      input.offset,
      bytes,
      a.offset || 0,
      a.size,
      a.transferMd5,
    );
    a.offset = result.offset;
    if (result.done) {
      if (a.source === "background")
        C.validateBackground(a, this.store.readFile(a.fileId));
      a.status = "ready";
    }
    this.store.saveBoard(row);
    return this.boards.progress(a);
  }
}
