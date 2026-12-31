import {archiveScope,archivePreview} from './course-archive.js';
/**
 * 【繁體中文註解版】課程下載與匯入進度介面
 * 整理快照、下載分塊、建立 ZIP，再以相同檔案及名稱續傳到新獨立看板。
 * 保存重試識別，不把教師密鑰放入分享包；下載前提醒檢查教材本身的個資。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { createCourseArchive, openCourseArchive, bytesToBase64 } from './course-archive.js';
import { CHUNK_BYTES, fileChecksum } from './transfer-client.js';
import { safeFilename } from './share-data.js';

/**
 * setupCourseSharing — 整理快照、下載分塊、建立 ZIP，再以相同檔案及名稱續傳到新獨立看板。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupCourseSharing({ api, context, id, store, handle }) {
  const $ = (id) => document.getElementById(id),
    dialog = $('courseDialog');
  const launches = ['courseExportButton', 'courseImportButton', 'boardsImportCourse'].map($);
  let busy = false,
    epoch = 0,
    archive = null,
    downloadURL = null,
    selected = null;
  const allowed = () =>
    context().identity &&
    context().board?.role === 'teacher' &&
    !context().board.studentView &&
    !document.body.dataset.embed;
  const message = (s) => ($('courseStatus').textContent = s);
  const pendingKey = () =>
    'mypad:course-import:' +
    context().identity?.sub +
    ':' +
    (document.body.dataset.board || 'root');
  function revoke() {
    if (downloadURL) URL.revokeObjectURL(downloadURL);
    downloadURL = null;
    $('courseDownload').hidden = true;
  }
  function sync() {
    $('courseShareSection').hidden = !allowed();
    launches.forEach((b) => {
      b.hidden = !allowed();
      b.disabled = busy;
    });
    if (!allowed() && dialog.open) reset();
  }
  function controls(value) {
    busy = value;
    $('courseClose').disabled = value;
    $('courseFile').disabled = value;
    $('courseName').disabled = value;
    $('courseImportStart').disabled = value || !archive;
    $('courseExportStart').disabled = value;
    sync();
  }
  function open(mode) {
    if (!allowed() || busy) return;
    revoke();
    archive = null;
    $('courseSummary').textContent=archiveScope;
    selected = null;
    epoch++;
    $('courseFile').value = '';
    $('courseName').value = '';
    $('courseImportStart').disabled = true;
    $('courseOpen').hidden = true;
    $('courseSummary').textContent = archiveScope;
    $('courseImportOptions').hidden = mode !== 'import';
    $('courseExportOptions').hidden = mode !== 'export';
    $('courseTitle').textContent = mode === 'import' ? '匯入課程分享包' : '下載課程分享包';
    message('');
    $('shareDialog').close();
    $('boardsDialog').close();
    $('functionDrawer').close();
    dialog.showModal();
    $('courseClose').focus();
  }
  async function task(work) {
    if (busy || !allowed()) return;
    const run = ++epoch,
      token = context().token;
    const check = () => {
      if (run !== epoch || token !== context().token || !allowed())
        throw Error('身分已變更，操作已停止。');
    };
    controls(true);
    message('準備中…');
    try {
      await work(token, check);
      check();
    } catch (e) {
      if (run === epoch) {
        message(e.message || '操作未完成，請重試。');
        if (e.code === 'LOGIN_REQUIRED') handle(e);
      }
    } finally {
      if (run === epoch) controls(false);
    }
  }
  async function retry(work, check) {
    // 可能只有回覆遺失，不能把重試當新課程匯入。保留原工作識別，並在身分改變後停止接續。
    for (let n = 0; ; n++) {
      check();
      try {
        const r = await work();
        check();
        return r;
      } catch (e) {
        check();
        if (n >= 2 || !['BUSY', 'DRIVE_ERROR', 'UPLOAD_RETRY', 'SERVICE_ERROR'].includes(e.code))
          throw e;
        await new Promise((r) => setTimeout(r, 700 * (n + 1)));
      }
    }
  }
  $('courseExportStart').onclick = () =>
    task(async (token, check) => {
      revoke();
      const snapshot = JSON.parse(await api('exportCourse', token));
      check();
      const blob = await createCourseArchive(
        snapshot,
        async (assetId, offset) => {
          const r = await retry(() => api('getCourseFile', token, assetId, offset), check);
          if (r.offset !== offset) throw Error('附件讀取範圍不一致。');
          return Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
        },
        { check, progress: message },
      );
      check();
      downloadURL = URL.createObjectURL(blob);
      const a = $('courseDownload');
      a.href = downloadURL;
      a.download = safeFilename(snapshot.manifest.title) + '.mypad.zip';
      a.hidden = false;
      a.click();
      message(
        '分享包已準備好：' +
          snapshot.manifest.sections.length +
          ' 個欄位、' +
          snapshot.manifest.posts.length +
          ' 篇貼文、' +
          snapshot.manifest.files.length +
          ' 個檔案。沒有留言、按讚或班級名單。',
      );
    });
  $('courseFile').onchange = () => {
    archive = null;
    $('courseSummary').textContent=archiveScope;
    selected = $('courseFile').files?.[0];
    $('courseOpen').hidden = true;
    if (!selected) {
      controls(false);
      return;
    }
    task(async (token, check) => {
      archive = await openCourseArchive(selected, { check, progress: message });
      check();
      const m = archive.manifest;
      $('courseName').value = m.title;
      $('courseSummary').textContent =
        m.sections.length +
        ' 個欄位 · ' +
        m.posts.length +
        ' 篇貼文 · ' +
        m.files.length +
        ' 個附件／背景檔案';
      $('courseSummary').textContent += '。'+archivePreview(m)+archiveScope;
      message('檔案檢查完成。匯入會建立新看板與獨立本機附件。');
    });
  };
  $('courseImportStart').onclick = () => {
    if (!archive) return;
    task(async (token, check) => {
      const title = $('courseName').value.trim();
      if (!title || title.length > 120) throw Error('請填寫 1～120 字的新看板名稱。');
      const fingerprint = await fileChecksum(new Blob([JSON.stringify(archive.manifest)]), check),
        key = pendingKey();
      let pending;
      try {
        pending = JSON.parse(store.get(key) || 'null');
      } catch {}
      if (!pending || pending.fingerprint !== fingerprint || pending.title !== title) {
        pending = { operationId: id(), fingerprint, title };
        store.set(key, JSON.stringify(pending));
      }
      message('正在建立獨立看板…');
      let result = await retry(
        () =>
          api('beginCourseImport', token, {
            operationId: pending.operationId,
            title,
            manifest: archive.manifest,
          }),
        check,
      );
      if (!result.saved) {
        for (const [i, f] of archive.manifest.files.entries()) {
          check();
          const blob = archive.blobs.get(f.key);
          let state = await retry(
              () => api('uploadCourseFile', token, pending.operationId, f.key, null),
              check,
            ),
            stalls = 0;
          while (!state.done) {
            const offset = state.offset;
            if (!Number.isInteger(offset) || offset < 0 || offset >= f.size || offset % CHUNK_BYTES)
              throw Error('附件上傳進度不正確。');
            message(
              '匯入 ' +
                (i + 1) +
                ' / ' +
                archive.manifest.files.length +
                '：' +
                f.name +
                '（' +
                Math.floor((offset / f.size) * 100) +
                '%）',
            );
            const base64 = bytesToBase64(
              new Uint8Array(await blob.slice(offset, offset + CHUNK_BYTES).arrayBuffer()),
            );
            check();
            const next = await retry(
              () => api('uploadCourseFile', token, pending.operationId, f.key, { offset, base64 }),
              check,
            );
            if (!next.done && next.offset === offset) {
              if (++stalls > 3) throw Error('傳輸暫時沒有進展，請重新選擇同一個分享包接續。');
            } else stalls = 0;
            state = next;
          }
        }
        do {
          message('正在核對所有附件並完成看板…');
          result = await retry(() => api('finishCourseImport', token, pending.operationId), check);
        } while (!result.saved);
      }
      check();
      store.remove(key);
      archive = null;
      $('courseOpen').href = result.url;
      $('courseOpen').hidden = false;
      message(
        '已匯入「' +
          result.title +
          '」。' +
          result.sectionCount +
          ' 個欄位、' +
          result.postCount +
          ' 篇貼文；新班級代碼 ' +
          result.joinCode +
          '。原看板保持不變。',
      );
      $('courseOpen').focus();
    });
  };
  $('courseExportButton').onclick = () => open('export');
  $('courseImportButton').onclick = () => open('import');
  $('boardsImportCourse').onclick = () => open('import');
  $('courseClose').onclick = () => dialog.close();
  dialog.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener('close', () => {
    if (!busy) {
      epoch++;
      archive = null;
      selected = null;
      revoke();
    }
  });
  function reset() {
    epoch++;
    busy = false;
    archive = null;
    $('courseSummary').textContent=archiveScope;
    selected = null;
    revoke();
    dialog.close();
    controls(false);
    launches.forEach((b) => (b.hidden = true));
  }
  return { sync, reset };
}
