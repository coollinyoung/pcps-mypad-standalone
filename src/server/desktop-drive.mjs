/**
 * Windows 管理視窗既有的本機完整備份權限，只能用於此安裝的授課教師。
 * 實例只存在主程序，網路請求不能指定教師、取得憑證或建立瀏覽器 session。
 */
import { randomId } from "./database.mjs";
import { fail } from "../web/core.js";

export class DesktopDrive {
  #drive;
  #open;
  sessionKey = randomId();

  constructor(drive, open) {
    this.#drive = drive;
    this.#open = open;
  }

  ownerFor(drive) {
    // 桌面只能使用本機擁有者的備份。畫面選定的電子郵件只是核對值，真正身分從主機設定取得。
    const owner = this.#drive.store.setting("owner");
    if (
      drive !== this.#drive ||
      !owner ||
      !drive.auth.links.providers(owner).includes("ntpc")
    )
      fail("DRIVE_OWNER", "請先在教學空間完成新北教師登入或舊帳號轉換。");
    return owner;
  }

  status() {
    const drive = this.#drive;
    const owner = drive.store.setting("owner");
    if (!owner || !drive.auth.links.providers(owner).includes("ntpc"))
      return { setup: owner ? "migration" : "login" };
    const { available, account, pending, backup, restore } = drive.status(
      this,
      true,
    );
    return {
      available,
      ownerName: owner.name,
      email: account?.email || "",
      pending,
      restore,
      backup: backup && {
        status: backup.status,
        message: backup.message,
        hasFolder: !!(backup.status === "done" && backup.folder?.id),
      },
      busy: !!(
        drive.starting.size ||
        drive.jobs.size ||
        drive.imports.size ||
        restore?.status === "running"
      ),
    };
  }

  #check(email, requireAccount = true) {
    const state = this.status();
    if (state.setup) fail("DRIVE_OWNER", "請先完成新北教師登入。");
    if (!state.available)
      fail("DRIVE_CONFIG", "此安裝包尚未啟用 Google Drive，請聯絡維護者。");
    if (state.email !== email || (requireAccount && !state.email))
      fail("DRIVE_CHANGED", "Drive 帳號已變更，請確認後重試。");
    if (state.busy) fail("DRIVE_BUSY", "正在處理備份或教材，請稍後重試。");
    return state;
  }

  async authorize(email, pick = false) {
    // 桌面授權與在瀏覽器登入課程分開。選取既有 ZIP 與一般授權共用入口，但後續操作不同。
    this.#check(email, pick);
    const { url } = await this.#drive.begin(this, {
      local: true,
      pick: pick ? "backup" : false,
      switchAccount: !pick && !!email,
    });
    try {
      const dest = new URL(url);
      if (
        dest.origin !== "https://accounts.google.com" ||
        dest.pathname !== "/o/oauth2/v2/auth"
      )
        throw Error("無效的 Google 授權位置。");
      await this.#open(dest.href);
    } catch {
      this.cancel();
      fail("DRIVE_OPEN", "無法開啟 Google 授權頁，請確認預設瀏覽器後再試。");
    }
  }

  cancel() {
    for (const request of this.#drive.pending.values()) {
      if (
        request.sessionHash === this.sessionKey &&
        ["waiting", "processing"].includes(request.status)
      )
        this.#drive.stop(request);
    }
  }

  list(email, pageToken) {
    this.#check(email);
    return this.#drive.listBackups(this, true, pageToken);
  }

  async backup(email, label) {
    this.#check(email);
    await this.#drive.startBackup(this, randomId(), label);
  }

  restore(email, fileId, checksum) {
    this.#check(email);
    this.#drive.startRestore(this, true, { fileId, checksum });
  }

  async openFolder(email) {
    this.#check(email);
    const job = this.#drive.status(this, true).backup;
    if (
      job?.status !== "done" ||
      !/^[A-Za-z0-9_-]{1,200}$/.test(job.folder?.id || "")
    )
      fail("DRIVE_FOLDER", "沒有可開啟的備份資料夾。");
    await this.#open("https://drive.google.com/drive/folders/" + job.folder.id);
  }
}
