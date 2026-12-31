import { statSync, unlinkSync } from "node:fs";
/**
 * 真正的 Windows／SQLite 業務服務，不使用 Apps Script 或 Google Drive 保存。
 * 沿用原版純資料規則，所有身分都由已驗證 session 提供；學生傳入 role 無效。
 * 每次 RPC 在同一個 SQLite 交易中完成讀取、權限、版號及寫入，再回覆 saved。
 */
import * as C from "../web/bundle.js";
import { randomId, hash, md5 } from "./database.mjs";
import { hasPreviewLink } from "../web/link-preview.js";
import { randomInt } from "node:crypto";
import { validClassCode } from "../web/class-code.js";
import { TeacherCourses, TRANSFER_CALLS } from "./teacher-course.mjs";

export const mediaStream = Symbol("media-stream");
export const CHUNK = 4 * 1024 * 1024;
const now = () => new Date().toISOString();
const fail = C.fail;
const inputId = (value) => {
  if (!/^[a-f0-9]{64}$/.test(value || ""))
    fail("INVALID_INPUT", "操作識別碼不正確");
  return value;
};
function bytes64(value, limit = 5 * 1024 * 1024) {
  if (
    typeof value !== "string" ||
    value.length % 4 ||
    value.length > Math.ceil(limit / 3) * 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  )
    fail("INVALID_FILE", "檔案區塊格式不正確");
  const bytes = Buffer.from(value, "base64");
  if (bytes.length > limit) fail("FILE_SIZE", "檔案區塊過大");
  return bytes;
}

