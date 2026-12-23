/** 教師 Drive 面板：只收取可顯示狀態／已存入本機的附件，瀏覽器不接觸 Google 權杖。 */
export function setupTeacherDrive({
  api,
  context,
  id,
  onIdentity,
  addAttachment,
}) {
  const $ = (name) => document.getElementById(name),
    dialog = $("teacherDriveDialog");
  let generation = 0,
    timer = null,
    pending = false,
    snapshot = null,
    loading = null,
    composer = false;
  let homeGeneration = 0;
  const message = (text) => {
    $("teacherDriveStatus").textContent = text;
  };
  function sync() {
    const { board, identity } = context();
    const teacher =
      !!identity &&
      board?.role === "teacher" &&
      !board.studentView &&
      !document.body.dataset.embed;
    $("teacherDriveButton").hidden = $("driveMaterialTool").hidden = !teacher;
  }
  function renderHomeSetup(r) {
    const show =
      !$("teacherHome").hidden && !$("homeTeacherDrive").hidden && !r.connected;
    $("homeDriveSetup").hidden = !show;
    $("homeDriveBackups").hidden =
      $("teacherHome").hidden || $("homeTeacherDrive").hidden || !r.connected;
    $("homeDriveAccount").textContent = r.account?.email || "";
    $("homeDriveHint").textContent = !r.canBackup
      ? "僅教學空間擁有者可匯入或匯出全部看板。"
      : !r.canRestore
        ? "請在安裝 MyPad 的教師電腦還原。"
        : "";
    $("homeDriveImport").disabled = !r.canRestore;
    $("homeDriveImport").title = r.canRestore
      ? ""
      : "請在安裝 MyPad 的教師電腦還原";
    $("homeDriveExport").disabled = !r.canBackup;
    $("homeDriveAuthorize").disabled = !r.available || !r.local;
    $("homeDriveSetupHint").textContent = !r.available
      ? "此安裝包尚未啟用教師 Drive，請資訊組或維護者提供更新。老師不必建立 Google Cloud 專案。"
      : !r.local
        ? "請在安裝 MyPad 的教師電腦完成一次 Google 授權；其他裝置仍可使用本機教材。"
        : "先在親師生平台登入並開通 Google 服務，再按一次授權。老師不需 Google Cloud 設定；之後沿用有效授權，匯出自動存入您的 Drive／MyPad。";
  }
  // 登入後主動呈現教師入口，但首次 Google 同意仍由本人點擊，避免瀏覽器阻擋彈出頁。
  // 已授權者不再被要求重授權；不在登入時自動上傳課程資料。
  async function syncHome(teacher) {
    const run = ++homeGeneration,
      token = context().token;
    $("homeDriveBackups").hidden = $("homeDriveSetup").hidden = true;
    if (!teacher || !token) return;
    try {
      const r = await api("getTeacherDrive", token);
      if (run !== homeGeneration || token !== context().token) return;
      renderHomeSetup(r);
    } catch {
      /* Google 連線不可阻止教師進入原課程。 */
    }
  }
  let listGeneration = 0,
    restoring = false;
  function closeChooser() {
    listGeneration++;
    $("teacherDriveChooser").hidden = true;
    $("teacherDriveImport").setAttribute("aria-expanded", "false");
    $("teacherDriveSelectedBackups").replaceChildren();
    $("teacherDriveBackupFiles").replaceChildren();
  }
  function syncBackupButtons(r) {
    const busy =
      pending ||
      restoring ||
      r.restore?.status === "running" ||
      r.backup?.status === "running";
    $("teacherDriveBackups").hidden = !r.connected || composer;
    $("teacherDriveBackup").disabled = !r.canBackup || busy;
    $("teacherDriveImport").disabled = $("teacherDriveChooser").disabled =
      !r.canRestore || busy;
    $("teacherDriveBackupHint").textContent = !r.canBackup
      ? "完整備份包含全部看板，僅限本機教學空間擁有者操作。單一課程請使用「教師課程 ZIP」。"
      : !r.canRestore
        ? "請在安裝 MyPad 的教師電腦開啟桌面程式，才能從 Drive 還原。"
        : "全部看板、貼文與附件會備份到雲端硬碟的 MyPad 資料夾。檔名依臺灣日期從 -1 開始編號，不覆寫舊檔。";
    $("teacherDriveRestoreStatus").textContent = r.restore?.message || "";
  }
  function backupRow(file) {
    const row = document.createElement("div"),
      label = document.createElement("span"),
      detail = document.createElement("small"),
      button = document.createElement("button");
    row.className = "teacher-drive-file";
    label.textContent = file.name;
    const date = new Date(file.createdTime);
    const time = Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleString("zh-TW", {
          timeZone: "Asia/Taipei",
          hour12: false,
        }) + "（臺灣） · ";
    detail.textContent = time + file.size.toLocaleString("zh-TW") + " 位元組";
    label.append(detail);
    button.type = "button";
    button.textContent = "匯入並檢查";
    button.onclick = async () => {
      if (restoring || !snapshot?.canRestore || !dialog.open) return;
      const token = context().token,
        epoch = generation;
      restoring = true;
      syncBackupButtons(snapshot);
      try {
        const result = await api("restoreTeacherDrive", token, {
          fileId: file.fileId,
          checksum: file.checksum,
        });
        if (epoch !== generation || token !== context().token) return;
        closeChooser();
        snapshot.restore = result;
      } catch (e) {
        if (epoch === generation) message(e.message || "無法匯入備份。");
      } finally {
        if (epoch === generation) {
          restoring = false;
          syncBackupButtons(snapshot);
          void refresh();
        }
      }
    };
    row.append(label, button);
    return row;
  }
  function showPickedBackup() {
    const selected = $("teacherDriveSelectedBackups");
    selected.replaceChildren();
    if (snapshot.pending?.backup)
      selected.append(
        "在 Google Drive 選取的 ZIP",
        backupRow(snapshot.pending.backup),
      );
  }
  async function showBackups(pageToken = "") {
    if (!snapshot?.canRestore) return;
    const run = ++listGeneration,
      token = context().token;
    const list = $("teacherDriveBackupFiles"),
      status = $("teacherDriveListStatus"),
      more = $("teacherDriveMore");
    if (!pageToken) {
      list.replaceChildren();
      showPickedBackup();
    }
    $("teacherDriveChooser").hidden = false;
    $("teacherDriveImport").setAttribute("aria-expanded", "true");
    more.hidden = true;
    status.textContent = "正在讀取 Google Drive 備份…";
    try {
      const result = await api("listTeacherDriveBackups", token, pageToken);
      if (run !== listGeneration || token !== context().token) return;
      for (const file of result.files) list.append(backupRow(file));
      more.hidden = !result.nextPageToken;
      more.onclick = () => showBackups(result.nextPageToken);
      status.textContent =
        list.childElementCount || result.nextPageToken
          ? "MyPad 備份（最新在前）"
          : "尚未找到 MyPad 自動備份。也可在 Google Drive 選取其他完整 ZIP。";
    } catch (e) {
      if (run === listGeneration)
        status.textContent = e.message || "讀取失敗，請重試。";
    }
  }
  $("teacherDriveImport").onclick = () =>
    $("teacherDriveChooser").hidden ? showBackups() : closeChooser();
  $("teacherDriveReload").onclick = () => showBackups();
  $("teacherDriveBackupPicker").onclick = () => authorize("backup");
  async function loadFiles(token, epoch) {
    const files = await api("listTeacherDriveSelection", token);
    if (epoch !== generation || context().token !== token) return;
    const list = $("teacherDriveFiles");
    list.replaceChildren();
    for (const file of files) {
      const row = document.createElement("div"),
        label = document.createElement("span"),
        button = document.createElement("button");
      row.className = "teacher-drive-file";
      label.textContent =
        file.name +
        (/^application\/vnd.google-apps\./.test(file.mime)
          ? "（匯入為 PDF）"
          : "");
      button.type = "button";
      button.textContent = "加入這篇貼文";
      button.disabled = !file.allowed || !composer;
      const attachmentId = id(); // 重試沿用同一識別碼，不產生重複附件。
      button.onclick = async () => {
        button.disabled = true;
        button.textContent = "正在匯入…";
        try {
          const asset = await api("importTeacherDriveMaterial", token, {
            id: attachmentId,
            fileId: file.fileId,
          });
          if (epoch !== generation || context().token !== token) return;
          addAttachment(asset);
          button.textContent = "已加入";
          message("教材已保存到老師電腦；返回貼文後按「發布」。");
        } catch (e) {
          if (epoch === generation) {
            button.disabled = false;
            button.textContent = "重試匯入";
            message(e.message || "匯入未完成");
          }
        }
      };
      row.append(label, button);
      list.append(row);
    }
  }
  async function refresh(files = false) {
    // 目前帳號、備份清單和按鈕必須對應同一次授權。等待期間若關閉對話框或切換使用者，就丟棄舊結果。
    if (loading === generation || !dialog.open) return;
    const token = context().token,
      epoch = generation;
    loading = epoch;
    try {
      const r = await api("getTeacherDrive", token);
      if (token !== context().token || epoch !== generation) return;
      const before = snapshot;
      snapshot = r;
      renderHomeSetup(r);
      $("teacherDriveAccount").textContent = r.account
        ? [r.account.name, r.account.email].filter(Boolean).join(" · ")
        : "尚未連接 Google Drive";
      $("teacherDriveConnect").textContent = r.connected
        ? "重新授權／更換 Drive 帳號"
        : "連接 Google Drive";
      $("teacherDriveConnect").disabled = $("teacherDrivePick").disabled =
        !r.available || !r.local || pending;
      $("teacherDriveDisconnect").hidden = !r.connected;
      if (!r.connected || before?.account?.email !== r.account?.email)
        closeChooser();
      syncBackupButtons(r);
      if (
        r.backup?.status === "done" &&
        before?.backup?.status === "running" &&
        !$("teacherDriveChooser").hidden
      )
        void showBackups();
      $("teacherDriveLocalHint").textContent = !r.available
        ? "此安裝包尚未內建 Drive 設定，請聯絡維護者更新。老師不需要填寫 JSON。"
        : !r.local
          ? "Google 授權請在安裝 MyPad 的老師電腦操作；學生可直接讀取已匯入的本機教材。"
          : r.connected
            ? "已保存這個 Google 帳號的授權，有效期間不用重新允許。"
            : "先登入親師生平台並開通 Google 服務，再按一次連接及允許。老師不需 Google Cloud 設定。";
      if (
        !$("teacherDriveChooser").hidden &&
        r.pending?.backup?.fileId !== before?.pending?.backup?.fileId
      )
        showPickedBackup();
      if (r.pending?.status === "error" && before?.pending?.status !== "error")
        message(r.pending.message);
      if (
        before &&
        r.pending?.status === "done" &&
        before.pending?.status !== "done"
      ) {
        message(r.pending.message);
        files = true;
      }
      $("teacherDriveBackupStatus").textContent = r.backup?.message || "";
      const link = $("teacherDriveBackupLink");
      link.hidden = r.backup?.status !== "done";
      if (!link.hidden) link.href = r.backup.url;
      const folderLink = $("teacherDriveFolderLink");
      folderLink.hidden = r.backup?.status !== "done" || !r.backup?.folder?.url;
      if (!folderLink.hidden) {
        folderLink.href = r.backup.folder.url;
        folderLink.textContent = "開啟 " + r.backup.folder.name + " 資料夾 ↗";
      }
      if (
        r.connected !== before?.connected ||
        r.account?.email !== before?.account?.email
      ) {
        const session = await api("resumeLogin", token);
        if (session && epoch === generation && token === context().token)
          onIdentity(session.identity);
      }
      if (epoch !== generation || token !== context().token) return;
      if (
        files &&
        r.connected &&
        r.selected.length &&
        (composer || (before && !r.pending?.backup))
      )
        await loadFiles(token, epoch);
      else if (!r.connected || !r.selected.length)
        $("teacherDriveFiles").replaceChildren();
      return r;
    } catch (e) {
      if (epoch === generation) message(e.message || "無法取得 Drive 狀態");
    } finally {
      if (loading === epoch) loading = null;
      if (epoch === generation && dialog.open) {
        clearTimeout(timer);
        timer = setTimeout(refresh, 1800);
      }
    }
  }
  async function authorize(pick, switchAccount = false) {
    // 授權回來後仍要辨別使用者原先要備份或匯入。切換帳號時也要保留這次的操作目的。
    const token = context().token,
      epoch = generation;
    // 在點擊事件中先開分頁，避免等待 RPC 之後被 Chrome 阻擋；只有 Google 官方網址可導向。
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      message("請允許這個 MyPad 網站開啟彈出分頁，再按一次授權。");
      return;
    }
    popup.opener = null;
    pending = true;
    try {
      const result = await api(
        "beginTeacherDrive",
        token,
        pick === "backup"
          ? "backup"
          : pick
            ? "pick"
            : switchAccount
              ? "switch"
              : "connect",
      );
      if (epoch !== generation || token !== context().token) {
        popup.close();
        return;
      }
      const url = new URL(result.url);
      if (
        url.origin !== "https://accounts.google.com" ||
        url.pathname !== "/o/oauth2/v2/auth"
      )
        throw Error("授權網址不正確。");
      popup.location.replace(url.href);
      message(
        "請在 Google 分頁完成授權" +
          (pick === "backup" ? "並選取備份 ZIP" : pick ? "並選取教材" : "") +
          "，再回到這個面板。",
      );
    } catch (e) {
      popup.close();
      message(e.message || "無法開始授權");
    } finally {
      pending = false;
      await refresh();
    }
  }
  function open(fromComposer = false) {
    generation++;
    clearTimeout(timer);
    snapshot = null;
    restoring = false;
    composer = fromComposer;
    closeChooser();
    $("teacherDriveBackups").hidden = true;
    $("teacherDriveAccount").textContent = "正在讀取帳號…";
    $("teacherDriveLocalHint").textContent = "";
    $("teacherDriveDisconnect").hidden = true;
    $("teacherDriveConnect").disabled = true;
    $("functionDrawer").close();
    $("teacherDriveFiles").replaceChildren();
    message("");
    $("teacherDriveImportHint").textContent = composer
      ? "在 Google 選取教材後，按「加入這篇貼文」。Google 文件、試算表及簡報會匯入 PDF 副本。"
      : "要匯入教材，請開啟新增／編輯貼文，再按「Drive 教材」。";
    dialog.showModal();
    return refresh(true);
  }
  async function homeAction(button) {
    const email = $("homeDriveAccount").textContent;
    const opening = open(),
      epoch = generation;
    const current = await opening;
    if (epoch !== generation || !current || !dialog.open) return;
    if (!current.connected || current.account.email !== email) {
      message("連接的帳號已變更，請確認後重新操作。");
      return;
    }
    if (button === "teacherDriveBackup") $("teacherHostPrefix").value = $("homeHostPrefix").value;
    $(button).click();
  }
  $("homeDriveImport").onclick = () => homeAction("teacherDriveImport");
  $("homeDriveExport").onclick = () => homeAction("teacherDriveBackup");
  $("teacherDriveConnect").onclick = () =>
    authorize(false, !!snapshot?.connected);
  $("homeDriveAuthorize").onclick = () => {
    open(false);
    void authorize(false);
  };
  $("teacherDrivePick").onclick = () => authorize(true);
  $("teacherDriveButton").onclick = $("homeTeacherDrive").onclick = () =>
    open(false);
  $("driveMaterialTool").onclick = () => open(true);
  $("teacherDriveRefresh").onclick = () => refresh(true);
  $("teacherDriveClose").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    closeChooser();
    generation++;
    clearTimeout(timer);
  });
  $("teacherDriveDisconnect").onclick = async () => {
    try {
      await api("disconnectTeacherDrive", context().token);
      message("已移除本機 Drive 連接；原本機教材與雲端檔案保留。");
      await refresh();
    } catch (e) {
      message(e.message);
    }
  };
  $("teacherDriveBackup").onclick = async () => {
    // 使用者從面板主動點擊才上傳；不會在登入、連接或背景輪詢時自動傳送課程資料。
    const token = context().token;
    const epoch = generation;
    $("teacherDriveBackup").disabled = true;
    try {
      const result = await api("backupTeacherDrive", token, id(), $("teacherHostPrefix").value);
      if (epoch !== generation || token !== context().token) return;
      snapshot.backup = result;
      syncBackupButtons(snapshot);
      await refresh();
    } catch (e) {
      if (epoch !== generation) return;
      message(e.message);
      $("teacherDriveBackup").disabled = false;
    }
  };
  return {
    sync,
    syncHome,
    reset() {
      generation++;
      homeGeneration++;
      $("homeDriveBackups").hidden = $("homeDriveSetup").hidden = true;
      clearTimeout(timer);
      dialog.close();
      snapshot = null;
      sync();
    },
  };
}
