// Local, per-attempt status. Only fixed labels and numbers enter a copied report.
// Never serialize IPC replies, DOM text, network addresses or exception messages.
function createStartupDiagnostics(edition, version, writeText) {
  const steps = ["教師主機", "網卡與 IP", "專屬網址", "DNS 解析", "公開憑證", "HTTPS 連線", "教師瀏覽器"];
  const stages = {
    host: 0, adapter: 1, registration: 2, plan: 2,
    dns: 3, address: 3, waiting: 3, verifyDNS: 3, cleanup: 3,
    certificate: 4, issue: 4, service: 5, https: 5, refused: 5, timeout: 5, browser: 6,
  };
  const advice = {
    host: "請確認主機設定可讀寫，關閉重複開啟的 MyPad 後再試。",
    adapter: "請確認有線網路或 Wi-Fi 已連線，按「重新偵測」並選擇可用的實體網卡。",
    registration: "請確認網路能連到登入服務，並使用原來的電腦帳戶重新啟動。",
    plan: "未能取得專屬網址。請確認網際網路連線與主機設定後再試。",
    dns: "請確認校園 DNS 可解析專屬網址，並核對選用的網卡。",
    address: "無法更新網路位址。請檢查網路，使用公網 IP 時請核對對外連線來源。",
    waiting: "DNS 尚未指向所選網卡。請稍候再試，若持續失敗請資訊組核對校園 DNS。",
    verifyDNS: "重新核對時，DNS 未指向所選網卡。請確認網卡，稍候再試。",
    cleanup: "無法清理網域驗證紀錄。請核對網路後再試。",
    certificate: "請確認系統日期、時間及憑證是否有效。遇到憑證警告請停止登入。",
    issue: "未能取得有效的公開憑證。請確認網路和系統時間，稍候再試，勿連續申請。",
    service: "看板服務未能啟動。請確認沒有其他看板占用連接埠，再重新啟動。",
    refused: "看板服務拒絕連線。請核對網卡及看板服務是否仍在運作，再重試。",
    timeout: "HTTPS 連線逾時。請核對網路及所選網卡，若持續失敗請資訊組檢查連線政策。",
    https: "未通過 HTTPS 連線檢查。請核對網路、系統時間及服務狀態，勿略過憑證警告。",
    browser: "請確認瀏覽器可使用，再按「開啟我的看板」。遇到憑證警告請停止登入。",
  };
  const outcomes = {
    running: "檢查中", failed: "未通過", cancelled: "已取消", ready: "看板已就緒",
    pending: "等待瀏覽器連線", delayed: "尚未收到瀏覽器連線", connected: "瀏覽器已連線",
  };
  const byId = id => document.getElementById(id);
  const box = byId("startupDiagnostics"), details = byId("diagnosticDetails");
  const title = byId("diagnosticTitle"), note = byId("diagnosticHint");
  const copy = byId("copyDiagnostics"), feedback = byId("diagnosticFeedback");
  const manual = byId("diagnosticReport");
  const rows = steps.map(label => {
    const row = document.createElement("li");
    const name = document.createElement("span"), state = document.createElement("span");
    name.textContent = label;
    row.append(name, state);
    byId("diagnosticSteps").append(row);
    return {row, state};
  });
  let stage, outcome, started, duration, revision = 0, summary;
  const clock = () => window.performance.now();
  const seconds = () => Math.max(0, Math.floor((duration ?? clock() - started) / 1000));

  function clear() {
    revision++;
    feedback.textContent = manual.value = "";
    manual.hidden = true;
    copy.disabled = false;
  }
  function reset() {
    clear();
    box.hidden = true;
    started = duration = stage = outcome = summary = undefined;
  }
  function show(next, result = "running", elapsed) {
    if (!Object.hasOwn(stages, next) || !Object.hasOwn(outcomes, result)) return;
    if (stage === next && outcome === result) return;
    clear();
    const now = clock();
    if (Number.isFinite(elapsed)) started = now - Math.max(0, elapsed);
    started ??= now;
    duration = result === "running" ? undefined :
      Number.isFinite(elapsed) ? elapsed : duration ?? now - started;
    const current = stages[next];
    const problem = result === "failed" || result === "delayed";
    const text = result === "running" && next === "waiting" ? "等待 DNS 更新" : outcomes[result];
    const headline = result === "failed" ? steps[current] + "未通過" :
      result === "running" && next !== "waiting" ? steps[current] + "檢查中" : text;
    const hint = result === "failed" ? advice[next] :
      result === "delayed" ? "看板仍在運作。請重新載入瀏覽器或按「開啟我的看板」，不用停板。" :
      result === "cancelled" ? "已取消本次等待，原有教材保留。" : "";
    const live = byId("live");
    const time = live && !live.hidden && result !== "running" ? " · " + seconds() + " 秒" : "";
    title.textContent = "啟動診斷 · " + headline + time;
    note.textContent = hint;
    note.hidden = !hint;
    box.dataset.result = result;
    if (box.hidden || outcome !== result) details.open = problem || result === "running";
    box.hidden = false;
    const report = steps.map((name, i) => {
      const done = i < current || (next === "verifyDNS" && i === stages.certificate) || (i === current && ["connected", "ready"].includes(result));
      const word = done ? "通過" : i > current ? (result === "ready" ? "未要求開啟" : "未執行") : text;
      const {row, state} = rows[i];
      row.dataset.state = done ? "ok" : i > current ? "later" : problem ? "error" :
        result === "cancelled" ? "stopped" : "active";
      state.textContent = word;
      return name + "　" + word;
    });
    stage = next;
    outcome = result;
    summary = [headline, ...report, hint].filter(Boolean).join("\n");
  }
  copy.onclick = async () => {
    if (!summary || box.hidden) return;
    const seq = ++revision;
    const v = String(version()).match(/^v?(\d+\.\d+\.\d+)$/)?.[1];
    const report = ["MyPad " + edition + (v ? " v" + v : ""), "啟動診斷 · 已等待 " + seconds() + " 秒", summary].join("\n");
    try {
      await writeText(report);
      if (seq !== revision) return;
      manual.hidden = true;
      feedback.textContent = "已複製診斷結果，未包含帳號、網址或 IP 位址。";
    } catch {
      if (seq !== revision) return;
      manual.value = report;
      manual.hidden = false;
      manual.focus();
      manual.select();
      feedback.textContent = "無法自動複製，請手動複製下方已選取的文字。";
    }
  };
  return {
    reset, show,
    start(next = "host") { reset(); show(next); },
    fail() { show(stage || "host", "failed"); },
    browser(connected) {
      if (stage === "browser" && ["running", "pending", "delayed"].includes(outcome))
        show("browser", connected ? "connected" : "delayed");
    },
    get stage() { return stage; },
    get result() { return outcome; },
  };
}
