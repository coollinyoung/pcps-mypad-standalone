/** Electron 僅提供本機管理介面；教學畫面與 新北登入開在一般瀏覽器。 */
const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  clipboard,
  safeStorage,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { Worker } = require("node:worker_threads");
const { teachingHomeUrl } = require("./launch-url.cjs");
const { OnlineUpdate } = require('./online-update.cjs');
const { launchUpdateRunner, parseInstallScope } = require('./update-launch.cjs');
const releaseLabel = require('../../package.json').releaseLabel;
let window,
  service,
  pendingLaunch = false;
let requirePublicOrigin;
const managementOnly = process.argv.includes("--manage");
let backupBusy = false, updateConfirming = false;
function backupJob(input, report) {
  // 收到進度只更新畫面。工作執行緒也可能在尚未回報結果時結束，這時必須讓呼叫端收到失敗，以便解除忙碌狀態。
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, "backup-worker.mjs"), {
      workerData: input,
    });
    let settled = false;
    worker.on("message", (message) => {
      if (message.progress && report) report(message.progress);
      else if (message.progress && window && !window.isDestroyed())
        window.webContents.send("backup-progress", message.progress);
      if (message.error) {
        settled = true;
        reject(Error(message.error));
      }
      if (message.result) {
        settled = true;
        resolve(message.result);
      }
    });
    worker.on("error", reject);
    worker.on("exit", (code) => {
      if (!settled)
        reject(Error("備份工作未完成（" + code + "），目前資料未變更。"));
    });
  });
}
const boardUrl = () => (service ? teachingHomeUrl(service) : null);
async function openTeachingSite() {
  if (!service) {
    pendingLaunch = true;
    return;
  }
  try {
    // 升級後未綁定的原教師先回管理程式核對，避免直接進網站卻看不到原課程。
    const ownerNeedsMigration = service.auth.migrations.candidates().some((x) => x.owner);
    if (!service.auth.ready() || ownerNeedsMigration || (!service.school.origin && !service.school.busy)) {
      if (window) {
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
      }
      return;
    }
    // 已有服務時直接開網站；不重啟伺服器，不中斷正在上課的學生。
    if (await requirePublicOrigin()) await shell.openExternal(boardUrl());
  } catch (error) {
    if (window) {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    }
    dialog.showErrorBox("無法開啟 MyPad 看板", error.message);
  }
}
// 與安裝器的產品資料目錄一致；獨立驗收包以不同 productName 隔離正式資料。
app.setName(require('../../package.json').productName || 'PCPS MyPad');
// 標準 Chromium --user-data-dir 也適用於桌面管理資料，供資訊人員與隔離測試使用。
const customData = app.commandLine.getSwitchValue("user-data-dir");
if (customData) {
  fs.mkdirSync(path.resolve(customData), { recursive: true });
  app.setPath("userData", path.resolve(customData));
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    if (!argv.includes("--manage")) {
      void openTeachingSite();
      return;
    }
    if (window) {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    }
  });
  app.whenReady().then(async () => {
    const directory = path.join(app.getPath("userData"), "data");
    const { startServer } = await import("../server/server.mjs");
    const { loadDriveClient } = await import("../server/drive-client.mjs");
    const vault = {
      encrypt: (value) => {
        if (!safeStorage.isEncryptionAvailable())
          throw Error("Windows 憑證保護目前無法使用，請稍後再試。");
        return safeStorage.encryptString(value).toString("base64");
      },
      decrypt: (value) =>
        safeStorage.decryptString(Buffer.from(value, "base64")),
    };
    try {
      // TLS 僅由已驗證的專屬名稱提供，沒有 IP 預設憑證。
      const tls = {};
      const { School, encryptedFiles } = await import("../server/school.mjs");
      const school = new School(encryptedFiles(path.join(app.getPath("userData"),"lan-https"), vault));
      service = await startServer({
        school,
        directory,
        // 隔離資料目錄可搭配隨機連接埠，打包測試不會占用教師正式的 43120。
        port:
          customData && app.commandLine.getSwitchValue("test-fixed-port") ? Number(app.commandLine.getSwitchValue("test-fixed-port")) : process.argv.includes("--test-random-port") ? 0 : 43120,
        dist: path.join(app.getAppPath(), "dist"),
        vault,
        driveOptions: {
          ...loadDriveClient(app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), "resources")),
          restoreBackup: (input) => restoreBackup(false, input),
        },
        tls,
      });
    } catch (error) {
      dialog.showErrorBox(
        "MyPad 無法啟動",
        error.code === "EADDRINUSE"
          ? "連接埠 43120 已被其他程式使用。請關閉另一個 MyPad 後再試。"
          : error.message,
      );
      app.quit();
      return;
    }
    const changed = () => {
      if (window && !window.isDestroyed()) window.webContents.send("adapter-changed");
    };
    requirePublicOrigin = async () => {
      if (service.school.busy && !service.school.origin) await schoolReady;
      if (!service.school.origin) throw Error("請先在教學空間選擇實體網卡，啟用專屬網址並完成 Let’s Encrypt 憑證驗證。");
      const notify = setTimeout(changed, 600);
      try { await service.school.beforeOpen(); }
      finally { clearTimeout(notify); changed(); }
      return true;
    };
    const { physicalAdapters, classroomNetworks } = await import("../server/school.mjs");
    let adapters = new Set(), scanFailed = false;
    async function detectAdapters() {
      try { adapters = await physicalAdapters(); scanFailed = false; }
      catch { adapters = new Set(); scanFailed = true; }
    }
    await detectAdapters();
    const available = () => classroomNetworks(service.lanNetworks(), adapters);
    // Preserve the previous selection across a temporary outage. Only offer
    // addresses that can actually be used for a dedicated classroom.
    function selectedNetwork(rows) {
      if (service.school.adapterLost) return undefined;
      const selected = service.store.setting("shareOrigin");
      return rows.some(n => n.url === selected) ? selected : rows[0]?.url;
    }
    const school = service.school;
    const schoolReady = school.start(
      service.port,
      () => new URL(service.store.setting("shareOrigin") || service.localUrl).hostname,
      // 同機瀏覽器可能暫時沿用另一張卡。每次均以目前仍存在的實體網卡核對。
      ip => available().some(row => new URL(row.url).hostname === ip),
    );
    const panel = path.join(__dirname, "panel.html");
    window = new BrowserWindow({
      width: 1120,
      height: 850,
      minWidth: 820,
      minHeight: 620,
      title: "PCPS MyPad",
      backgroundColor: "#eef3fa",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (event) => event.preventDefault());
    // 所有管理操作在這裡核對呼叫來源。新增操作還要決定它能否與本機還原或 Drive 匯入同時進行，
    // 不能只靠管理畫面把按鈕停用，因為工作也可能從另一個入口啟動。
    const handler = (name, work) =>
      ipcMain.handle(name, async (event, ...args) => {
        if (
          event.sender !== window.webContents ||
          event.senderFrame.url !== pathToFileURL(panel).href
        )
          throw Error("無法執行這個本機操作");
        if ((backupBusy || updateConfirming) && !["state", "copy", "open-help", "contact-maker", "drive-status", "drive-cancel"].includes(name))
          throw Error("備份或還原正在進行，請等待完成。");
        if ((service?.drive.jobs.size || service?.drive.starting.size || service?.drive.imports.size) && ["restore", "restore-folder", "confirm-migration"].includes(name))
          throw Error("Drive 備份或教材匯入正在進行，請完成後再還原或轉換帳號。");
        return work(...args);
      });
    function state() {
      const networks = available();
      const networkUrl = selectedNetwork(networks);
      return {
        version: app.getVersion(),
        releaseLabel,
        updateDirectory: path.join(app.getPath('userData'), 'updates'),
        ready: service.auth.ready(),
        owner: (() => {
          const owner = service.store.setting("owner");
          if (!owner) return null;
          const crypto = require("node:crypto"), key = crypto.createHash("sha256").update(owner.sub).digest("hex");
          const profile = service.store.setting("ntpcVerified:" + key);
          return { ...owner, ...(profile ? { name: profile.name, email: profile.email } : {}), googleDriveAccount: service.drive.account(owner.sub) };
        })(),
        migrationCandidates: service.auth.migrations.candidates(),
        migrationPending: service.auth.migrations.pending(),
        localUrl: service.localUrl,
        lanUrls: networks.map(n => n.url),
        scanFailed,
        networks,
        school: school.status(networkUrl && new URL(networkUrl).hostname),
        networkUrl,
        shareUrl: school.origin ? school.invite("/") : "",
        dataDirectory: directory,
        boards: service.store.boards().filter((b) => b.meta.status === "ready")
          .length,
      };
    }
    handler('class-health',async()=>{
      await detectAdapters();
      const current=state(), {vaultPath}=await import('../server/board-backup.mjs');
      return classHealth(directory,vaultPath(directory,false),current.school?.origin,
        current.networkUrl?[new URL(current.networkUrl).hostname]:[]);
    });
    handler("state", async rescan => {
      if (rescan === true) await detectAdapters();
      return state();
    });
    const updater = new OnlineUpdate({ directory: path.join(app.getPath('userData'), 'updates'), current: app.getVersion(),
      key: fs.readFileSync(path.join(__dirname, 'update-public.pem')), progress: value => {
        if (window && !window.isDestroyed()) window.webContents.send('update-progress', value);
      } });
    const updateResult = path.join(app.getPath('userData'), 'update-result.json');
    if (fs.existsSync(updateResult)) {
      try {
        const previous = JSON.parse(fs.readFileSync(updateResult, 'utf8').replace(/^\uFEFF/, ''));
        updater.setStatus({ phase: 'idle', message: previous.ok && previous.version === app.getVersion() ? '已完成更新至 ' + (releaseLabel || 'v' + app.getVersion()) + '，原課程與設定已保留。' : '上次更新未完成。原資料已保留，請檢查磁碟空間及是否仍有其他 MyPad，再重新檢查更新。' });
      } catch { /* 損壞結果不影響課程或後續檢查。 */ }
    }
    handler('update-state', () => updater.status);
    handler('update-check', () => updater.check());
    handler('update-download', () => updater.download());
    handler('update-folder', () => {
      if (updater.status.phase === 'ready') { shell.showItemInFolder(updater.installer()); return { revealed: true }; }
      fs.mkdirSync(updater.directory, { recursive: true }); return shell.openPath(updater.directory);
    });
    handler('update-backups', () => {
      const folder = path.join(app.getPath('userData'), 'update-backups');
      fs.mkdirSync(folder, { recursive: true }); return shell.openPath(folder);
    });
    // 下載完成後仍須獨立確認安裝時機。這一段負責將更新交給 Windows，修改結束程序的順序時也要檢查 update-launch.cjs。
    handler('update-install', async () => {
      if (updateConfirming || backupBusy) throw Error('更新或備份正在進行中。');
      updateConfirming = true;
      try { return await installConfirmedUpdate(); }
      finally { updateConfirming = false; }
    });
    async function installConfirmedUpdate() {
      if (!app.isPackaged || process.platform !== 'win32' || customData) throw Error('線上安裝僅適用已安裝的 Windows 版。自訂資料目錄請由資訊組備份後手動更新。');
      const installer = updater.installer(), readyStatus = { ...updater.status };
      const stage = message => updater.setStatus({ ...readyStatus, message });
      if (window.isMinimized()) window.restore();
      window.show(); window.focus();
      stage('下載已完成；請在確認視窗選擇現在更新或繼續上課。');
      const answer = await dialog.showMessageBox(window, { type: 'question', title: '結束授課並更新',
        buttons: ['繼續上課，稍後更新', '結束授課並更新'], defaultId: 0, cancelId: 0,
        message: '現在結束學生連線並更新至 ' + (updater.info.releaseLabel || 'v' + updater.info.version) + '？',
        detail: '確認後自動停止看板。安裝器會先自動備份課程、附件、登入設定及 HTTPS 憑證，再保留資料更新。備份失敗就停止。更新期間請勿關機；上課中可選擇稍後。' });
      if (answer.response !== 1) { updater.setStatus(readyStatus); return { canceled: true }; }
      // 對話框期間仍可授課，因此必須在本人確認後才鎖定寫入並重新校驗安裝檔。
      backupBusy = true;
      try {
        stage('下載已完成；正在等待目前的投稿與教材工作保存…');
        updater.installer(); await service.prepareUpdate();
        const scope = parseInstallScope(fs.readFileSync(path.join(path.dirname(process.execPath), 'mypad-install-scope.txt'), 'utf8'));
        stage('資料已就緒；正在啟動 Windows 更新程序…');
        const runner = path.join(path.dirname(installer), 'update-runner.ps1');
        const readyFile = path.join(path.dirname(installer), 'runner-' + require('node:crypto').randomBytes(8).toString('hex') + '.json');
        // UTF-8 BOM 避免 Windows PowerShell 5.1 誤讀中文註解；不修改執行原則。
        fs.writeFileSync(runner, '\uFEFF' + fs.readFileSync(path.join(__dirname, 'update-runner.ps1'), 'utf8'));
        const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
        // -Command 只讀取固定的本機 runner，所有參數以單引號正確跳脫，不使用 cmd。
        const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
        const command = '& ([scriptblock]::Create([IO.File]::ReadAllText(' + quote(runner) + '))) ' +
          ['-ParentId', process.pid, '-Installer', installer, '-ExpectedHash', updater.info.sha256, '-ExpectedSize', updater.info.bytes,
            '-Executable', process.execPath, '-Scope', scope, '-Version', updater.info.version, '-ResultFile', updateResult, '-ReadyFile', readyFile,
            '-LaunchArguments', process.argv.includes('--test-random-port') ? '--manage --test-random-port' : '--manage']
            .map((value, index) => index % 2 === 0 ? value : quote(value)).join(' ');
        await launchUpdateRunner({ powershell, command, readyFile });
        stage('更新程序已啟動，即將備份並安裝；完成後會重新開啟 MyPad。');
        await service.close(); service = null;
        backupBusy = false; app.isQuitting = true; app.quit();
        return { updating: true };
      } catch (e) { service?.cancelUpdate(); updater.setStatus({ ...readyStatus, message: '更新尚未完成：' + e.message }); throw e; }
      finally { backupBusy = false; }
    }
    handler("copy-login-diagnostics", () => {
      clipboard.writeText(service.auth.diagnostics.report(app.getVersion(), service.auth.ready()));
      return true;
    });
    async function openTeacherBrowser(url) {
      try { await shell.openExternal(url); }
      catch {
        school.browserFailed();
        throw Error("無法開啟預設瀏覽器。請確認瀏覽器可用後重試。");
      }
    }
    handler("setup-ntpc", async (vault) => {
      if (!await requirePublicOrigin()) return { canceled: true };
      if (service.auth.ready()) {
        const target = new URL(boardUrl());
        if (["save", "load"].includes(vault)) target.searchParams.set("vault", vault);
        await openTeacherBrowser(target.href);
        return { existing: true };
      }
      // 能力網址只從本機受限 IPC 產生；任何 LAN API 都不能指定第一位擁有者。
      const url = service.auth.prepareNtpcOwner(new URL(boardUrl()).origin);
      await openTeacherBrowser(url);
      return { existing: false };
    });
    handler("prepare-migration", (sub) => {
      // 只回傳本機伺服器產生的短期連結，不接受任意外部 URL。
      return {
        url: service.auth.migrations.prepare(sub, new URL(boardUrl()).origin),
      };
    });
    handler("open-migration", async (sub) => {
      if (!await requirePublicOrigin()) return;
      await shell.openExternal(
        service.auth.migrations.prepare(sub, new URL(boardUrl()).origin),
      );
    });
    handler("confirm-migration", async (id) => {
      const pending = service.auth.migrations
        .pending()
        .find((x) => x.id === id);
      if (!pending?.previous) throw Error("轉換確認已過期，請重新整理。");
      const describe = (x) =>
        [x.name, x.email, x.school].filter(Boolean).join(" · ");
      const answer = await dialog.showMessageBox(window, {
        type: "warning",
        buttons: ["取消", "確認是本人並轉換"],
        defaultId: 0,
        cancelId: 0,
        title: "核對舊帳號與新北身分",
        message: "只有確定這兩個身分屬於同一人，才可轉換。",
        detail:
          "舊帳號：" +
          describe(pending.previous) +
          "\n新北已驗證：" +
          describe(pending.verified) +
          "\n此操作會讓新北帳號取得該舊帳號的課程與權限。確認前會自動備份；原貼文與附件保持不變。",
      });
      if (answer.response !== 1) return null;
      backupBusy = true;
      try {
        const folder = path.join(app.getPath("userData"), "migration-backups");
        fs.mkdirSync(folder, { recursive: true });
        const destination = path.join(
          folder,
          "before-ntpc-" + Date.now() + ".zip",
        );
        await backupJob({ action: "export", directory, destination });
        service.auth.migrations.confirm(id);
        return { backup: destination };
      } finally {
        backupBusy = false;
      }
    });
    handler("cancel-migration", (id) => service.auth.migrations.cancel(id));
    let enabling = false;
    // 平時僅檢查本機網路。原卡消失後才查詢實體網卡，避免反覆執行 PowerShell。
    const maySwitch = () => service?.school === school && !enabling && !backupBusy &&
      !updateConfirming && !app.isQuitting && !school.closed;
    const monitor = setInterval(() => {
      if (!maySwitch() || school.busy || !school.active || school.current() ||
          school.active.expiry <= Date.now()) return;
      void school.recoverAdapter(async () => {
        changed();
        await detectAdapters();
        return maySwitch() ? available() : [];
      }, url => {
        if (!maySwitch() || !available().some(n => n.url === url))
          throw Error("網卡已變動，請重新偵測。");
        service.store.setSetting("shareOrigin", url);
      }).then(async restored => {
        if (restored && maySwitch() && school.browserRequested && school.current() === restored)
          await openTeachingSite();
      }).catch(() => school.browserFailed()).finally(changed);
    }, 5000);
    window.once("closed", () => clearInterval(monitor));
    handler("school", async (action, expectedUrl) => {
      if (action === "cancelDNS") return school.cancelDNS();
      if (action === "enable") {
        if (enabling || school.busy) throw Error("正在驗證專屬網址，請稍候。");
        const verifySelection = () => {
          if (!expectedUrl || expectedUrl !== selectedNetwork(available()))
            throw Error("網卡或 IP 已變更，請重新偵測網路後再啟用。");
        };
        enabling = true;
        try {
          verifySelection();
          service.store.setSetting("shareOrigin", expectedUrl);
          await school.enable();
          return { verified: !!school.origin };
        } finally { enabling = false; }
      } else if (action === "off") school.stop();
      else if (action === "retry") void school.refresh();
      else throw Error("無效的操作。");
    });
    handler("choose-network", (url) => {
      if (enabling || school.busy || !available().some(n => n.url === url))
        throw Error("請選擇此電腦的網路位址");
      const changedIP = school.saved && school.saved.ip !== new URL(url).hostname;
      const resume = !!(school.adapterLost || (changedIP && school.active && school.active.expiry > Date.now()));
      const reopen = !!school.browserRequested;
      if (changedIP || school.adapterLost) school.stop();
      // Choosing a new adapter must not restore a cancelled or failed attempt
      // on the next state poll. Do not modify persisted settings just to reset it.
      if (!school.saved && !school.active) {
        school.diagnostic = undefined;
        school.notice = "";
      }
      service.store.setSetting("shareOrigin", url);
      return { ...state(), resume, reopen };
    });
    handler("open-board", openTeachingSite);
    // 聯絡連結只允許固定的製作者信箱，不向 renderer 開放任意協定或外部網址。
    handler("contact-maker", () => shell.openExternal("mailto:coollinyoung@gmail.com"));
    // 系統瀏覽器無法讀取 app.asar 內部檔案；安裝版使用隨程式解封裝的離線說明。
    handler("open-help", () =>
      shell.openPath(
        app.isPackaged
          ? path.join(
              process.resourcesPath,
              "app.asar.unpacked",
              "src",
              "desktop",
              "help.html",
            )
          : path.join(__dirname, "help.html"),
      ),
    );
    handler("open-data", () => shell.openPath(directory));
    handler("copy", (value) => {
      if (typeof value !== "string" || value.length > 4096)
        throw Error("內容過長");
      clipboard.writeText(value);
    });
    const { DesktopDrive } = await import("../server/desktop-drive.mjs");
    const drive = new DesktopDrive(service.drive, (url) => shell.openExternal(url));
    handler("drive-status", () => {
      if (!service || app.isQuitting) throw Error("MyPad 即將重新啟動。");
      const result = drive.status();
      return { ...result, busy: result.busy || backupBusy };
    });
    handler("drive-authorize", (email) => drive.authorize(email));
    handler("drive-cancel", () => drive.cancel());
    handler("drive-pick", (email) => drive.authorize(email, true));
    handler("drive-list", (email, pageToken) => drive.list(email, pageToken));
    handler("drive-backup", (email, label) => drive.backup(email, label));
    handler("drive-restore", (email, fileId, checksum) => drive.restore(email, fileId, checksum));
    handler("drive-folder", (email) => drive.openFolder(email));
    handler("backup", async (label) => {
      backupBusy = true;
      try {
        const { keepCopy, vaultPath } = await import("../server/board-backup.mjs");
        const { backupDatePrefix } = await import("../server/drive-backups.mjs");
        const prefix = backupDatePrefix(new Date(), label);
        const { discardStage } = await import("../server/backup-archive.mjs");
        const parent = path.dirname(directory);
        const stage = fs.mkdtempSync(path.join(parent, ".mypad-server-"));
        try {
          const destination = path.join(stage, "server.zip");
          const result = await backupJob({ action: "export", directory, destination });
          const file = await keepCopy(directory, destination, prefix, 1, false);
          return { ...result, file: path.join(vaultPath(directory, false), file) };
        } finally { discardStage(stage, parent); }
      } finally {
        backupBusy = false;
      }
    });
    async function restoreBackup(folder = false, drive = null) {
      // 本機 ZIP、舊資料夾與 Drive 下載共用還原流程。先在旁邊解包驗證，再確認、停止服務、保留本機設定並切換資料。
      // 新增退出路徑時要區分服務是否已停止，並清理尚未使用的暫存資料。
      if (backupBusy || !service || app.isQuitting || !window || window.isDestroyed())
        throw Object.assign(Error("管理視窗忙碌中，請稍後再試。"), { code: "DRIVE_BUSY" });
      backupBusy = true;
      let prepared, drained = false, discardStage;
      try {
        const archive = await import("../server/backup-archive.mjs");
        const { preserveLocalConfiguration, activateBackup } = archive;
        discardStage = archive.discardStage;
        let source = drive?.source;
        if (!drive) {
          const result = await dialog.showOpenDialog(window, {
            title: folder ? "選擇舊版備份資料夾" : "匯入備份 ZIP",
            properties: [folder ? "openDirectory" : "openFile"],
            ...(folder
              ? {}
              : { filters: [{ name: "MyPad 完整備份", extensions: ["zip"] }] }),
          });
          if (result.canceled) return null;
          source = result.filePaths[0];
        }
        prepared = await backupJob({
          action: folder ? "folder" : "import",
          source,
          parent: path.dirname(directory),
        }, drive?.report);
        if (drive) {
          drive.discard();
          drive.check();
          drive.report("檢查通過。請在 MyPad 管理視窗確認還原，或按取消保留現況。");
          if (window.isMinimized()) window.restore();
          window.show();
          window.focus();
        }
        const answer = await dialog.showMessageBox(window, {
          type: "warning",
          buttons: ["取消", "還原並重新啟動"],
          defaultId: 0,
          cancelId: 0,
          title: "還原 MyPad 備份",
          message: "要以備份取代目前所有看板嗎？",
          detail: (drive ? "Google Drive／" + drive.file.name + "\n" : "") + `整機還原預演 · ${classTotals(service.store)}\n備份包含 ${prepared.boards} 個看板、${prepared.posts} 篇貼文、${prepared.comments} 則留言、${prepared.files} 份附件／背景。\n目前資料會另存保留，取消不會改動任何資料。\n帳號綁定會隨備份還原；登入狀態不會移植。新北帳號可直接重新登入；尚未轉換的舊帳號請由本機「舊帳號轉換」核對身分。\n請先請學生停止操作。`,
        });
        if (answer.response !== 1) return null;
        drive?.check();
        await service.prepareUpdate();
        drained = true;
        drive?.check();
        const localSettings = Object.fromEntries(
          ["shareOrigin"].map((key) => [key, service.store.setting(key)]),
        );
        preserveLocalConfiguration(
          prepared.stage,
          localSettings,
          null,
          prepared.ownerEmail,
        );
        await service.close();
        service = null;
        try {
          const previous = activateBackup(prepared.stage, directory);
          prepared = null;
          await dialog.showMessageBox(window, {
            type: "info",
            buttons: ["重新啟動 MyPad"],
            title: "還原完成",
            message: "所有看板已還原。",
            detail:
              "原資料另存於：\n" +
              previous +
              "\n重新啟動後請使用原帳號登入。新電腦的學生連線網址請重新分享。",
          });
        } catch (error) {
          dialog.showErrorBox(
            "還原未完成",
            "原資料已保留，程式將重新啟動。原因：" + error.message,
          );
        }
        if (prepared) {
          discardStage(prepared.stage, path.dirname(directory));
          prepared = null;
        }
        backupBusy = false;
        app.relaunch();
        app.exit(0);
      } finally {
        if (drained) service?.cancelUpdate();
        backupBusy = false;
        if (prepared) discardStage(prepared.stage, path.dirname(directory));
      }
    }
    handler("restore", () => restoreBackup());
    handler("restore-folder", () => restoreBackup(true));
    await window.loadFile(panel);
    // 更新輔助程序以隱藏視窗啟動；介面就緒後明確呈現，避免 Windows 沿用隱藏旗標。
    if (managementOnly) { window.show(); window.focus(); }
    // 桌面捷徑：服務就緒後直接進入網站；尚未設定任何登入方式時留在首次設定畫面。
    if (!managementOnly || pendingLaunch) {
      pendingLaunch = false;
      await openTeachingSite();
    }
    window.on("close", (event) => {
      if (backupBusy) {
        event.preventDefault();
        dialog.showMessageBox(window, {
          type: "info",
          message: "正在處理備份或還原，請等待完成後再結束 MyPad。",
        });
        return;
      }
      if (service && !app.isQuitting) {
        event.preventDefault();
        dialog
          .showMessageBox(window, {
            type: "question",
            buttons: ["繼續授課", "結束 MyPad"],
            defaultId: 0,
            cancelId: 0,
            message: "結束程式會中斷學生連線。",
            detail: "看板資料已保存在這台電腦，下次開啟可繼續使用。",
          })
          .then((r) => {
            if (r.response === 1) {
              app.isQuitting = true;
              app.quit();
            }
          });
      }
    });
  });
  app.on("before-quit", (event) => {
    if (backupBusy) {
      event.preventDefault();
      return;
    }
    if (service) {

      event.preventDefault();
      const current = service;
      service = null;
      current.close().finally(() => {
        app.isQuitting = true;
        app.quit();
      });
    }
  });
  app.on("window-all-closed", () => app.quit());
}

