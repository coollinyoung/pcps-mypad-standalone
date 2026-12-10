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
    $("homeDriveSetup").hidden = true;
    if (!teacher || !token) return;
    try {
      const r = await api("getTeacherDrive", token);
      if (run !== homeGeneration || token !== context().token) return;
      renderHomeSetup(r);
    } catch {
      /* Google 連線不可阻止教師進入原課程。 */
    }
  }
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
      $("teacherDriveBackup").hidden = !r.canBackup;
      $("teacherDriveBackup").disabled =
        !r.connected || r.backup?.status === "running" || pending;
      $("teacherDriveLocalHint").textContent = !r.available
        ? "此安裝包尚未內建 Drive 設定，請聯絡維護者更新。老師不需要填寫 JSON。"
        : !r.local
          ? "Google 授權請在安裝 MyPad 的老師電腦操作；學生可直接讀取已匯入的本機教材。"
          : r.connected
            ? "已保存這個 Google 帳號的授權；有效期間不用重新允許。匯出會存到此帳號的 MyPad 資料夾。"
            : "先登入親師生平台並開通 Google 服務，再按一次連接及允許。老師不需 Google Cloud 設定。";
      if (r.pending?.status === "error") message(r.pending.message);
      if (r.pending?.status === "done" && before?.pending?.status !== "done") {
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
      if (files && r.connected && r.selected.length)
        await loadFiles(token, epoch);
      else if (!r.connected) $("teacherDriveFiles").replaceChildren();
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
        pick ? "pick" : switchAccount ? "switch" : "connect",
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
          (pick ? "並選取教材" : "") +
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
    composer = fromComposer;
    $("functionDrawer").close();
    $("teacherDriveFiles").replaceChildren();
    message("");
    $("teacherDriveImportHint").textContent = composer
      ? "在 Google 選取教材後，按「加入這篇貼文」。Google 文件、試算表及簡報會匯入 PDF 副本。"
      : "要匯入教材，請開啟新增／編輯貼文，再按「Drive 教材」。";
    dialog.showModal();
    void refresh(true);
  }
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
    $("teacherDriveBackup").disabled = true;
    try {
      await api("backupTeacherDrive", token, id());
      await refresh();
    } catch (e) {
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
      $("homeDriveSetup").hidden = true;
      clearTimeout(timer);
      dialog.close();
      snapshot = null;
      sync();
    },
  };
}
