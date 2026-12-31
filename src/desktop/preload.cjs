// Renderer 僅取得列出的操作，不能存取 Node、任意檔案、任意 URL 或執行命令。
const { contextBridge, ipcRenderer } = require("electron");
// 新增桌面功能時需在此列出允許傳遞的參數，並在 main.cjs 註冊對應 handler，讓來源與忙碌狀態檢查都生效。
contextBridge.exposeInMainWorld(
  "desktop",
  Object.freeze({
    classHealth: () => ipcRenderer.invoke('class-health'),
    state: (rescan) => ipcRenderer.invoke("state", rescan === true),
    updateState: () => ipcRenderer.invoke('update-state'),
    checkUpdate: () => ipcRenderer.invoke('update-check'),
    downloadUpdate: () => ipcRenderer.invoke('update-download'),
    installUpdate: () => ipcRenderer.invoke('update-install'),
    updateFolder: () => ipcRenderer.invoke('update-folder'),
    updateBackups: () => ipcRenderer.invoke('update-backups'),
    onUpdateProgress: (callback) => {
      if (typeof callback !== 'function') return;
      ipcRenderer.on('update-progress', (_event, value) => callback(value));
    },
    copyLoginDiagnostics: () => ipcRenderer.invoke("copy-login-diagnostics"),
    prepareMigration: (sub) => ipcRenderer.invoke("prepare-migration", sub),
    openMigration: (sub) => ipcRenderer.invoke("open-migration", sub),
    confirmMigration: (id) => ipcRenderer.invoke("confirm-migration", id),
    cancelMigration: (id) => ipcRenderer.invoke("cancel-migration", id),
    setupNtpc: vault => ipcRenderer.invoke("setup-ntpc", vault),
    openBoard: () => ipcRenderer.invoke("open-board"),
    school: (action, url) => ipcRenderer.invoke("school", action, url),
    onAdapterChanged: (fn) => ipcRenderer.on("adapter-changed", () => fn()),
    chooseNetwork: (url) => ipcRenderer.invoke("choose-network", url),
    openHelp: () => ipcRenderer.invoke("open-help"),
    openData: () => ipcRenderer.invoke("open-data"),
    driveStatus: () => ipcRenderer.invoke("drive-status"),
    driveAuthorize: (email) => ipcRenderer.invoke("drive-authorize", email),
    driveCancel: () => ipcRenderer.invoke("drive-cancel"),
    drivePick: (email) => ipcRenderer.invoke("drive-pick", email),
    driveList: (email, pageToken) => ipcRenderer.invoke("drive-list", email, pageToken),
    driveBackup: (email, label) => ipcRenderer.invoke("drive-backup", email, label),
    driveRestore: (email, fileId, checksum) => ipcRenderer.invoke("drive-restore", email, fileId, checksum),
    driveFolder: (email) => ipcRenderer.invoke("drive-folder", email),
    backup: (label) => ipcRenderer.invoke("backup", label),
    restore: () => ipcRenderer.invoke("restore"),
    restoreFolder: () => ipcRenderer.invoke("restore-folder"),
    onBackupProgress: (callback) => {
      if (typeof callback !== "function") return;
      ipcRenderer.on("backup-progress", (_event, message) =>
        callback(String(message)),
      );
    },
    copy: (value) => ipcRenderer.invoke("copy", value),
  }),
);
