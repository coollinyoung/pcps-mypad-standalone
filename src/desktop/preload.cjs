// Renderer 僅取得列出的操作，不能存取 Node、任意檔案、任意 URL 或執行命令。
const { contextBridge, ipcRenderer } = require("electron");
// 新增桌面功能時需在此列出允許傳遞的參數，並在 main.cjs 註冊對應 handler，讓來源與忙碌狀態檢查都生效。
contextBridge.exposeInMainWorld(
  "desktop",
  Object.freeze({
    state: () => ipcRenderer.invoke("state"),
    updateState: () => ipcRenderer.invoke('update-state'),
    checkUpdate: () => ipcRenderer.invoke('update-check'),
    downloadUpdate: () => ipcRenderer.invoke('update-download'),
    installUpdate: () => ipcRenderer.invoke('update-install'),
    updateFolder: () => ipcRenderer.invoke('update-folder'),
    updateBackups: () => ipcRenderer.invoke('update-backups'),
    onShowUpdates: (callback) => {
      if (typeof callback !== 'function') return;
      ipcRenderer.on('show-updates', () => callback());
    },
    onUpdateProgress: (callback) => {
      if (typeof callback !== 'function') return;
      ipcRenderer.on('update-progress', (_event, value) => callback(value));
    },
    trustHttps: () => ipcRenderer.invoke("trust-https"),
    exportHttps: () => ipcRenderer.invoke("export-https"),
    copyLoginDiagnostics: () => ipcRenderer.invoke("copy-login-diagnostics"),
    prepareMigration: (sub) => ipcRenderer.invoke("prepare-migration", sub),
    openMigration: (sub) => ipcRenderer.invoke("open-migration", sub),
    confirmMigration: (id) => ipcRenderer.invoke("confirm-migration", id),
    cancelMigration: (id) => ipcRenderer.invoke("cancel-migration", id),
    setupNtpc: () => ipcRenderer.invoke("setup-ntpc"),
    openBoard: () => ipcRenderer.invoke("open-board"),
    chooseNetwork: (url) => ipcRenderer.invoke("choose-network", url),
    openHelp: () => ipcRenderer.invoke("open-help"),
    openData: () => ipcRenderer.invoke("open-data"),
    driveStatus: () => ipcRenderer.invoke("drive-status"),
    driveAuthorize: (email) => ipcRenderer.invoke("drive-authorize", email),
    driveCancel: () => ipcRenderer.invoke("drive-cancel"),
    drivePick: (email) => ipcRenderer.invoke("drive-pick", email),
    driveList: (email, pageToken) => ipcRenderer.invoke("drive-list", email, pageToken),
    driveBackup: (email) => ipcRenderer.invoke("drive-backup", email),
    driveRestore: (email, fileId, checksum) => ipcRenderer.invoke("drive-restore", email, fileId, checksum),
    driveFolder: (email) => ipcRenderer.invoke("drive-folder", email),
    backup: () => ipcRenderer.invoke("backup"),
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