export class BoardService {
  constructor(store) {
    this.store = store;
    this.finishTrash();
    this.teacherCourses = new TeacherCourses(this);
  }
  /** 教師建立資格採伺服器保存的新北驗證結果；既有舊教師資料保留相容性。 */
  canCreate(identity) {
    if (this.store.setting("owner")?.sub === identity.sub ||
        this.store.boards().some(r => C.isTeacher(r.data, identity))) return true;
    const verified = this.store.setting("ntpcVerified:" + hash(identity.sub));
    return verified?.affiliations?.some(a => a.role === "教師") === true;
  }
  requireCreator(identity) {
    if (!this.canCreate(identity))
      C.fail("FORBIDDEN", "只有經驗證的教師可以建立或匯入課程。");
  }
  joinCode() {
    const used = new Set(this.store.boards().map((b) => b.meta.joinCode));
    let code;
    do {
      code = String(randomInt(1000000)).padStart(6, "0");
    } while (used.has(code));
    return code;
  }
  initialize(identity) {
    return this.store.transaction(() => {
      if (this.store.board("")) return;
      const data = C.createBoard(identity, now());
      data.title = "我的第一個共學牆";
      this.store.saveBoard({
        id: "",
        data,
        meta: {
          status: "ready",
          joinCode: this.joinCode(),
          joinRevision: 1,
          revision: 1,
        },
      });
      this.store.setSetting("owner", identity);
      this.store.profile(identity);
    });
  }
  entry(id = "", allowDeleted = false) {
    if (id !== "" && !/^[a-f0-9]{64}$/.test(id))
      fail("NOT_FOUND", "找不到看板");
    const row = this.store.board(id);
    if (!row || row.meta.status === "preparing")
      fail("NOT_FOUND", "找不到看板");
    if (!allowDeleted && row.meta.status === "deleted")
      fail("BOARD_DELETED", "這個看板已刪除，請聯絡老師還原。");
    return row;
  }
  url(origin, id = "", view = "board") {
    const url = new URL("/", origin);
    if (id) url.searchParams.set("board", id);
    else url.searchParams.set("view", view);
    return url.href;
  }
  view(row, identity, student = false) {
    const result = student
      ? C.publicStudentBoard(row.data, identity)
      : C.publicBoard(row.data, identity);
    if (!student && C.isTeacher(row.data, identity)) {
      result.joinCode = row.meta.joinCode;
      result.joinCodeRevision = row.meta.joinRevision || 1;
    }
    return result;
  }
  result(row, origin) {
    return {
      saved: true,
      boardId: row.id,
      title: row.data.title,
      url: this.url(origin, row.id),
      joinCode: row.meta.joinCode,
      sectionCount: row.data.sections.length,
      postCount: row.data.posts.length,
      driveUrl: null,
    };
  }
  roster(row, identity) {
    const roster = C.teacherRoster(row.data, identity, this.store.profiles());
    // 新北公務信箱可供名單顯示，但不可當成 Google 已驗證 Email 來承接舊邀請。
    // 只補回官方驗證所得的擁有者資料；管理權仍由原有 sub／授權規則判定。
    const ownerProfile = this.store.setting("ntpcVerified:" + hash(row.data.ownerSub));
    if (ownerProfile?.sub === row.data.ownerSub) {
      roster.ownerEmail ||= ownerProfile.email || null;
      roster.ownerName ||= ownerProfile.name || null;
    }
    roster.candidates = (row.data.members || [])
      .filter((m) => m.status === "active" && !C.isTeacher(row.data, m))
      .map((m) => this.store.setting("ntpcVerified:" + hash(m.sub)))
      .filter((m) => m?.affiliations?.some((a) => a.role === "教師"))
      .map((m) => ({
        sub: m.sub,
        name: m.name,
        email: m.email || "",
        school: m.school || "",
      }));
    return roster;
  }
  /** 首頁只傳摘要。學生的貼文數也遵循可見性，不能洩漏別人的待審內容。 */
  card(row, identity, origin) {
    const b = row.data,
      canManage = C.isTeacher(b, identity);
    return {
      id: row.id,
      title: b.title,
      description: b.description || "",
      isOwner: C.isOwner(b, identity),
      canManage,
      role: canManage ? "teacher" : "student",
      createdAt: b.createdAt,
      ...C.boardContentCounts(b, identity),
      appearance: C.publicAppearance(b),
      url: this.url(origin, row.id),
      revision: row.meta.revision || 1,
      deleted: row.meta.status === "deleted",
      storageReady: true,
      folderUrl: null,
    };
  }
  /** API 白名單由明確分派構成，不允許用請求字串任意執行共用模組函式。 */
  // 回收桶只傳識別碼與版本。清空後重算所有看板的引用，包含其他回收桶與準備中的副本。
  emptyTrash(id, name, input, identity) {
    const candidates = new Set();
    if (name === "emptyBoardTrash") {
      this.requireCreator(identity);
      const rows = this.store.boards().filter(r => r.meta.status === "deleted" &&
        !r.meta.purged && C.isOwner(r.data, identity));
      C.verifyTrash(input, rows.map(r => [r.id, r.meta.revision || 1, r.data.title]));
      for (const r of rows) {
        for (const a of r.data.assets || []) candidates.add(a.fileId);
        if (r.id) this.store.db.prepare("DELETE FROM boards WHERE id=?").run(r.id);
        else {
          // 保留預設教室的初始化位置，不重建已刪除的看板或沿用舊的班級代碼。
          this.store.saveBoard({id: "", data: C.createBoard(identity, now()), meta: {
            status: "deleted", purged: true, revision: (r.meta.revision || 1) + 1,
            joinCode: this.joinCode(), joinRevision: (r.meta.joinRevision || 1) + 1,
          }});
        }
      }
    } else {
      const row = this.entry(id);
      for (const a of C.purgePostTrash(row.data, identity, input)) candidates.add(a.fileId);
      this.store.saveBoard(row);
    }
    for (const r of this.store.boards()) {
      for (const a of r.data.assets || []) candidates.delete(a.fileId);
    }
    for (const key of candidates) {
      if (typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key)) continue;
      this.store.db.prepare("DELETE FROM files WHERE id=?").run(key);
      this.store.put("trash-unlink", key, true);
    }
    return { saved: true, count: input.items.length };
  }

  // 必須在 SQLite 成功提交後才動實體檔。若 Windows 仍鎖定檔案，保留工作供下次啟動重試。
  finishTrash() {
    let pending = 0, bytes = 0;
    const queue = this.store.db.prepare("SELECT id FROM records WHERE kind='trash-unlink'").all();
    for (const {id} of queue) {
      try {
        if (!this.store.file(id)) for (const partial of [false, true]) {
          const file = this.store.filePath(id, partial);
          const entry = statSync(file, {throwIfNoEntry: false});
          if (!entry) continue;
          unlinkSync(file);
          bytes += entry.size;
        }
        this.store.remove("trash-unlink", id);
      } catch { pending++; }
    }
    return { pending, bytes };
  }


  call(id, name, args, identity, origin) {
    // 保持讀取、權限判斷、套用異動和保存都在同一交易中，讓第二位共貼者讀到第一位已提交的內容。
    const result = this.store.transaction(() =>
      this.dispatch(id, name, args, identity, origin),
    );
    if (name === "emptyBoardTrash" || name === "emptyPostTrash")
      return {...result, ...this.finishTrash()};
    if (name === "listMyBoards") this.finishTrash();
    return result;
  }
  /**
   * 全部加入入口共用同一身分的猜碼限制，避免切換看板繞過限制。
   * 錯誤須回傳 joinError，由 HTTP 層在交易提交後回覆，才能保存失敗次數。
   */
  verifyJoinCode(row, input, identity) {
    const key = hash("join:" + identity.sub),
      attempt = this.store.record("join-attempt", key) || { count: 0 };
    if (attempt.count >= 10)
      fail("RATE_LIMIT", "班級代碼輸入次數過多，請稍後再試。");
    if (!row || validClassCode(input) !== row.meta.joinCode) {
      this.store.put("join-attempt", key, { count: attempt.count + 1 }, 60000);
      return false;
    }
    this.store.remove("join-attempt", key);
    return true;
  }
  // 所有課程共用同一登入主體。名稱和同步版號一併在 call 的 SQLite 交易內寫入。
  displayIdentity(identity) {
    return C.withDisplayNames(identity, this.store.setting("displayRevision"),
      sub => this.store.setting("displayName:" + hash(sub)));
  }
  accountProfile(identity) {
    return C.accountProfile(this.displayIdentity(identity));
  }
  dispatch(id, name, args, identity, origin) {
    // 先處理跨看板操作，再按指定看板核對資格。新增分支時要確認會走過適用的成員及角色檢查。
    if (!identity) fail("LOGIN_REQUIRED", "請先使用新北市教育帳號登入。");
    // 顯示名稱屬於這台主機上的帳號。改動 displayRevision 可令其他看板在內容未變時也刷新作者名稱。
    if (name === "setDisplayName") {
      const displayName = C.normalizeDisplayName(args[0]);
      const key = "displayName:" + hash(identity.sub);
      if ((this.store.setting(key) || "") !== displayName) {
        this.store.setSetting(key, displayName);
        this.store.setSetting("displayRevision", randomId());
      }
      return { displayName };
    }
    identity = this.displayIdentity(identity);
    if (name === "emptyBoardTrash" || name === "emptyPostTrash")
      return this.emptyTrash(id, name, args[0], identity);
    if (TRANSFER_CALLS.has(name))
      return this.teacherCourses.call(id, name, args, identity, origin);
    if (name === "createBlankBoard") {
      this.requireCreator(identity);
      return this.createBoard(null, identity, args[0], origin, false);
    }
    // 師生共用首頁：每個看板分別驗證角色，不因某處是教師而公開其他課程。
    // 查詢不依附預設看板，因此預設看板刪除後仍能列出其他參加的看板。
    if (name === "listMyBoards") {
      const entries = this.store
        .boards()
        .filter(
          (r) =>
            !r.meta.purged && r.meta.status !== "preparing" &&
            (C.isTeacher(r.data, identity) ||
              (r.meta.status === "ready" &&
                C.memberOf(r.data, identity)?.status === "active")),
        );
      const items = entries.map((r) => this.card(r, identity, origin));
      return {
        identity: C.accountProfile(identity),
        homeUrl: this.url(origin, "", "home"),
        canCreate: this.canCreate(identity),
        sourceBoardId: items.find((b) => b.canManage)?.id ?? "",
        boards: items.filter((b) => !b.deleted),
        deletedBoards: items.filter((b) => b.deleted && b.canManage),
      };
    }
    // 卡片背景依目標看板的成員資格讀取，不公開本機實體路徑。
    if (name === "getBoardCardBackground") {
      const target = this.entry(args[0]);
      C.requireMember(target.data, identity);
      const asset = C.backgroundAsset(target.data);
      if (!asset || asset.id !== args[1]) fail("NOT_FOUND", "背景已變更");
      return this.background(asset);
    }
    // 課程資格存於 SQLite，以 Google sub 識別身分；不依賴分頁記憶或保存班級代碼。
    // 只回傳此帳號仍可進入的課程摘要，刪除／準備中看板與已移除學生一律排除。
    if (name === "listJoinedBoards") {
      return {
        boards: this.store
          .boards()
          .filter(
            (r) =>
              r.meta.status === "ready" &&
              C.memberOf(r.data, identity)?.status === "active",
          )
          .map((r) => ({
            id: r.id,
            title: r.data.title,
            url: this.url(origin, r.id),
          })),
      };
    }
    // 一般主入口尚未選定課程：只用正確代碼尋找可加入的看板，不能公開課程清單。
    // 特定看板網址仍使用 joinClass，不能拿另一門課的代碼默默切換課程。
    if (name === "joinByCode") {
      if (id) fail("INVALID_INPUT", "請由 MyPad 主入口使用代碼選擇課程。");
      const code = validClassCode(args[0]),
        target =
          code &&
          this.store
            .boards()
            .find((r) => r.meta.status === "ready" && r.meta.joinCode === code);
      if (!this.verifyJoinCode(target, args[0], identity))
        return { joinError: true };
      if (C.joinBoard(target.data, identity, now()))
        this.store.saveBoard(target);
      return {
        saved: true,
        boardId: target.id,
        url: this.url(origin, target.id),
      };
    }
    const row = this.entry(
        id,
        [
          "listBoards",
          "deleteBoard",
          "restoreBoard",
          "createBlankBoard",
          "getBoard",
        ].includes(name),
      ),
      b = row.data,
      input = args[0];
    if (name === "getBoard" && row.meta.status === "deleted")
      return {
        deleted: true,
        role: C.isTeacher(b, identity) ? "teacher" : "student",
        version: 0,
        title: "看板已刪除",
        posts: [],
        sections: [],
      };
    if (name === "aiAssistant") {
      C.requireTeacher(b, identity);
      if (input?.action === "generate") return true;
      const version = b.version;
      const endpoint = new URL("/api/ai", origin);
      endpoint.hostname = "127.0.0.1";
      const result = C.teacherAi(b, identity, input, {
        id: row.id, endpoint: endpoint.href, hash, random: randomId,
        // 具效期的授權和登入紀錄一樣，不可隨完整備份還原到其他電腦。
        get: (k) => this.store.record("ai-grant", k),
        set: (k, v) => v
          ? this.store.put("ai-grant", k, v, v.expires - Date.now())
          : this.store.remove("ai-grant", k),
      });
      if (version !== b.version) this.store.saveBoard(row);
      return result;
    }
    const save = () => this.store.saveBoard(row),
      view = () => this.view(row, identity);
    // 先檢查成員資格與貼文可見性，再允許 HTTP 層讀取公開預覽。
    // URL 必須存在於這篇已保存貼文；不能把此 API 當任意代理。
    if (name === "getLinkPreview") {
      C.requireMember(b, identity);
      const post = b.posts.find((p) => p.id === args[0]);
      if (
        !post ||
        !C.canReadPost(b, identity, post) ||
        !hasPreviewLink(post, args[1], args[2])
      )
        fail("FORBIDDEN", "目前無法預覽這個貼文連結。");
      return args[1];
    }
    if (name === "listBoards") {
      const entries = this.store
        .boards()
        .filter(
          (r) => !r.meta.purged && r.meta.status !== "preparing" && C.isTeacher(r.data, identity),
        );
      if (!entries.length) fail("FORBIDDEN", "只有教師可以查看我的看板。");
      const items = entries.map((r) => this.card(r, identity, origin));
      return {
        identity: C.accountProfile(identity),
        homeUrl: this.url(origin, "", "home"),
        currentId: id,
        boards: items.filter((r) => !r.deleted),
        deletedBoards: items.filter((r) => r.deleted),
      };
    }
    // 透過同一個身分認證與 SQLite 交易，衝突時不覆蓋另一台電腦已寫入的筆跡。
    if (name === "saveWallInk") {
      const result = C.saveWallInk(b,identity,input);
      if (result.saved) save();
      return result;
    }
    if (name === "getBoard" || name === "getStudentBoard") {
      if (name === "getStudentBoard") C.requireStudentPreview(b, identity);
      else C.requireMember(b, identity);
      this.store.profile(identity);
      if(name==='getBoard' && !C.isTeacher(b,identity)){
        const key=row.id+':'+identity.sub;
        if(Date.now()-(this.store.record('lesson-live',key)||0)>30000)
          this.store.put('lesson-live',key,Date.now(),120000);
      }
      if (C.boardUnchanged(b, input, identity.displayNames?.revision))
        return {
          notModified: true,
          version: b.version,
          serverNow: now(),
          ...(name === "getBoard" && C.isTeacher(b, identity)
            ? {
                joinCode: row.meta.joinCode,
                joinCodeRevision: row.meta.joinRevision || 1,
              }
            : {}),
        };
      return this.view(row, identity, name === "getStudentBoard");
    }
    if (name === "joinClass") {
      if (
        !C.isTeacher(b, identity) &&
        !this.verifyJoinCode(row, input, identity)
      )
        return { joinError: true };
      if (C.joinBoard(b, identity, now())) save();
      return true;
    }
    if (["createBlankBoard", "copyBoard"].includes(name))
      return this.createBoard(
        row,
        identity,
        input,
        origin,
        name === "copyBoard",
      );
    if (name === "deleteBoard" || name === "restoreBoard") {
      const target = this.entry(input?.boardId, true);
      if (target.meta.purged) fail("NOT_FOUND", "看板已永久刪除。");
      C.requireTeacher(target.data, identity);
      inputId(input?.operationId);
      const deleted = name === "deleteBoard",
        sig = hash(JSON.stringify([input, deleted])),
        prior = this.store.record("management", input.operationId);
      if (prior) {
        if (prior.sig !== sig) fail("OPERATION_CONFLICT", "重試內容不同");
        if ((target.meta.status === "deleted") !== deleted)
          fail("BOARD_STATE_CONFLICT", "看板狀態已變更");
        return prior.result;
      }
      if (
        input.baseRevision !== target.meta.revision ||
        input.expectedTitle !== target.data.title ||
        (target.meta.status === "deleted") === deleted
      )
        fail("BOARD_STATE_CONFLICT", "看板狀態已變更，請重新開啟清單確認。");
      target.meta.status = deleted ? "deleted" : "ready";
      target.meta.revision++;
      this.store.saveBoard(target);
      const result = {
        saved: true,
        boardId: target.id,
        deleted,
        revision: target.meta.revision,
      };
      this.store.put("management", input.operationId, { sig, result });
      return result;
    }
    if(name===mediaStream) return this.readAsset(row,identity,name,args);
    if(name==='manageBoardStorage') {
      const result=C.manageStorage(b,identity,input);
      if(input?.remove)this.store.saveBoard(row);
      return result;
    }
    if (name === "getShareInfo") {
      C.requireMember(b, identity);
      if (this.school?.origin) return { url: this.school.invite(this.url(this.school.origin, id)) };
      return { url: this.url(this.store.setting("shareOrigin") || origin, id) };
    }
    if (name === "getEmbedBoard") {
      C.requireMember(b, identity);
      return C.shareSnapshot(view());
    }
    if (name === "exportBoard") {
      C.requireTeacher(b, identity);
      return JSON.stringify(b, null, 2);
    }
    if (name === "exportCourse")
      return JSON.stringify(C.courseSnapshot(b, identity));
    if (name === "getCoTeachers") return this.roster(row, identity);
    if (name === "getActivitySchedules")
      return C.activityScheduleState(b, identity);
    if (name === "getPeerReviews") return C.peerReviewState(b, identity);
    if (name === "getStudentPeerReviews")
      return C.studentPeerReviewState(b, identity);
    if (name === "getStudentGroups") return C.groupRoster(b, identity);
    if (name === "learningAssessment") {
      const before=b.version;
      const result=C.learning(b,identity,input);
      if (before!==b.version) save();
      return result;
    }
    if (name === "lessonControl") {
      C.requireMember(b,identity);
      const online=new Set();
      if(input?.action==='read' && C.isTeacher(b,identity))
        for(const m of b.members) if(this.store.record('lesson-live',row.id+':'+m.sub)) online.add(m.sub);
      const version=b.version, result=C.lessonControl(b,identity,input,online);
      if(version!==b.version) save();
      return result;
    }
    if (name === "getParticipation") return C.getParticipation(b, identity);
    if (name === "getLotteryState") return C.getLotteryState(b, identity);
    // 同一白板有兩個讀取入口。教師切換唯讀預覽時，不可用教師本人的管理權限組裝結果。
    if (name === "getStickyBoard" || name === "getStudentStickyBoard")
      return C.publicStickyBoard(
        b,
        identity,
        input,
        name === "getStudentStickyBoard",
      );
    if (name === "getWordCloud" || name === "getStudentWordCloud") {
      const a =
        name === "getWordCloud"
          ? C.publicWordCloud(b, identity, input)
          : C.publicStudentWordCloud(b, identity, input);
      return args[1] === a.revision
        ? {
            notModified: true,
            revision: a.revision,
            serverNow: a.serverNow,
            timeWindow: a.timeWindow,
            open: a.open,
            activityOpen: a.activityOpen,
            enabled: a.enabled,
          }
        : a;
    }
    if (
      [
        "createWordCloud",
        "submitWordCloud",
        "queueWordCloud",
        "setWordCloudOpen",
        "updateWordCloudTitle",
        "clearWordCloudResults",
      ].includes(name)
    ) {
      const r = C[name === "queueWordCloud" ? "submitWordCloud" : name](
        b,
        identity,
        input,
        now(),
      );
      if (r.changed) save();
      return {
        saved: true,
        activity: C.publicWordCloud(b, identity, r.activity.id),
        version: b.version,
      };
    }
    if (name === "regenerateJoinCode") {
      C.requireTeacher(b, identity);
      inputId(input?.operationId);
      const signature = hash(JSON.stringify(input)),
        receipt = (row.meta.joinOperations || []).find(
          (x) => x.id === input.operationId,
        );
      if (receipt && receipt.signature !== signature)
        fail("OPERATION_CONFLICT", "操作資料不同");
      if (!receipt) {
        if (input.baseRevision !== (row.meta.joinRevision || 1))
          fail("JOIN_CODE_CONFLICT", "班級代碼已變更");
        row.meta.joinCode = this.joinCode();
        row.meta.joinRevision = (row.meta.joinRevision || 1) + 1;
        row.meta.joinOperations = [
          ...(row.meta.joinOperations || []),
          { id: input.operationId, signature },
        ].slice(-50);
        b.version++;
        save();
      }
      return {
        saved: true,
        code: row.meta.joinCode,
        revision: row.meta.joinRevision,
        joinCode: row.meta.joinCode,
        joinCodeRevision: row.meta.joinRevision,
        board: view(),
      };
    }
    if (name === "uploadAttachment" || name === "uploadBoardBackground") {
      const bytes = bytes64(
        input?.base64,
        name === "uploadBoardBackground"
          ? C.MAX_BACKGROUND_BYTES
          : 5 * 1024 * 1024,
      );
      return this.saveAsset(
        row,
        identity,
        input,
        bytes,
        name === "uploadBoardBackground"
          ? "background"
          : input.source === "camera"
            ? "camera"
            : "upload",
      );
    }
    if (name === "beginAttachmentUpload")
      return this.beginUpload(row, identity, input);
    if (name === "uploadAttachmentChunk")
      return this.uploadChunk(row, identity, input);
    if (
      name === "getAttachment" ||
      name === "getAttachmentChunk" ||
      name === "getCourseFile"
    )
      return this.readAsset(row, identity, name, args);
    if (name === "getBoardBackground") {
      C.requireMember(b, identity);
      const a = C.backgroundAsset(b);
      if (!a || a.id !== input) fail("NOT_FOUND", "背景已變更");
      return this.background(a);
    }
    if (name === "beginCourseImport")
      return this.beginImport(row, identity, input, origin);
    if (name === "uploadCourseFile")
      return this.courseFile(row, identity, args);
    if (name === "finishCourseImport")
      return this.finishImport(row, identity, input, origin);
    const ordinary = [
      "addSection",
      "manageSection",
      "setPostHighlight",
      "movePost",
      "setBoardSetting",
      "copyItem",
      "setPostLike",
      "setCommentLike",
      "addComment",
      "deleteComment",
      "restoreComment",
      "updateComment",
      "setBoardAppearance",
    ];
    if (ordinary.includes(name)) {
      const r = C[name](b, identity, input, now());
      if (r.changed) save();
      return {
        saved: true,
        board: view(),
        ...(name === "addSection"
          ? { section: r.section, version: b.version }
          : {}),
        ...(name === "copyItem" ? { result: r } : {}),
      };
    }
    if (name === "submitPost") {
      const r = C.submitPost(b, identity, input, now());
      if (r.changed) save();
      return {
        id: r.post.id,
        status: r.post.status,
        saved: true,
        version: b.version,
      };
    }
    if (["updatePost", "deletePost", "restorePost"].includes(name)) {
      const r = C[name](b, identity, input, now());
      if (r.changed) save();
      return {
        id: r.post.id,
        status: r.post.status,
        revision: C.postRevision(r.post),
        deleted: !!r.post.deletedAt,
        saved: true,
      };
    }
    if (name === "castVote") {
      const r = C.castVote(b, identity, input);
      if (r.changed) save();
      return {
        saved: true,
        postId: r.post.id,
        poll: C.publicPoll(r.post, identity),
        version: b.version,
      };
    }
    if (name === "moderatePost") {
      if (C.moderate(b, identity, ...args)) save();
      return true;
    }
    if (name === "lockBoard") {
      if (C.setLocked(b, identity, input)) save();
      return true;
    }
    if (name === "setModeration") {
      if (C.setModeration(b, identity, ...args)) save();
      return {
        saved: true,
        moderationRequired: C.requiresModeration(b),
        moderationRevision: C.moderationRevision(b),
      };
    }
    if (
      ["saveLotterySettings", "resetLotteryRound", "drawLottery"].includes(name)
    ) {
      const r = C[name](b, identity, input, now());
      if (r.changed) save();
      return {
        saved: true,
        state: C.getLotteryState(b, identity),
        result: r.result || null,
      };
    }
    // 共用規則在最新看板上套用單筆指令。相同請求重送可回傳現況，無須重寫整份資料。
    if (name === "saveStickyNote") {
      const r = C.mutateStickyNote(b, identity, input, now());
      if (r.changed) save();
      if (r.removed) return { saved: true, removed: true, postRevision: r.postRevision };
      return {
        saved: true,
        whiteboard: C.publicStickyBoard(b, identity, input.postId),
      };
    }
    if (name === "setCoTeacher") {
      C.requireTeacher(b, identity);
      let verifiedInput = input;
      if (input?.action === "add") {
        const profile =
          typeof input.sub === "string" &&
          this.store.setting("ntpcVerified:" + hash(input.sub));
        if (
          !profile?.affiliations?.some((a) => a.role === "教師") ||
          !b.members.some((m) => m.sub === input.sub && m.status === "active")
        )
          fail("INVALID_INPUT", "請選擇已以新北教育帳號加入課程的教師。");
        verifiedInput = {
          ...input,
          name: profile.name,
          email: profile.email || "",
        };
      }
      const r = C.changeCoTeacher(b, identity, verifiedInput, now());
      if (r.changed) save();
      return { saved: true, roster: this.roster(row, identity), board: view() };
    }
    if (name === "manageStudentGroups") {
      const r = C.manageGroups(b, identity, input);
      if (r.changed) save();
      return { saved: true, roster: C.groupRoster(b, identity), board: view() };
    }
    if (name === "setActivitySchedule") {
      const r = C.setActivitySchedule(b, identity, input);
      if (r.changed) save();
      return {
        saved: true,
        state: C.activityScheduleState(b, identity),
        board: view(),
      };
    }
    if (
      ["createPeerReview", "setPeerReviewOpen", "submitPeerReview"].includes(
        name,
      )
    ) {
      const r = C[name](b, identity, input, now());
      if (r.changed) save();
      return {
        saved: true,
        activityId: r.activityId || input.activityId,
        state: C.peerReviewState(b, identity),
        board: view(),
      };
    }
    fail("INVALID_INPUT", "不支援這個操作。");
  }
  createBoard(source, identity, raw, origin, copy) {
    // 空白看板和複製看板都會建立新識別。斷線後重試的同一筆建立操作不能產生第二間教室。
    if (copy && raw?.sourceBoardId !== undefined)
      source = this.entry(raw.sourceBoardId, true);
    if (copy) C.requireTeacher(source.data, identity);
    else source = { id: "", data: C.createBoard(identity, now()) };
    const input = C.boardCopyInput(copy ? raw : { ...raw, baseVersion: 1 });
    const sig = hash(JSON.stringify([copy, source.id, identity.sub, input])),
      prior = this.store.record("create-board", input.operationId);
    if (prior) {
      if (prior !== sig) fail("OPERATION_CONFLICT", "重試內容不同");
      return this.result(this.entry(input.operationId), origin);
    }
    if (this.store.board(input.operationId))
      fail(
        "OPERATION_CONFLICT",
        "看板識別碼已存在，請重新建立；原看板保留不變。",
      );
    const data = copy
      ? C.cloneTeachingBoard(source.data, identity, input, now())
      : C.createBlankTeachingBoard(source.data, identity, input, now());
    // 新建或複製的課程屬於實際建立者，不能沿用另一位授課教師的所有權。
    Object.assign(data, { ownerSub: identity.sub, ownerEmail: C.teacherEmail(identity), ownerName: identity.name || "", coTeachers: [] });
    for (const asset of data.assets || [])
      asset.fileId = this.store.copyFile(asset.fileId);
    const row = {
      id: input.operationId,
      data,
      meta: {
        status: "ready",
        revision: 1,
        joinCode: this.joinCode(),
        joinRevision: 1,
      },
    };
    this.store.saveBoard(row);
    this.store.put("create-board", row.id, sig);
    return this.result(row, origin);
  }
  background(asset) {
    const bytes = this.store.readFile(asset.fileId);
    C.validateBackground(asset, bytes);
    return { mime: asset.mime, base64: bytes.toString("base64") };
  }
  checkUpload(row, identity, source) {
    C.assertCanPost(row.data, identity);
    if (source === "background") C.requireTeacher(row.data, identity);
    else
      C.requireInteraction(row.data, source === "drive" ? "drive" : "uploads");
  }
  reserveAsset(row, identity, input, source, fingerprint) {
    // 上傳前先確認看板、對象及容量。附件尚未完整保存時，不能當成可發布的既有檔案。
    const b = row.data,
      meta = C.fileMetadata(input);
    this.checkUpload(row, identity, source);
    b.assets ??= [];
    const prior = b.assets.find((a) => a.id === meta.id);
    C.checkMedia(b,identity,meta,!prior);
    if (prior) {
      if (prior.ownerSub !== identity.sub || prior.fingerprint !== fingerprint)
        fail("FILE_CONFLICT", "檔案識別碼或內容不同");
      return prior;
    }
    const pending = b.assets.filter(
      (a) =>
        a.ownerSub === identity.sub && a.source !== "background" && !a.postId,
    );
    if (
      b.assets.length >= 2000 ||
      (source !== "background" &&
        (pending.length >= 20 ||
          pending.reduce((s, a) => s + a.size, 0) + meta.size > 1024 ** 3))
    )
      fail("FILE_LIMIT", "未發布附件最多 20 份、合計 1 GB。");
    const asset = {
      ...meta,
      fileId: randomId(),
      ownerSub: identity.sub,
      status: "uploading",
      source,
      fingerprint,
      createdAt: now(),
      ...(source === "background" ? { backgroundTeacher: true } : {}),
    };
    b.assets.push(asset);
    b.version++;
    return asset;
  }
  saveAsset(row, identity, input, bytes, source = "upload") {
    const meta = C.fileMetadata({ ...input, size: bytes.length });
    if (source === "background") C.validateBackground(meta, bytes);
    C.checkHeader(meta,bytes);
    const fingerprint = hash(JSON.stringify([meta, hash(bytes), source]));
    const asset = this.reserveAsset(row, identity, meta, source, fingerprint);
    if (asset.status !== "ready") {
      this.store.saveFile(bytes, asset.fileId);
      asset.status = "ready";
      row.data.version++;
      this.store.saveBoard(row);
    }
    return C.publicAsset(asset);
  }
  progress(a) {
    return {
      done: a.status === "ready",
      offset: a.status === "ready" ? a.size : a.offset || 0,
      size: a.size,
      asset: a.status === "ready" ? C.publicAsset(a) : null,
      chunkBytes: CHUNK,
    };
  }
  beginUpload(row, identity, input, source = "upload") {
    const meta = C.fileMetadata(input);
    if (!/^[a-f0-9]{32}$/.test(input?.md5 || ""))
      fail("INVALID_FILE", "缺少附件校驗碼");
    const fingerprint = hash(JSON.stringify([meta, input.md5, source]));
    const asset = this.reserveAsset(row, identity, meta, source, fingerprint);
    asset.checksum = input.md5;
    this.store.saveBoard(row);
    return this.progress(asset);
  }
  uploadChunk(row, identity, input) {
    // 進度以主機已確認的位元組為準。最後一段送達與索引提交可能分開失敗，復原邏輯在 Store.appendFile。
    const a = (row.data.assets || []).find((a) => a.id === input?.id);
    if (!a || a.ownerSub !== identity.sub)
      fail("FORBIDDEN", "無法寫入這份附件");
    this.checkUpload(row, identity, a.source);
    C.checkMedia(row.data,identity,a);
    if (a.status === "ready") return this.progress(a);
    if (
      !Number.isSafeInteger(input.offset) ||
      input.offset < 0 ||
      input.offset % 262144
    )
      fail("INVALID_FILE", "附件區塊位移不正確");
    const bytes = bytes64(input.base64, CHUNK);
    if (!input.offset) C.checkHeader(a,bytes);
    if (input.offset + bytes.length < a.size && bytes.length % 262144)
      fail("INVALID_FILE", "附件區塊大小不正確");
    const r = this.store.appendFile(
      a.fileId,
      input.offset,
      bytes,
      a.offset || 0,
      a.size,
      a.checksum,
    );
    a.offset = r.offset;
    if (r.done) {
      a.status = "ready";
      row.data.version++;
    }
    this.store.saveBoard(row);
    return this.progress(a);
  }
  readAsset(row, identity, name, args) {
    // 檔案 ID 只能定位檔案，不能證明請求者有權閱讀。先確認引用它的內容對目前身分可見。
    const b = row.data;
    C.requireMember(b, identity);
    let asset, offset;
    if (name === "getCourseFile") {
      C.requireTeacher(b, identity);
      asset = (b.assets || []).find((a) => a.id === args[0]);
      offset = args[1];
      if (
        asset &&
        C.backgroundAsset(b)?.id !== asset.id &&
        !b.posts.some(
          (p) =>
            !p.deletedAt &&
            (p.attachments || []).some((a) => a.id === asset.id),
        )
      )
        asset = null;
    } else {
      const p = b.posts.find((p) => p.id === args[0]);
      if (!p || !C.canReadPost(b, identity, p))
        fail("FORBIDDEN", "無法讀取這篇貼文");
      asset = (b.assets || []).find(
        (a) =>
          a.id === args[1] &&
          a.postId === p.id &&
          (p.attachments || []).some((x) => x.id === a.id),
      );
      offset = args[2];
    }
    if (!asset || asset.status !== "ready") fail("NOT_FOUND", "找不到附件");
    const meta = this.store.file(asset.fileId);
    if (!meta || meta.size !== asset.size)
      fail("INVALID_FILE", "附件資料不完整");
    C.readMedia(b,identity,asset,name===mediaStream);
    if(name===mediaStream) return {path:this.store.filePath(asset.fileId),type:C.mediaType(asset)};
    if (name === "getAttachment") {
      if (meta.size > 5 * 1024 * 1024)
        return {
          chunked: true,
          size: meta.size,
          mime: asset.mime,
          name: asset.name,
        };
      return {
        mime: asset.mime,
        name: asset.name,
        base64: this.store.readFile(asset.fileId).toString("base64"),
      };
    }
    if (
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset >= meta.size ||
      offset % CHUNK
    )
      fail("INVALID_FILE", "附件讀取範圍不正確");
    return {
      size: meta.size,
      offset,
      mime: asset.mime,
      name: asset.name,
      base64: this.store
        .readRange(asset.fileId, offset, CHUNK)
        .toString("base64"),
    };
  }
  beginImport(source, identity, input, origin) {
    // 先建立匯入中的看板。附件逐項完成前，不應讓其他人從「我的看板」看見半套教材。
    C.requireTeacher(source.data, identity);
    const manifest = C.validateCourse(input?.manifest),
      op = C.boardCopyInput({ ...input, baseVersion: 1 });
    const signature = hash(
        JSON.stringify([source.id, identity.sub, manifest, op.title]),
      ),
      existing = this.store.board(op.operationId);
    if (existing) {
      if (
        existing.meta.signature !== signature ||
        existing.meta.importer !== identity.sub
      )
        fail("OPERATION_CONFLICT", "匯入內容不同");
      if (existing.meta.status === "deleted")
        fail("BOARD_DELETED", "此匯入看板已刪除");
      return existing.meta.status === "ready"
        ? this.result(existing, origin)
        : { saved: false, boardId: existing.id };
    }
    const data = C.buildCourseBoard(
      manifest,
      source.data,
      identity,
      op.operationId,
      op.title,
      now(),
    );
    Object.assign(data, { ownerSub: identity.sub, ownerEmail: C.teacherEmail(identity), ownerName: identity.name || "", coTeachers: [] });
    for (const asset of data.assets) asset.fileId = randomId();
    const row = {
      id: op.operationId,
      data,
      meta: {
        status: "preparing",
        revision: 1,
        joinCode: this.joinCode(),
        joinRevision: 1,
        signature,
        importer: identity.sub,
        source: source.id,
      },
    };
    this.store.saveBoard(row);
    return { saved: false, boardId: row.id };
  }
  importEntry(source, identity, id) {
    C.requireTeacher(source.data, identity);
    const r = this.store.board(inputId(id));
    if (!r || r.meta.importer !== identity.sub || r.meta.source !== source.id)
      fail("FORBIDDEN", "只有開始匯入的教師可以接續");
    if (r.meta.status === "deleted") fail("BOARD_DELETED", "看板已刪除");
    return r;
  }
  courseFile(source, identity, [id, key, input]) {
    const row = this.importEntry(source, identity, id);
    if (row.meta.status !== "preparing")
      fail("COURSE_COMPLETE", "此課程已匯入完成");
    const a = row.data.assets.find((a) => a.courseKey === key);
    if (!a) fail("INVALID_FILE", "課程沒有這個附件");
    if (!input || a.status === "ready") return this.progress(a);
    if (!/^[a-f0-9]{32}$/.test(a.transferMd5 || ""))
      fail("INVALID_FILE", "附件校驗碼不正確");
    a.checksum = a.transferMd5;
    const bytes = bytes64(input.base64, CHUNK);
    if (
      !Number.isSafeInteger(input.offset) ||
      input.offset < 0 ||
      input.offset % CHUNK
    )
      fail("INVALID_FILE", "匯入區塊位移不正確");
    const r = this.store.appendFile(
      a.fileId,
      input.offset,
      bytes,
      a.offset || 0,
      a.size,
      a.checksum,
    );
    a.offset = r.offset;
    if (r.done) {
      if (a.source === "background")
        C.validateBackground(a, this.store.readFile(a.fileId));
      a.status = "ready";
    }
    this.store.saveBoard(row);
    return this.progress(a);
  }
  finishImport(source, identity, id, origin) {
    // 這裡是匯入結果對外可用的分界。新增教材欄位時要同時檢查清單驗證與收尾條件。
    const row = this.importEntry(source, identity, id);
    if (row.data.assets.some((a) => a.status !== "ready"))
      fail("COURSE_INCOMPLETE", "附件尚未全部保存");
    row.meta.status = "ready";
    this.store.saveBoard(row);
    return this.result(row, origin);
  }
}
