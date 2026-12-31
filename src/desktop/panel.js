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
    loginControls();
  }
}
// 以單調時鐘累計整次啟動。背景視窗的計時回呼可能延遲，不能靠次數計秒。
const diagnosis = createStartupDiagnostics("板橋國小版", () => state?.version, text => window.desktop.copy(text));
let lastAttempt, previousAttempt;
let waitStart, waitTimer;
function updateWaitTime() {
  const seconds = Math.floor((window.performance.now() - waitStart) / 1000);
  $("waitTime").textContent = "已等待 " + seconds + " 秒";
}
function beginWait(elapsed = 0) {
  if (waitStart !== undefined) return;
  waitStart = window.performance.now() - elapsed;
  $("startup").dataset.phase = "working";
  $("waitTime").hidden = false;
  function tick() {
    updateWaitTime();
    waitTimer = setTimeout(tick, 1000);
  }
  tick();
}
function endWait(phase) {
  if (waitStart !== undefined) {
    clearTimeout(waitTimer);
    updateWaitTime();
    waitStart = undefined;
  }
  $("startup").dataset.phase = phase;
  $("cancelDNS").hidden = true;
}
let schoolPoll, switching = false, opening = false, enabling = false;
function loginControls() {
  const s = state?.school;
  if (!s) return;
  const busy = switching || opening || enabling || !!s.busy;
  const noNetwork = !state.networkUrl || !state.lanUrls.includes(state.networkUrl);
  $("network").disabled = busy || !state.lanUrls.length;
  $("refreshNetwork").disabled = busy;
  $("schoolEnable").disabled = busy || noNetwork;
  $("schoolOff").disabled = busy;
  $("openBoard").disabled = busy || (!s.origin && noNetwork);
  $("openBoard").textContent = busy && !s.origin ? "正在啟動看板…" :
    s.origin ? (state.ready ? "開啟我的看板 ↗" : "使用新北帳號建立教學空間 ↗") :
    (state.ready ? "啟動並開啟我的看板 ↗" : "啟動並登入 ↗");
}
$("cancelDNS").onclick = async () => {
  $("cancelDNS").hidden = true;
  await window.desktop.school("cancelDNS");
};
async function enableSchool() {
  if (enabling || state.school.busy) return false;
  const url = state.networkUrl;
  if (!url || !state.lanUrls.includes(url)) return false;
  enabling = true;
  previousAttempt = state.school.diagnostic?.attempt;
  diagnosis.start("adapter");
  loginControls();
  const status = $("schoolStatus");
  beginWait();
  status.textContent = state.school.switchHint || "正在核對實體網卡…";
  $("cancelDNS").hidden = !state.school.switchHint;
  try {
    clearTimeout(schoolPoll);
    schoolPoll = setTimeout(()=>reload().catch(()=>tell("請重新核對網卡。",true)), 600);
    const result = await window.desktop.school("enable", url);
    await reload();
    if (result?.canceled || state.school?.notice?.startsWith("已取消等待")) {
      diagnosis.show("waiting", "cancelled");
      status.textContent = "已取消等待，原教室與教材已保留。可直接重試。";
      return false;
    }
    const verified = result?.verified === true && state.networkUrl === url && !!state.school.origin;
    if (!verified && diagnosis.result === "running") diagnosis.fail();
    return verified;
  } catch (e) {
    try { await reload(); } catch { /* Keep the most recent stage. */ }
    if (diagnosis.result === "running") diagnosis.fail();
    status.textContent = (e.message || "啟用未完成，請重新偵測網路。").replace(/^Error invoking remote method '[^']+': Error: /, "");
    return false;
  } finally {
    enabling = false;
    endWait(state.school?.origin ? "ready" : diagnosis.result === "cancelled" ? "idle" : "error");
    loginControls();
  }
}
function showSchool(s) {
  if (!s) return;
  clearTimeout(schoolPoll);
  const valid = !!s.origin;
  const d = s.diagnostic;
  if (d && (!enabling || d.attempt !== previousAttempt)) {
    if (lastAttempt !== d.attempt) {
      lastAttempt = d.attempt;
      diagnosis.reset();
      if (!enabling) endWait("idle");
    }
    const result = d.result === "pending" && s.retryBrowser ? "delayed" : d.result;
    diagnosis.show(d.stage, result, d.elapsed);
    if (!s.busy && !enabling && Number.isFinite(d.elapsed)) {
      $("waitTime").hidden = false;
      $("waitTime").textContent = "已等待 " + Math.floor(d.elapsed / 1000) + " 秒";
    }
  } else if (!valid && !s.busy && !enabling && !state.lanUrls.length) {
    diagnosis.show("adapter", "failed");
  }
  if (s.busy) {
    if (waitStart === undefined && Number.isFinite(d?.elapsed)) beginWait(d.elapsed);
    else beginWait();
    $("startup").dataset.phase = s.waiting ? "waiting" : "working";
  } else if (!enabling) endWait(valid ? "ready" : diagnosis.result === "failed" ? "error" : "idle");
  $("cancelDNS").hidden = !s.waiting;
  $("browserHint").hidden = !s.retryBrowser;
  $("schoolStatus").textContent = !valid && !state.lanUrls.length
    ? (state.scanFailed ? "無法核對實體網卡，請按「重新偵測」。" : "沒有可用的公網或私有 IPv4。請連接實體 Wi-Fi 或有線網路後按「重新偵測」。")
    : s.notice || (valid ? "看板運作中" : enabling || s.busy ? "正在啟動看板…" : "等待啟動");
  $("schoolEnable").textContent = s.enabled && !s.reselect ? "重新檢查" : "啟動看板";
  loginControls();
  for (const id of ["copyShare","padSave","padLoad"]) if ($(id)) $(id).disabled = !valid;
  $("schoolOff").hidden = !s.enabled;
  $("schoolQR").hidden = !valid || !state.ready;
  if (valid && state.ready) $("schoolQR").src = s.qr;
  else $("schoolQR").removeAttribute("src");
  $("httpsStatus").textContent = valid ? "Let’s Encrypt 公開憑證已驗證" : "等待專屬網址驗證";
  $("httpsFingerprint").textContent = valid ? s.fingerprint : "尚無有效憑證";
  const pollSequence = reloadSequence;
  if (enabling || s.enabled || s.busy) schoolPoll = setTimeout(async () => {
    try {
      const fresh = (await window.desktop.state()).school;
      if (pollSequence !== reloadSequence) return;
      if (fresh?.diagnostic?.attempt !== s.diagnostic?.attempt || fresh?.origin !== s.origin || fresh?.notice !== s.notice || fresh?.busy !== s.busy || fresh?.expiry !== s.expiry) await reload();
      else showSchool(fresh);
    } catch { tell("請重新偵測校園網路。",true); }
  }, s.busy || enabling || (s.browserPending && !s.retryBrowser) ? 1000 : 60000);
}
for (const [id, action] of [["schoolEnable","enable"],["schoolOff","off"]]) {
  $(id).onclick = async () => {
    if (action === "enable" && (!state.school?.enabled || state.school.reselect)) return enableSchool();
    diagnosis.reset();
    if (action === "off") $("waitTime").hidden = true;
    await run($(id), () => window.desktop.school(action === "enable" ? "retry" : action));
    await reload();
  };
}
let reloadSequence = 0, renderedSequence = 0;
async function reload(rescan = false) {
  const sequence = ++reloadSequence;
  const next = await window.desktop.state(rescan === true);
  const update = await window.desktop.updateState();
  if (sequence < renderedSequence) return;
  renderedSequence = sequence;
  state = next;
  showUpdate(update);
  $("version").textContent = (state.releaseLabel || "v" + state.version) + " · Windows 11";
  $("teacherLabel").textContent = state.owner
    ? [state.owner.name, state.owner.email, state.owner.googleDriveAccount ? "Google Drive：" + state.owner.googleDriveAccount.email : "新北帳號登入"].filter(Boolean).join(" · ")
    : "首次使用，只需完成新北官方登入。";
  $("openBoard").textContent = state.ready
    ? "開啟我的看板 ↗"
    : "使用新北帳號建立教學空間 ↗";
  $("setupHint").textContent = state.migrationCandidates.some((x) => x.owner)
    ? "原教師尚未轉換，請先到「舊帳號轉換」核對身分。原課程仍完整保留。"
    : "";
  $("updateDirectory").textContent = state.updateDirectory || '';
  $("boardCount").textContent = state.boards;
  $("dataDirectory").textContent = state.dataDirectory;
  showSchool(state.school);
  $("shareUrl").textContent = state.school && !state.school.origin ? "等待啟動" : state.shareUrl;
  $("network").replaceChildren();
  if (!state.lanUrls.length || state.school?.adapterLost) {
    const option = document.createElement("option");
    option.disabled = true;
    option.selected = true;
    option.value = "";
    option.textContent = state.lanUrls.length ? "請選擇網卡以恢復連線" : "未偵測到實體網卡";
    $("network").append(option);
  }
  for (const url of state.lanUrls) {
    const option = document.createElement("option");
    option.value = url;
    const ip = String(url).replace(/^https?:\/\//,"").split(":")[0];
    const label = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
      ? "虛擬 IP · 私有 IPv4" : "真實 IP · 公網 IPv4";
    option.textContent = (state.networks.find(n => n.url === url)?.name || "本機") + " · " + label + " · " + ip;
    option.selected = url === (state.networkUrl || state.shareUrl);
    $("network").append(option);
  }
  $("networkHint").textContent = state.lanUrls.length
    ? (state.school?.origin ? "切換網卡後會自動重新驗證，學生須重掃新 QR 碼。" : "") +
      "校園 Wi-Fi 須允許裝置互連，請確認 Windows 防火牆允許授課網段的 TCP 43120。"
    : "";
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
  if (opening || enabling) return;
  opening = true;
  const selected = state?.networkUrl;
  if (!state?.school?.origin && state?.school?.switchHint) $("schoolStatus").textContent = state.school.switchHint;
  try {
    await reload();
    if (state.school && !state.school.origin) {
      selectPanel("classroom");
      if (selected !== state.networkUrl) {
        diagnosis.start("adapter");
        diagnosis.fail();
        $("schoolStatus").textContent = "網卡已變更，請核對目前選擇後再試。";
        return;
      }
      if (!await enableSchool()) return;
    }
    await beginTeacherLogin(vault);
  } finally { opening = false; loginControls(); }
}
async function beginTeacherLogin(vault) {
  // 教學空間與 Drive 共用入口。重新核對擁有者，避免沿用上次選取的課程成員。
  const owner = state.migrationCandidates.find((account) => account.owner);
  if (owner) {
    $("migrationAccount").value = owner.sub;
    selectPanel("migration");
    return;
  }
  if (state.school?.origin) diagnosis.show("browser");
  let result;
  try {
    result = await window.desktop.setupNtpc(vault);
  } catch (error) {
    try { await reload(); } catch { /* Browser handoff may have failed before the next poll. */ }
    if (state.school?.diagnostic?.result === "cancelled") {
      tell("已取消本次開啟，原看板仍在運作。");
      return;
    }
    if (diagnosis.result !== "failed") diagnosis.show("browser", "failed");
    throw error;
  }
  if (result?.canceled) { diagnosis.show("browser", "cancelled"); selectPanel('https'); tell('請先啟動看板，再開始登入。'); return; }
  await reload();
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
$("openData").onclick = () => window.desktop.openData();
$("network").onchange = () =>
  run($("network"), async () => {
    if (switching || opening || enabling || state.school?.busy) return;
    const selected = $("network").value;
    switching = true;
    loginControls();
    $("waitTime").hidden = true;
    diagnosis.reset();
    try {
      const result = await window.desktop.chooseNetwork(selected);
      await reload();
      if (selected !== state.networkUrl) {
        tell("網卡已變更，請重新偵測。", true);
        return;
      }
      if (!result?.resume) {
        tell("已選擇網卡，可以啟動看板。");
        return;
      }
      tell("網卡已切換，正在恢復連線…");
      if (!await enableSchool()) {
        tell("");
        return;
      }
      if (state.ready && result.reopen) await beginTeacherLogin();
      tell("已恢復連線。教師請使用原帳號，學生請重掃新 QR 碼。");
    } finally {
      switching = false;
    }
  });
$("refreshNetwork").onclick = () => run($("refreshNetwork"), async () => {
  diagnosis.reset();
  $("waitTime").hidden = true;
  try { await reload(true); }
  catch (error) { diagnosis.show("adapter", "failed"); throw error; }
});
$("refreshMigration").onclick = () => run($("refreshMigration"), reload);
$("copyShare").onclick = async () => {
  await reload();
  if (!state.shareUrl) return tell("請先啟動看板。");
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
reload().catch((e) => {
  diagnosis.show("host", "failed");
  tell(e.message, true);
});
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
window.desktop.onAdapterChanged?.(() => reload().catch(() => tell("請重新偵測網卡。", true)));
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


// 這個入口不會註冊網址、改寫 DNS 或啟動教室。
if (document.getElementById('startup')?.after) {
  const bar=document.createElement('div'),run=document.createElement('button'),copy=document.createElement('button');
  const output=document.createElement('p');
  run.type=copy.type='button';run.className=copy.className='secondary small';
  run.id='classHealth';run.textContent='上課前檢查';copy.textContent='複製檢查結果';
  output.style.whiteSpace='pre-line';output.setAttribute('role','status');
  copy.hidden=output.hidden=true;bar.append(run,copy,output);$('startup').after(bar);
  run.onclick=async()=>{
    run.disabled=true;output.hidden=false;copy.hidden=true;
    output.textContent='正在檢查網卡、DNS、憑證與備份…';
    try{
      const info=await window.desktop.classHealth();
      if(!info||info.error)throw Error();
      const age=Date.now()-info.last;
      const phase=diagnosis.stage;
      const dns={ready:'指向教室',mixed:'部分仍未同步',old:'尚未指向目前網卡',slow:'解析失敗或逾時，請核對校園 DNS',unknown:'啟動後核對'};
      const https={ready:'憑證及連線有效',refused:'主機拒絕連線',invalid:'無法核實憑證或連線中斷',slow:'連線逾時，可能有校網限制',unknown:'尚未執行'};
      const result=['教師主機 · '+(info.host?'已啟動':'尚未確認啟動'),
        '網卡與 IP · '+(info.adapter?'已偵測':'請重新偵測'),
        '專屬網址與 DNS · '+(dns[info.dns]||'未確認'),
        'HTTPS · '+(https[info.tls]||'未確認'),
        '教師瀏覽器 · '+(info.host&&diagnosis.result==='connected'?'已連線':'尚未確認'),
        '學生端 · 請在另一台裝置掃班級 QR 碼確認',
        '磁碟 · '+(Number.isFinite(info.free)?(info.free<1024?'空間偏低，':'')+'剩餘 '+info.free+' MB':'未確認'),
        '最近本機整機 ZIP · '+(info.last?(age>604800000?'超過 7 天 · ':'')+new Date(info.last).toLocaleString('zh-TW'):'未找到'),
        '軟體版本 · '+(state?.version||'未確認')];
      if(phase==='refused')result.push('上次診斷 · 主機拒絕連線');
      if(['dnsDifferent','dnsMixed','dnsEmpty','waiting','addressReconnect'].includes(phase))
        result.push('DNS 同步與重試倒數請看上方連線狀態。');
      let versionCheck='無法確認，請在軟體更新再次檢查';
      output.textContent=result.join('\n')+'\n正在查詢正式版，不會下載安裝檔。';
      try{
        const btn=$('checkUpdate');
        if(!btn.disabled) await btn.onclick();
        const latest=await window.desktop.updateState();
        if(latest.phase==='current')versionCheck='已是最新正式版';
        else if(['ready','available'].includes(latest.phase))versionCheck='可更新至 v'+latest.version;
      }catch{}
      result.push('更新檢查 · '+versionCheck);
      output.textContent=result.join('\n');copy.hidden=false;copy.textContent='複製去識別結果';
    }catch{output.textContent='檢查未完成，請稍後重試。';}finally{run.disabled=false;}
  };
  copy.onclick=async()=>{
    try{await window.desktop.copy(output.textContent);copy.textContent='已複製';}catch{copy.textContent='請選取檢查結果手動複製';}
  };
}
