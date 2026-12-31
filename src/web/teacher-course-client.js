import {archiveScope,archivePreview} from './course-archive.js';
/** 教師完整課程 ZIP：匯出單一看板；匯入先驗證再續傳，完成前不顯示半套課程。 */
import {
  createCourseArchive,
  openCourseArchive,
  bytesToBase64,
} from "./course-archive.js";
import { validateTeacherCourse } from "./teacher-course.js";
import { fileChecksum, CHUNK_BYTES } from "./transfer-client.js";
import { safeFilename } from "./share-data.js";

export function setupTeacherCourse({
  api,
  context,
  id,
  store,
  onImported = () => {},
  handle,
}) {
  const $ = (id) => document.getElementById(id),
    dialog = $("teacherCourseDialog");
  let busy = false,
    epoch = 0,
    mode = "import",
    archive = null,
    download = null,
    refreshOnClose = false;
  const allowed = () =>
    !!context().identity &&
    !context().board?.studentView &&
    !document.body.dataset.embed &&
    (context().home?.authorized || context().board?.role === "teacher");
  const owns = () =>
    allowed() &&
    context().board?.isBoardOwner === true &&
    !context().home?.active;
  const key = () => "mypad:teacher-course:" + context().identity?.sub;
  const pending = () => {
    try {
      return JSON.parse(store.get(key()) || "null");
    } catch {
      return null;
    }
  };
  const message = (text) => {
    $("teacherCourseStatus").textContent = text;
  };
  const summary = (m) =>
    `${m.board.sections.length} 個欄位、${m.board.posts.length} 篇貼文、${m.board.members.length} 位成員、${m.files.length} 個附件／背景`;
  function revoke() {
    if (download) URL.revokeObjectURL(download);
    download = null;
    $("teacherCourseDownload").hidden = true;
  }
  function sync() {
    $("teacherCourseExport").hidden = !owns();
    $("teacherCourseImport").hidden = !allowed();
    $("homeImportTeacherCourse").hidden = !context().home?.authorized;
    if (!allowed() && dialog.open) reset();
  }
  function controls() {
    for (const n of [
      "teacherCourseClose",
      "teacherCourseFile",
      "teacherCourseName",
      "teacherCourseExportStart",
    ])
      $(n).disabled = busy;
    $("teacherCourseImportStart").disabled = busy || !archive;
    $("teacherCourseCancelPending").hidden = mode !== "import" || !pending();
    $("teacherCourseCancelPending").disabled = busy;
  }
  function open(next) {
    if (busy || !allowed() || (next === "export" && !owns())) return;
    epoch++;
    mode = next;
    archive = null;
    revoke();
    $("teacherCourseFile").value = "";
    $("teacherCourseName").value = "";
    $("teacherCourseSummary").textContent = archiveScope;
    $("teacherCourseOpen").hidden = true;
    $("teacherCourseExportOptions").hidden = mode !== "export";
    $("teacherCourseImportOptions").hidden = mode !== "import";
    $("teacherCourseTitle").textContent =
      mode === "export" ? "匯出我的完整課程 ZIP" : "匯入教師課程 ZIP";
    $("functionDrawer").close();
    message("");
    controls();
    dialog.showModal();
  }
  async function task(work) {
    // 匯入、匯出共用忙碌狀態。只有本輪操作可以復原按鈕，避免前一次的 finally 提早解除下一輪的鎖定。
    if (busy || !allowed()) return;
    const run = ++epoch,
      token = context().token;
    const check = () => {
      if (run !== epoch || token !== context().token || !allowed())
        throw Error("帳號已變更，操作已停止。");
    };
    busy = true;
    controls();
    message("準備中…");
    try {
      await work(token, check);
      check();
    } catch (e) {
      if (run === epoch) {
        message(e.message || "未完成，請重試。");
        if (e.code === "LOGIN_REQUIRED") handle(e);
      }
    } finally {
      if (run === epoch) {
        busy = false;
        controls();
      }
    }
  }
  $("teacherCourseExportStart").onclick = () =>
    task(async (token, check) => {
      if (!owns()) throw Error("只有看板擁有者可以匯出完整課程。");
      revoke();
      const snapshot = await api("exportTeacherCourse", token);
      check();
      const blob = await createCourseArchive(
        snapshot,
        async (assetId, offset) => {
          const r = await api(
            "getTeacherCourseFile",
            token,
            snapshot.exportId,
            assetId,
            offset,
          );
          check();
          if (r.offset !== offset) throw Error("附件讀取範圍不正確。");
          return Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
        },
        { check, progress: message, validate: validateTeacherCourse },
      );
      check();
      download = URL.createObjectURL(blob);
      const a = $("teacherCourseDownload");
      a.href = download;
      a.download =
        safeFilename(snapshot.manifest.title) + ".teacher-course.zip";
      a.hidden = false;
      a.click();
      message(
        "課程 ZIP 已準備好：" +
          summary(snapshot.manifest) +
          "。請保存到 MyPad 程式資料目錄以外。",
      );
    });
  $("teacherCourseFile").onchange = () => loadFile($("teacherCourseFile").files?.[0]);
  $("loadBoardBackup").addEventListener("board-file", e => {
    if (!allowed() || busy) return;
    open("import");
    $("teacherCourseTitle").textContent = "匯入看板備份";
    if (e.detail) loadFile(e.detail);
  });
  function loadFile(file) {
    archive = null;
    $("teacherCourseSummary").textContent = archiveScope;
    if (!file) {
      controls();
      return;
    }
    task(async (token, check) => {
      archive = await openCourseArchive(file, {
        check,
        progress: message,
        validate: validateTeacherCourse,
      });
      check();
      $("teacherCourseName").value = archive.manifest.title;
      $("teacherCourseSummary").textContent = summary(archive.manifest) + "。"+archivePreview(archive.manifest)+archiveScope;
      message(
        "ZIP 檢查完成。確認後建立您擁有的新看板；學生名單保留，協同教師管理權須重新授予。",
      );
    });
  };
  $("teacherCourseImportStart").onclick = () => {
    if (!archive) return;
    task(async (token, check) => {
      const title = $("teacherCourseName").value.trim();
      if (!title || title.length > 120)
        throw Error("請填寫 1～120 字的新看板名稱。");
      const fingerprint = await fileChecksum(
        new Blob([JSON.stringify(archive.manifest)]),
        check,
      );
      check();
      let job = pending();
      if (job && (job.fingerprint !== fingerprint || job.title !== title))
        throw Error(
          "有另一份未完成匯入，請選回同一個 ZIP 與名稱，或先取消未完成匯入。",
        );
      if (!job) {
        job = { operationId: id(), fingerprint, title };
        store.set(key(), JSON.stringify(job));
      }
      let result = await api("beginTeacherCourseImport", token, {
        operationId: job.operationId,
        title,
        manifest: archive.manifest,
      });
      check();
      if (!result.saved) {
        for (const [i, f] of archive.manifest.files.entries()) {
          let state = await api(
            "uploadTeacherCourseFile",
            token,
            job.operationId,
            f.key,
            null,
          );
          check();
          while (!state.done) {
            const offset = state.offset;
            if (
              !Number.isSafeInteger(offset) ||
              offset < 0 ||
              offset >= f.size ||
              offset % CHUNK_BYTES
            )
              throw Error("附件傳輸進度不正確。");
            message(
              `保存附件 ${i + 1}／${archive.manifest.files.length}：${f.name}`,
            );
            const bytes = new Uint8Array(
              await archive.blobs
                .get(f.key)
                .slice(offset, offset + CHUNK_BYTES)
                .arrayBuffer(),
            );
            check();
            const next = await api(
              "uploadTeacherCourseFile",
              token,
              job.operationId,
              f.key,
              { offset, base64: bytesToBase64(bytes) },
            );
            check();
            if (!next.done && next.offset <= offset)
              throw Error("傳輸沒有進展，請重新選擇同包接續匯入。");
            state = next;
          }
        }
        result = await api("finishTeacherCourseImport", token, job.operationId);
        check();
      }
      if (!result.saved) throw Error("尚未確認保存，請選回同包重試。");
      store.remove(key());
      archive = null;
      $("teacherCourseOpen").href = result.url;
      $("teacherCourseOpen").hidden = false;
      message(
        `「${result.title}」已保存。新班級代碼 ${result.joinCode}；目的電腦的其他課程保留。`,
      );
      refreshOnClose = true;
    });
  };
  $("teacherCourseCancelPending").onclick = () =>
    task(async (token, check) => {
      const job = pending();
      if (!job) return;
      await api("cancelTeacherCourseImport", token, job.operationId);
      check();
      store.remove(key());
      message("已取消未完成匯入，完成的課程不受影響。");
    });
  $("teacherCourseExport").onclick = () => open("export");
  $("teacherCourseImport").onclick = $("homeImportTeacherCourse").onclick =
    () => open("import");
  $("teacherCourseClose").onclick = () => dialog.close();
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener("close", () => {
    if (!busy) {
      epoch++;
      archive = null;
      revoke();
      if (refreshOnClose) {
        refreshOnClose = false;
        onImported();
      }
    }
  });
  function reset() {
    epoch++;
    busy = false;
    archive = null;
    refreshOnClose = false;
    revoke();
    dialog.close();
    controls();
  }
  return { sync, reset };
}
