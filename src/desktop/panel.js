/* 原生視窗只提供受限 IPC；不收取密碼、Google JSON 或 Firebase 設定。 */
const $ = (id) => document.getElementById(id);
let state;
const drivePanel = window.desktop.driveStatus
  ? setupDesktopDrive($, window.desktop, openTeachingSpace, () => tell(""))
  : null;
let updateSequence = -1, updateActionPending = false;
function tell(message, error = false) {
  $("message").textContent = message;
  $("message").classList.toggle("error", error);
}
function selectPanel(id) {
  document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== id));
  drivePanel?.select(id === "storage");
  document
    .querySelectorAll("[data-panel]")
    .forEach((b) => b.classList.toggle("selected", b.dataset.panel === id));
}
async function run(button, fn) {
  button.disabled = true;
  try {
    await fn();
  } catch (e) {
    tell((e.message || "操作未完成").replace(/^Error invoking remote method '[^']+': Error: /, ''), true);
  } finally {
    button.disabled = false;
  }
}
let schoolPoll;
function showSchool(s) {
  if (!s) return;
  clearTimeout(schoolPoll);
  const valid = !!s.origin;
  $("schoolStatus").textContent = (s.notice || "使用原 IP 模式。") +
    (valid ? " 憑證有效至 " + new Date(s.expiry).toLocaleDateString("zh-TW") + "。重開後請掃新碼。" : "");
  $("schoolEnable").textContent = s.enabled ? "重新檢查" : "啟用專屬網址";
  $("schoolEnable").disabled = s.busy;
  $("copyShare").disabled = s.enabled && !valid;
  $("schoolOff").hidden = !s.enabled;
  $("schoolQR").hidden = !valid || !state.ready;
  if (valid && state.ready) $("schoolQR").src = s.qr;
  else $("schoolQR").removeAttribute("src");
  if (valid) {
    $("httpsStatus").textContent = "專屬網址已驗證，無須手動安裝憑證。";
    $("trustHttps").hidden = $("exportHttps").hidden = true;
    $("httpsFingerprint").textContent = s.fingerprint;
  }
  if (s.enabled || s.busy) schoolPoll = setTimeout(async () => {
    try {
      const fresh = (await window.desktop.state()).school;
      if (fresh?.origin !== s.origin || fresh?.notice !== s.notice || fresh?.busy !== s.busy || fresh?.expiry !== s.expiry) await reload();
      else showSchool(fresh);
    } catch { tell("請重新偵測校園網路。",true); }
  }, s.busy ? 2500 : 60000);
}
for (const [id, action] of [["schoolEnable","enable"],["schoolOff","off"],["schoolTerms","terms"]]) {
  $(id).onclick = async () => {
    await run($(id), () => window.desktop.school(action === "enable" && state.school?.enabled ? "retry" : action));
    await reload();
  };
}
async function reload() {
  state = await window.desktop.state();
  showUpdate(await window.desktop.updateState());
  $("version").textContent = (state.releaseLabel || "v" + state.version) + " · Windows 11";
  $("httpsStatus").textContent = state.https?.mode === 'external' ? '使用學校提供的 HTTPS 憑證，信任設定請洽資訊組。' : state.https?.trusted ? '目前 Windows 使用者已信任此 MyPad。' : '尚未信任此 MyPad，請先完成一次憑證確認。';
  $("httpsFingerprint").textContent = state.https?.fingerprint || '';
  $("trustHttps").hidden = $("exportHttps").hidden = state.https?.mode === 'external';
  $("teacherLabel").textContent = state.owner
    ? [state.owner.name, state.owner.email, state.owner.googleDriveAccount ? "Google Drive：" + state.owner.googleDriveAccount.email : "新北帳號登入"].filter(Boolean).join(" · ")
    : "首次使用，只需完成新北官方登入。";
  $("openBoard").textContent = state.ready
    ? "開啟我的看板 ↗"
    : "使用新北帳號建立教學空間 ↗";
  $("setupHint").textContent = state.migrationCandidates.some((x) => x.owner)
    ? "原教師尚未轉換，請先到「舊帳號轉換」核對身分。原課程仍完整保留。"
    : "教師與學生都使用新北市教育帳號，無需填寫應用程式設定。";
  $("updateDirectory").textContent = state.updateDirectory || '';
  $("boardCount").textContent = state.boards;
  $("dataDirectory").textContent = state.dataDirectory;
  showSchool(state.school);
  $("shareUrl").textContent = state.school?.enabled && !state.school?.origin ? "等待專屬網址驗證" : state.shareUrl;
  $("network").replaceChildren();
  for (const url of state.lanUrls.length ? state.lanUrls : [state.localUrl]) {
    const option = document.createElement("option");
    option.value = url;
    option.textContent =
      (state.networks.find((n) => n.url === url)?.name || "本機") + " · " + url;
    option.selected = url === (state.networkUrl || state.shareUrl);
    $("network").append(option);
  }
  $("networkHint").textContent = state.lanUrls.length
    ? "校園 Wi-Fi 須允許裝置互連；由資訊組確認 Windows 防火牆允許授課網段的 TCP 43120。"
    : "尚未偵測到校園網路；127.0.0.1 只供本機使用。";
  const selected = $("migrationAccount").value;
  $("migrationAccount").replaceChildren();
  for (const account of state.migrationCandidates) {
    const option = document.createElement("option");
    option.value = account.sub;
    option.textContent = [
      account.owner ? "原授課教師" : "課程成員",
      account.name,
      account.email,
    ]
      .filter(Boolean)
      .join(" · ");
    option.selected = account.sub === selected;
    $("migrationAccount").append(option);
  }
  $("openMigration").disabled = $("copyMigration").disabled =
    !state.migrationCandidates.length;
  $("migrationPending").replaceChildren();
  for (const item of state.migrationPending) {
    const row = document.createElement("article"),
      text = document.createElement("p"),
      yes = document.createElement("button"),
      no = document.createElement("button");
    const label = (x) =>
      [x?.name, x?.email, x?.school].filter(Boolean).join(" · ");
    text.textContent =
      "原帳號：" +
      label(item.previous) +
      " → 新北已驗證：" +
      label(item.verified);
    yes.textContent = "核對並轉換";
    no.textContent = "取消";
    no.className = "secondary";
    yes.onclick = () =>
      run(yes, async () => {
        const r = await window.desktop.confirmMigration(item.id);
        await reload();
        tell(
          r ? "已完成轉換，請本人重新登入。備份：" + r.backup : "已取消確認。",
        );
      });
    no.onclick = () =>
      run(no, async () => {
        await window.desktop.cancelMigration(item.id);
        await reload();
        tell("已取消轉換，原課程未變更。");
      });
    row.append(text, yes, no);
    $("migrationPending").append(row);
  }
  if (!state.migrationPending.length)
    $("migrationPending").textContent = "目前沒有待確認的新北身分。";
}
document.querySelectorAll("[data-panel]").forEach(
  (b) =>
    (b.onclick = () => {
      selectPanel(b.dataset.panel);
      reload().catch((e) => tell(e.message, true));
    }),
);
$("padSave").onclick = () => run($("padSave"), () => openTeachingSpace("save"));
$("padLoad").onclick = () => run($("padLoad"), () => openTeachingSpace("load"));
async function openTeachingSpace(vault) {
  // 教學空間與 Drive 共用入口。重新核對擁有者，避免沿用上次選取的課程成員。
  await reload();
  const owner = state.migrationCandidates.find((account) => account.owner);
  if (owner) {
    $("migrationAccount").value = owner.sub;
    selectPanel("migration");
    return;
  }
  const result = await window.desktop.setupNtpc(vault);
  if (result?.canceled) { selectPanel('https'); tell('請先完成 HTTPS 信任，再開始登入。'); return; }
  tell("已開啟瀏覽器，請完成新北本人驗證。");
}
$("openBoard").onclick = () => run($("openBoard"), openTeachingSpace);
$("openMigration").onclick = () =>
  run($("openMigration"), () =>
    window.desktop.openMigration($("migrationAccount").value),
  );
$("copyLoginDiagnostics").onclick = () =>
  run($("copyLoginDiagnostics"), async () => {
    await window.desktop.copyLoginDiagnostics();
    tell("已複製登入診斷，可貼給協助人員；不含密碼、登入代碼或課程內容。");
  });
$("copyMigration").onclick = () =>
  run($("copyMigration"), async () => {
    const r = await window.desktop.prepareMigration(
      $("migrationAccount").value,
    );
    await window.desktop.copy(r.url);
    tell("已複製 10 分鐘有效的本人驗證連結，請只交給原帳號本人。");
  });
$("help").onclick = () => window.desktop.openHelp();
$("trustHttps").onclick = () => run($("trustHttps"), async () => {
  const result = await window.desktop.trustHttps(); await reload();
  tell(result.trusted ? '已信任，可回到教學空間開啟看板。' : '已取消信任設定。');
});
$("exportHttps").onclick = () => run($("exportHttps"), async () => {
  const result = await window.desktop.exportHttps();
  if (result) tell('已匯出公開憑證：' + result.file + '；不含私鑰或課程資料。');
});
$("openData").onclick = () => window.desktop.openData();
$("network").onchange = () =>
  run($("network"), async () => {
    await window.desktop.chooseNetwork($("network").value);
    await reload();
    tell("分享與 QR 碼已使用選定網址。");
  });
for (const id of ["refreshNetwork", "refreshMigration"])
  $(id).onclick = () => run($(id), reload);
$("copyShare").onclick = async () => {
  await window.desktop.copy(state.shareUrl);
  tell("已複製學生連線網址。");
};
$("backup").onclick = () =>
  storageRun($("backup"), async () => {
    tell("正在建立並核對備份…");
    const result = await window.desktop.backup(document.getElementById("hostPrefix").value);
    tell(
      result
        ? `備份完成：${result.boards} 個看板、${result.posts} 篇貼文、${result.files} 份附件／背景。ZIP：${result.file}`
        : "已取消備份。",
    );
  });
async function storageRun(button, fn) {
  // 匯入、還原與備份共用資料目錄，同步鎖住本機和 Drive 入口。取消檔案選擇也會走 finally 恢復操作。
  drivePanel?.storageBusy(true);
  for (const id of ["backup", "restore", "restoreFolder"])
    $(id).disabled = true;
  try {
    await run(button, fn);
  } finally {
    for (const id of ["backup", "restore", "restoreFolder"])
      $(id).disabled = false;
    drivePanel?.storageBusy(false);
  }
}
window.desktop.onBackupProgress((message) => tell(message));
for (const id of ["restore", "restoreFolder"])
  $(id).onclick = () =>
    storageRun($(id), async () => {
      tell("請選擇完整備份，檢查通過後會顯示還原確認視窗…");
      await window.desktop[id]();
      tell("已取消還原，目前資料未變更。");
    });
reload().catch((e) => tell(e.message, true));
function showUpdate(value) {
  if (Number.isInteger(value.sequence)) {
    if (value.sequence < updateSequence) return;
    updateSequence = value.sequence;
  }
  $('updateStatus').textContent = value.message;
  const progress = $('updateProgress');
  progress.hidden = !['downloading', 'verifying', 'ready'].includes(value.phase);
  if (Number.isFinite(value.percent)) progress.value = value.percent;
  else progress.removeAttribute('value');
  $('downloadUpdate').hidden = value.phase !== 'available' && !(value.phase === 'error' && value.canRetry);
  $('downloadUpdate').textContent = value.phase === 'error' ? '重試下載' : '下載新版';
  $('installUpdate').hidden = value.phase !== 'ready';
  for (const name of ['checkUpdate', 'downloadUpdate', 'installUpdate']) $(name).disabled = updateActionPending || ['checking', 'downloading', 'verifying'].includes(value.phase);
}
window.desktop.onUpdateProgress(showUpdate);
for (const id of ['checkUpdate', 'downloadUpdate', 'installUpdate']) $(id).onclick = () => run($(id), async () => {
  updateActionPending = true;
  tell('');
  if (id === 'checkUpdate') $('updateStatus').textContent = '正在檢查正式更新…';
  if (id === 'downloadUpdate') $('updateStatus').textContent = '正在下載並校驗，可以繼續上課…';
  for (const name of ['checkUpdate', 'downloadUpdate', 'installUpdate']) $(name).disabled = true;
  try { const result = await window.desktop[id](); if (result?.canceled) tell('已保留課程連線，可稍後更新。'); }
  finally {
    updateActionPending = false;
    showUpdate(await window.desktop.updateState());
  }
});
$('updateFolder').onclick = () => run($('updateFolder'), () => window.desktop.updateFolder());
$('updateBackups').onclick = () => run($('updateBackups'), () => window.desktop.updateBackups());
window.addEventListener("focus", () => reload().catch(() => {}));
