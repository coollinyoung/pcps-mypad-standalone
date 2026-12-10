/** 備份 I/O 置於獨立工作執行緒，壓縮、校驗大檔時不阻塞桌面或學生服務。 */
import { parentPort, workerData } from "node:worker_threads";
import {
  exportBackupZip,
  prepareBackupZip,
  prepareBackupFolder,
} from "../server/backup-archive.mjs";
try {
  const progress = (message) => parentPort.postMessage({ progress: message });
  const result =
    workerData.action === "export"
      ? await exportBackupZip(
          workerData.directory,
          workerData.destination,
          progress,
        )
      : workerData.action === "folder"
        ? prepareBackupFolder(workerData.source, workerData.parent)
        : await prepareBackupZip(
            workerData.source,
            workerData.parent,
            progress,
          );
  parentPort.postMessage({ result });
} catch (error) {
  parentPort.postMessage({ error: error.message });
}