// 僅核對主程序持有的教室網址。只傳固定狀態，絕不接受前端提供的測試目標。
async function classHealth(root,folder,url,ips){
  const fs=await import('node:fs'), dns=await import('node:dns/promises'), tls=await import('node:tls');
  const report={adapter:ips.length>0,free:null,last:0,host:!!url,dns:'unknown',tls:'unknown'};
  try{const s=fs.statfsSync(root);report.free=Math.floor(s.bavail*s.bsize/1048576);}catch{}
  try{
    for(const name of fs.readdirSync(folder)){
      if(!/\.zip$/i.test(name))continue;
      const stat=fs.lstatSync(path.join(folder,name));
      if(stat.isFile()&&stat.size>0)report.last=Math.max(report.last,stat.mtimeMs);
    }
  }catch{}
  if(!url||!ips.length)return report;
  let timer;
  try{
    const target=new URL(url);
    if(target.protocol!=='https:')return report;
    const answers=await Promise.race([dns.lookup(target.hostname,{family:4,all:true}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),4500);})]);
    const selected=answers.filter(a=>ips.includes(a.address));
    report.dns=selected.length===0?'old':selected.length===answers.length?'ready':'mixed';
    if(report.dns!=='ready')return report;
    report.tls=await new Promise(resolve=>{
      const sock=tls.connect({host:selected[0].address,port:Number(target.port||443),servername:target.hostname,
        rejectUnauthorized:true});
      const end=code=>{sock.destroy();resolve(code);};
      sock.setTimeout(4500,()=>end('slow'));
      sock.once('secureConnect',()=>end('ready'));
      sock.once('error',e=>end(e.code==='ECONNREFUSED'?'refused':e.code==='ETIMEDOUT'?'slow':'invalid'));
    });
  }catch{report.dns='slow';}finally{clearTimeout(timer);}
  return report;
}
function classTotals(store) {
  const data=store.db.prepare('SELECT data FROM boards').all();
  const posts=data.flatMap(row=>JSON.parse(row.data).posts||[]);
  return '目前有 '+data.length+' 個看板、'+posts.length+' 篇貼文、'+
    posts.reduce((n,p)=>n+(p.comments?.length||0),0)+' 則留言、'+
    store.db.prepare('SELECT COUNT(*) AS n FROM files').get().n+' 份附件／背景。';
}
