// Local, per-attempt status. Only fixed labels and numbers enter a copied report.
// Never serialize IPC replies, DOM text, network addresses or exception messages.
function createStartupDiagnostics(edition, version, writeText) {
  const steps = ["教師主機", "網卡與 IP", "專屬網址", "DNS 解析", "公開憑證", "HTTPS 連線", "教師瀏覽器"];
  const stages = {
    host: 0, adapter: 1, registration: 2, plan: 2,
    dns: 3, address: 3, addressConnect: 3, addressReconnect: 3, addressService: 3,
    addressProvider: 3, addressLimit: 3, addressConfig: 3, addressDenied: 3, addressPublic: 3,
    dnsDifferent: 3, dnsMixed: 3, dnsEmpty: 3, dnsSlow: 3,
    waiting: 3, verifyDNS: 3, cleanup: 3,
    certificate: 4, issue: 4, service: 5, https: 5, refused: 5, timeout: 5, browser: 6,
  };
  const advice = {
    host: "請確認主機設定可讀寫，關閉重複開啟的 MyPad 後再試。",
    adapter: "請確認有線網路或 Wi-Fi 已連線，按「重新偵測」並選擇可用的實體網卡。",
    registration: "請確認網路能連到登入服務，並使用原來的電腦帳戶重新啟動。",
    plan: "未能取得專屬網址。請確認網際網路連線與主機設定後再試。",
    dns: "請確認校園 DNS 可解析專屬網址，並核對選用的網卡。",
    address: "未收到網址更新成功的確認。請用 瀏覽器 確認能上網，稍後再按啟動。",
    addressConnect: "連不上網址更新服務。請用 瀏覽器 確認已完成校園網路登入，再按「重新偵測」。",
    addressService: "網址更新服務暫時無法使用。請稍後再試，若持續失敗請聯絡 MyPad 維護人員。",
    addressProvider: "MyPad 服務未能完成 DNS 業者的更新。請稍後再試，若持續失敗請聯絡 MyPad 維護人員。",
    addressLimit: "網址更新次數受限。請勿連續按啟動，稍後再試。",
    addressConfig: "請聯絡 MyPad 維護人員核對 DNS 服務授權與紀錄設定。請勿刪除教室。",
    addressDenied: "服務未允許這台主機更新網址。請保留原教室並聯絡 MyPad 維護人員。",
    addressPublic: "服務未允許更新公網位址。請核對對外連線來源，或選擇師生皆可連線的私有 IP。",
    waiting: "所選網卡尚未取得可用的 DNS 回覆。請稍候再試，若持續失敗請資訊組核對校園 DNS。",
    dnsDifferent: "網址已送出更新，但 Windows 查到另一個位址。請等 1～2 分鐘再啟動。若持續失敗，請維護人員比對權威 DNS 與校內解析。",
    dnsMixed: "DNS 回覆的位址不一致。請稍後再試，若持續失敗請維護人員核對網址指向。",
    dnsEmpty: "Windows 查不到專屬網址。請資訊組核對校園 DNS 能否解析該網址至所選網卡。",
    dnsSlow: "Windows 查詢 DNS 逾時。請確認已完成校園網路登入，若持續失敗請資訊組檢查 DNS 連線。",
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
    return {row, name, state};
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
    const labels = steps.slice();
    if (next.startsWith("address")) labels[current] = "DNS 位址更新";
    const problem = result === "failed" || result === "delayed";
    const text = result === "running" && next === "waiting" ? "等待 DNS 更新" : outcomes[result];
    const headline = result === "failed" ? labels[current] + "未通過" :
      result === "running" && next !== "waiting" ? labels[current] + "檢查中" : text;
    const hint = result === "failed" ? advice[next] :
      result === "delayed" ? "若分頁仍在載入，請稍候。若已顯示錯誤，請重新載入或按「開啟我的看板」，不用停板。" :
      result === "cancelled" ? "已取消本次等待，原有教材保留。" : "";
    const live = byId("live");
    const time = live && !live.hidden && result !== "running" ? " · " + seconds() + " 秒" : "";
    title.textContent = "啟動診斷 · " + headline + time;
    note.textContent = hint;
    note.hidden = !hint;
    box.dataset.result = result;
    if (box.hidden || outcome !== result) details.open = problem || result === "running";
    box.hidden = false;
    const report = labels.map((name, i) => {
      const done = i < current || (next === "verifyDNS" && i === stages.certificate) || (i === current && ["connected", "ready"].includes(result));
      const word = done ? "通過" : i > current ? (result === "ready" ? "未要求開啟" : "未執行") : text;
      const {row, state} = rows[i];
      rows[i].name.textContent = name;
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
    knows(stage) { return Object.hasOwn(stages, stage); },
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
