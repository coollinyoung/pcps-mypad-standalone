/**
 * 【繁體中文註解版】協同教師管理對話框
 * 顯示原教師與協同教師名單，收集 Google Email 並處理新增／移除的保存狀態。
 * 這是 MyPad 內的看板權限，不會直接把私人 Drive 資料夾共用給該 Email。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
/**
 * setupCoTeachers — 顯示原教師與協同教師名單，收集 Google Email 並處理新增／移除的保存狀態。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupCoTeachers({ api, context, id, store, apply, handle }) {
  const $ = (n) => document.getElementById(n),
    dialog = $("coTeachersDialog"),
    confirm = $("coTeacherConfirm");
  let busy = false,
    roster = null,
    pending = null,
    sub = null,
    generation = 0,
    choice = null;
  const allowed = () =>
    context().board?.role === "teacher" &&
    !context().board?.studentView &&
    !context().board?.deleted &&
    !document.body.dataset.embed;
  const key = () => "mypad:co-teacher:" + context().identity?.sub;
  // 名單與確認視窗都沿用看板上的標題。看板識別碼只用於資料操作。
  function showBoardName(board) {
    const name = board ? "目前看板　" + (board.title?.trim() || "未命名看板") : "";
    $("coTeacherBoard").textContent = $("coTeacherConfirmBoard").textContent = name;
  }
  // 切換帳號時只讀取該帳號尚未確認的操作；角色或檢視模式不允許時立即關閉管理視窗。
  function sync() {
    $("coTeachersButton").hidden = !allowed();
    showBoardName(allowed() ? context().board : null);
    if (sub !== context().identity?.sub) {
      sub = context().identity?.sub;
      try {
        pending = JSON.parse(store.get(key()) || "null");
      } catch {
        pending = null;
      }
    }
    if (!allowed() && dialog.open) {
      dialog.close();
      confirm.close();
    }
    controls();
  }
  // 讀取或保存期間禁止重複操作；未取得名單版號之前，也不能送出新增要求。
  function controls() {
    $("coTeacherAdd").disabled = busy || !!pending || !roster || !allowed();
    $("coTeacherEmail").disabled = busy || !!pending;
    $("coTeacherCopyLink").disabled =
      busy || !$("coTeacherLink").value || !allowed();
    $("coTeacherRetry").hidden = !pending;
    $("coTeacherRetry").disabled = busy;
    $("coTeacherConfirmYes").disabled = busy;
    $("coTeacherConfirmNo").disabled = busy;
    for (const b of $("coTeachersList").querySelectorAll("button"))
      b.disabled = busy || !!pending || !allowed();
  }
  // 以文字節點顯示姓名與 Email，避免姓名中的 HTML 被當成網頁執行。
  function paint() {
    const list = $("coTeachersList");
    list.replaceChildren();
    const select = $("coTeacherEmail");
    select.replaceChildren();
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "請選擇已加入的新北教師";
    select.append(empty);
    for (const person of roster?.candidates || []) {
      const option = document.createElement("option");
      option.value = person.sub;
      option.textContent = [person.name, person.email, person.school]
        .filter(Boolean)
        .join(" · ");
      select.append(option);
    }
    function person(name, email, role, isMe, removable, sub = null) {
      const row = document.createElement("div");
      row.className = "co-teacher-row";
      const label = document.createElement("div");
      label.className = "co-teacher-identity";
      const title = document.createElement("strong");
      title.className = "co-teacher-name";
      title.textContent = name || "尚未取得姓名";
      const account = document.createElement("span");
      account.className = "co-teacher-email";
      account.textContent = email || "尚未取得帳號";
      const badge = document.createElement("span");
      badge.className = "co-teacher-role";
      badge.textContent = role + (isMe ? " · 您" : "");
      label.append(title, account, badge);
      row.append(label);
      if (removable) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "secondary small";
        b.textContent = "移除";
        b.setAttribute("aria-label", "移除協同教師 " + email);
        b.onclick = () =>
          ask("remove", sub ? { sub, email, name } : { email, name });
        row.append(b);
      }
      list.append(row);
    }
    person(
      roster?.ownerName,
      roster?.ownerEmail,
      "原授課教師",
      roster?.isOwner,
      false,
    );
    for (const t of roster?.teachers || [])
      person(t.name, t.email, "協同教師", t.isMe, !t.isMe, t.sub);
    if (!roster?.teachers?.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "目前尚未加入協同教師。";
      list.append(empty);
    }
    controls();
  }
  // 每次開啟重新讀取最新名單；generation 與 token 防止舊請求覆蓋新帳號的畫面。
  async function load() {
    if (!allowed()) return;
    const token = context().token,
      run = ++generation;
    busy = true;
    roster = null;
    $("coTeachersList").textContent = "正在載入教師名單…";
    $("coTeacherLink").value = "";
    $("coTeacherStatus").textContent = "";
    controls();
    try {
      const [r, share] = await Promise.all([
        api("getCoTeachers", token),
        api("getShareInfo", token),
      ]);
      if (run !== generation || token !== context().token || !allowed()) return;
      roster = r;
      $("coTeacherLink").value = share.url;
      paint();
      $("coTeacherStatus").textContent = pending
        ? "上次設定尚未確認，請接續重試。"
        : "請教師先以新北帳號加入課程，再選擇並授予此看板管理權限。";
    } catch (e) {
      if (run === generation) {
        $("coTeachersList").replaceChildren();
        $("coTeacherStatus").textContent =
          e.message || "讀取失敗，請重新開啟。";
        if (e.code === "LOGIN_REQUIRED") handle(e);
      }
    } finally {
      if (run === generation) {
        busy = false;
        controls();
      }
    }
  }
  // 先顯示即將授予或移除的權限，確認後才建立可重試的操作資料。
  function ask(action, person) {
    if (!allowed() || busy || pending || !roster) return;
    if (!person) return;
    const email = [person.name, person.email].filter(Boolean).join(" · ");
    choice = {
      action,
      ...(person.sub ? { sub: person.sub } : { email: person.email }),
    };
    $("coTeacherConfirmText").textContent =
      action === "add"
        ? "將授予 " +
          email +
          " 此看板的完整教師管理功能，包含設定、審核、活動、複製、刪除與還原。是否加入？"
        : "將移除 " + email + " 的協同教師權限；其既有作品保留。是否繼續？";
    confirm.showModal();
  }
  // 斷線時沿用同一筆 operationId 重試；收到伺服器 saved 後才清除待確認操作。
  // 權限、版號或輸入錯誤不應重送，須重新讀取名單後再操作。
  async function commit() {
    // 教師選擇的是特定看板的協同權限。提交時須保留當時名單版本，避免兩個管理視窗相互覆蓋。
    if (!allowed() || busy || !pending) return;
    const run = ++generation,
      token = context().token;
    busy = true;
    controls();
    $("coTeacherStatus").textContent = "正在保存協同教師設定…";
    try {
      const r = await api("setCoTeacher", token, pending);
      if (run !== generation || token !== context().token || !allowed()) return;
      if (!r.saved) throw Error("尚未確認保存。");
      store.remove(key());
      pending = null;
      roster = r.roster;
      apply(r.board);
      paint();
      $("coTeacherStatus").textContent = "協同教師設定已保存。";
    } catch (e) {
      if (run !== generation) return;
      if (
        [
          "FORBIDDEN",
          "INVALID_INPUT",
          "TEACHER_SELF",
          "TEACHER_CONFLICT",
          "TEACHER_LIMIT",
          "OPERATION_CONFLICT",
        ].includes(e.code)
      ) {
        store.remove(key());
        pending = null;
        roster = null;
      }
      $("coTeacherStatus").textContent =
        (e.message || "尚未確認保存。") +
        (pending ? " 請重試同一筆設定。" : " 請關閉後重新開啟名單。");
      if (e.code === "LOGIN_REQUIRED") handle(e);
    } finally {
      if (run === generation) {
        busy = false;
        controls();
      }
    }
  }
  $("coTeachersButton").onclick = () => {
    sync();
    if (!allowed()) return;
    $("functionDrawer").close();
    dialog.showModal();
    load();
  };
  $("coTeachersClose").onclick = () => dialog.close();
  $("coTeacherForm").onsubmit = (e) => {
    e.preventDefault();
    ask(
      "add",
      roster?.candidates.find((x) => x.sub === $("coTeacherEmail").value),
    );
  };
  $("coTeacherConfirmYes").onclick = () => {
    if (!choice || busy || !allowed() || !roster) return;
    pending = { ...choice, baseRevision: roster.revision, operationId: id() };
    store.set(key(), JSON.stringify(pending));
    choice = null;
    confirm.close();
    commit();
  };
  $("coTeacherConfirmNo").onclick = () => {
    choice = null;
    confirm.close();
  };
  $("coTeacherRetry").onclick = commit;
  $("coTeacherCopyLink").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("coTeacherLink").value);
      $("coTeacherStatus").textContent = "已複製協同教師登入連結。";
    } catch {
      $("coTeacherLink").focus();
      $("coTeacherLink").select();
      $("coTeacherStatus").textContent = "請複製已選取的看板連結。";
    }
  };
  return {
    sync,
    reset() {
      generation++;
      busy = false;
      roster = null;
      pending = null;
      sub = null;
      choice = null;
      dialog.close();
      confirm.close();
      $("coTeachersList").replaceChildren();
      $("coTeacherEmail").value = "";
      $("coTeacherLink").value = "";
      $("coTeacherStatus").textContent = "";
      $("coTeacherConfirmText").textContent = "";
      showBoardName(null);
      $("coTeachersButton").hidden = true;
    },
  };
}
