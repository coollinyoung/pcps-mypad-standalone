/* 桌面唯讀顯示 Google 帳號與進度。授權網址、權杖與暫存檔只由主程序處理。 */
function setupDesktopDrive($, desktop, setupOwner, clearMessage) {
  let active = false,
    state,
    timer,
    sequence = 0,
    listRun = 0;
  let working = false,
    localBusy = false,
    notice = "";
  const chooser = $("driveChooser"),
    files = $("driveFiles");
  const waiting = (s) => ["waiting", "processing"].includes(s?.pending?.status);
  const errorText = (e) =>
    (e.message || "未完成，請重試。").replace(
      /^Error invoking remote method '[^']+': Error: /,
      "",
    );
  const say = (text, error = false) => {
    notice = text;
    $("driveStatus").textContent = text;
    $("driveStatus").classList.toggle("error", error);
  };
  function closeList() {
    listRun++;
    chooser.hidden = true;
    $("driveImport").setAttribute("aria-expanded", "false");
    files.replaceChildren();
    $("drivePicked").replaceChildren();
  }
  function controls() {
    const locked = working || localBusy || state?.busy;
    const disabled = locked || waiting(state) || !state?.available;
    $("driveCancel").disabled = working;
    $("driveAuthorize").disabled = $("driveFolder").disabled = disabled;
    $("driveImport").disabled =
      $("driveExport").disabled =
      chooser.disabled =
        disabled || !state?.email;
    for (const name of ["backup", "restore", "restoreFolder"])
      $(name).disabled = !!locked;
  }
  function render(next) {
    const old = state;
    state = next;
    const connected = !!next.email,
      pending = waiting(next);
    const changed = old?.email !== next.email;
    if (changed || !connected) closeList();
    if (changed || old?.failed) say("");
    $("driveSetup").hidden = !next.setup;
    $("driveSetup").textContent =
      next.setup === "migration" ? "前往舊帳號轉換" : "新北教師登入 ↗";
    $("driveBadge").textContent = pending
      ? "等待 Google 回應"
      : connected
        ? "已連接"
        : "尚未授權";
    $("driveBadge").classList.toggle("connected", connected && !pending);
    $("driveAccount").textContent = next.setup
      ? "請先完成新北教師登入或舊帳號轉換，再為這個教學空間授權。"
      : !next.available
        ? "此安裝包尚未啟用 Google Drive，請聯絡維護者。"
        : connected
          ? [next.ownerName, next.email].filter(Boolean).join(" · ")
          : "請使用要存放完整教材備份的 Google 帳號授權。";
    $("driveAuthorize").textContent = connected
      ? "重新授權 Google Drive ↗"
      : "授權 Google Drive ↗";
    $("driveAuthorize").className = connected ? "secondary" : "primary";
    $("driveAuthorize").hidden = pending;
    $("driveCancel").hidden = !pending;
    $("driveImport").hidden = $("driveExport").hidden = !connected;
    $("driveFolder").hidden = !next.backup?.hasFolder;
    if (pending)
      say("請在 Google 官方頁面完成操作。關閉該分頁後，也可以在這裡取消。");
    else if (
      next.restore?.status === "running" ||
      old?.restore?.status === "running"
    )
      say(next.restore?.message || "", next.restore?.status === "error");
    else if (
      next.backup?.status === "running" ||
      old?.backup?.status === "running"
    )
      say(next.backup?.message || "", next.backup?.status === "error");
    else if (
      next.pending &&
      (waiting(old) || next.pending.status !== old?.pending?.status)
    )
      say(next.pending.message, next.pending.status === "error");
    else if (waiting(old)) say("已停止等待授權。");
    else if (!notice && (next.restore || next.backup)) {
      const job = next.restore || next.backup;
      say(job.message, job.status === "error");
    }
    if (
      !chooser.hidden &&
      old?.pending?.backup?.fileId !== next.pending?.backup?.fileId
    )
      showPicked();
    if (
      !chooser.hidden &&
      next.backup?.status === "done" &&
      old?.backup?.status === "running"
    )
      void list();
    controls();
  }
  async function refresh() {
    if (!active || working) return;
    const id = ++sequence;
    clearTimeout(timer);
    try {
      const next = await desktop.driveStatus();
      if (id === sequence) render(next);
    } catch (e) {
      if (id === sequence) {
        render({ available: false, failed: true });
        $("driveBadge").textContent = "讀取失敗";
        $("driveAccount").textContent = "正在重新取得 Google Drive 連接狀態。";
        say(errorText(e), true);
      }
    } finally {
      if (id === sequence && active)
        timer = window.setTimeout(
          refresh,
          state?.busy || waiting(state) ? 900 : 2500,
        );
    }
  }
  async function action(fn) {
    if (working || !state) return;
    clearTimeout(timer);
    sequence++;
    working = true;
    clearMessage();
    say("");
    controls();
    try {
      await fn(state.email);
    } catch (e) {
      say(errorText(e), true);
    } finally {
      working = false;
      controls();
      await refresh();
    }
  }
  function row(file) {
    const item = document.createElement("div"),
      label = document.createElement("div"),
      details = document.createElement("small"),
      button = document.createElement("button");
    item.className = "drive-file";
    label.textContent = file.name;
    const created = new Date(file.createdTime);
    const date = Number.isNaN(created.getTime())
      ? ""
      : created.toLocaleString("zh-TW", {
          timeZone: "Asia/Taipei",
          hour12: false,
        }) + "（臺灣） · ";
    details.textContent = date + file.size.toLocaleString("zh-TW") + " 位元組";
    label.append(details);
    button.className = "primary";
    button.textContent = "匯入並檢查";
    button.onclick = () =>
      action(async (email) => {
        say("正在核對備份…");
        await desktop.driveRestore(email, file.fileId, file.checksum);
        closeList();
        say("");
      });
    item.append(label, button);
    return item;
  }
  function showPicked() {
    const picked = state.pending?.backup;
    $("drivePicked").replaceChildren();
    if (picked) $("drivePicked").append("已選取的 ZIP", row(picked));
  }
  async function list(pageToken = "") {
    const id = ++listRun,
      label = $("driveListStatus"),
      more = $("driveMore");
    chooser.hidden = false;
    $("driveImport").setAttribute("aria-expanded", "true");
    if (!pageToken) {
      files.replaceChildren();
      showPicked();
    }
    more.hidden = true;
    label.textContent = "正在讀取 Google Drive 備份…";
    try {
      const result = await desktop.driveList(state.email, pageToken);
      if (id !== listRun) return;
      for (const file of result.files) files.append(row(file));
      label.textContent =
        files.childElementCount || result.nextPageToken
          ? "完整備份（最新在前）"
          : "沒有找到 MyPad 備份，您也可以在 Google Drive 選取其他完整 ZIP。";
      more.hidden = !result.nextPageToken;
      more.onclick = () => list(result.nextPageToken);
    } catch (e) {
      if (id === listRun) label.textContent = errorText(e);
    }
  }
  $("driveSetup").onclick = setupOwner;
  $("driveAuthorize").onclick = () =>
    action((email) => desktop.driveAuthorize(email));
  $("driveCancel").onclick = () => action(() => desktop.driveCancel());
  $("driveExport").onclick = () =>
    action((email) => desktop.driveBackup(email));
  $("driveImport").onclick = () => (chooser.hidden ? list() : closeList());
  $("driveReload").onclick = () => list();
  $("drivePick").onclick = () => action((email) => desktop.drivePick(email));
  $("driveFolder").onclick = () =>
    action((email) => desktop.driveFolder(email));
  window.addEventListener("focus", refresh);
  return {
    select(visible) {
      // 離開面板時讓舊輪詢失效並關閉清單。回來後重新讀取主機狀態，因為背景授權或備份可能已經完成。
      active = visible;
      clearTimeout(timer);
      sequence++;
      if (active) void refresh();
      else closeList();
    },
    storageBusy(busy) {
      localBusy = busy;
      controls();
      if (!busy) void refresh();
    },
  };
}
