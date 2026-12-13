/** 僅限由 desktop-drive-smoke.mjs 複製到隔離目錄的測試替身。 */
const { app, shell, dialog } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const home = path.join(__dirname, "isolated");
if (path.resolve(app.commandLine.getSwitchValue("user-data-dir")) !== home)
  throw Error("隔離測試目錄不符");
app.on("browser-window-created", (_, w) => {
  w.hide();
  w.show = () => {};
  w.focus = () => {};
});
globalThis.dialogs = [];
globalThis.confirmRestore = false;
app.relaunch = () => fs.writeFileSync(path.join(home, "relaunch.txt"), "yes");
dialog.showErrorBox = (title, message) => {
  console.error(title, message);
  app.exit(2);
};
dialog.showMessageBox = async (_w, opts) => {
  globalThis.dialogs.push(opts);
  return {
    response: opts.type === "warning" ? Number(globalThis.confirmRestore) : 0,
  };
};
shell.openExternal = async (url) => {
  globalThis.lastUrl = url;
};
const folders = [],
  files = [];
let upload;
const json = (data) => Response.json(data);
globalThis.fetch = async (url, options = {}) => {
  const u = new URL(url);
  if (u.hostname === "oauth2.googleapis.com")
    return json({
      access_token: "fixture",
      refresh_token: "fixture-refresh",
      scope: "https://www.googleapis.com/auth/drive.file",
      expires_in: 3600,
    });
  if (u.hostname !== "www.googleapis.com") throw Error("unexpected service");
  if (u.pathname.endsWith("/about"))
    return json({
      user: {
        displayName: "測試教師",
        emailAddress: "demo@example.test",
        permissionId: "test-teacher",
      },
    });
  if (u.pathname === "/drive/v3/files") {
    if (options.method === "POST") {
      folders.push({
        ...JSON.parse(options.body),
        id: "my_folder",
        ownedByMe: true,
        capabilities: { canAddChildren: true },
      });
      return json(folders.at(-1));
    }
    const q = u.searchParams.get("q");
    return json({
      files: q.includes("mypadRole") ? folders : files.map((f) => f.meta),
    });
  }
  if (u.pathname === "/upload/drive/v3/files") {
    if (options.method === "POST") {
      upload = JSON.parse(options.body);
      return new Response("", {
        headers: {
          location:
            "https://www.googleapis.com/upload/drive/v3/files?upload_id=test",
        },
      });
    }
    const data = Buffer.from(options.body);
    const meta = {
      ...upload,
      id: "backup_" + files.length,
      ownedByMe: true,
      size: String(data.length),
      createdTime: new Date().toISOString(),
      sha256Checksum: crypto.createHash("sha256").update(data).digest("hex"),
    };
    files.unshift({ meta, data });
    return json(meta);
  }
  const id = u.pathname.split("/").pop(),
    picked = id === "manual";
  const file = picked ? files[0] : files.find((f) => f.meta.id === id);
  if (!file) throw Error("unexpected file");
  if (u.searchParams.get("alt") === "media") return new Response(file.data);
  return json(
    picked
      ? { ...file.meta, id, name: "舊教材.zip", appProperties: {} }
      : file.meta,
  );
};
require(path.join(process.env.MYPAD_TEST_REPO, "src/desktop/main.cjs"));
