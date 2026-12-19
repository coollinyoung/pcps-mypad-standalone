import {mediaType,mediaAccess} from './media-policy.js';
/**
 * 【繁體中文註解版】分享視窗的總控制器
 * 整合連結、班級碼、QR、嵌入、圖片、PDF、CSV、Excel 與附件下載入口。
 * 分享網址以伺服器設定的公開入口為準，不從當前沙盒 iframe 位址拼接，避免多帳號回跳問題。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { createHighlightBadges } from "./post-highlights-client.js";
import { createContentTimestamps } from "./content-time.js";
import { attachmentBlob } from "./transfer-client.js";
import QRCode from "qrcode";
import { RasterPDF } from "./raster-pdf.js";
import { zipSync, strToU8 } from "fflate";
import {
  canonicalURL,
  embedCode,
  shareSnapshot,
  safeFilename,
  exportTables,
  csv,
  csvArchive,
  xlsx,
  attachmentBatches,
  orderedPosts,
} from "./share-data.js";
import { renderPages, paperSize, canvasBytes } from "./share-render.js";
import { setupShareInvitation } from "./share-invitation.js";
import { qrJoinCode, qrDownloadStamp, drawQRPoster } from "./share-qr.js";
import { setupQRProjection } from "./share-projection.js";

/**
 * setupSharing — 整合連結、班級碼、QR、嵌入、圖片、PDF、CSV、Excel 與附件下載入口。
 * 相依介面由主控制器注入；註冊事件後回傳同步／重置方法，讓登入切換與資料刷新能統一管理這個功能。
 */
export function setupSharing({ api, context, handle }) {
  const $ = (id) => document.getElementById(id),
    el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
  let url = "",
    epoch = 0,
    running = false,
    urls = [],
    slideIndex = 0,
    slideTimer = null,
    lastEmbedVersion = null,
    embedImages = null,
    embedURLs = [],
    embedGeneration = 0,
    qrReady = false,
    qrExportStamp = null,
    qrShownCode = null;
  function clearEmbed() {
    embedGeneration++;
    embedImages?.disconnect();
    embedURLs.forEach((u) => URL.revokeObjectURL(u));
    embedURLs = [];
  }
  const output = $("shareOutput"),
    status = $("shareStatus");
  const invitation = setupShareInvitation({ context, getURL: () => url });
  const projection = setupQRProjection({ context, ready: () => qrReady });
  const message = (text) => {
    status.textContent = text;
  };
  function clearOutput() {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    output.replaceChildren();
  }
  async function offer(bytes, name, mime, auto = true, verify = () => {}) {
    const generation = epoch,
      blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime }),
      href = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error("下載檔案準備失敗。"));
        reader.readAsDataURL(blob);
      });
    if (generation !== epoch) return;
    verify();
    const a = el("a", "share-download", "下載 " + name);
    a.href = href;
    a.target = "_blank";
    a.download = name;
    output.append(a);
    const fallback = el("button", "quiet small", "未開始下載？另開下載頁");
    fallback.onclick = () => {
      try {
        verify();
      } catch (e) {
        message(e.message);
        return;
      }
      const win = window.open("about:blank", "_blank");
      if (!win) {
        message("瀏覽器未開啟下載頁，請允許此看板的彈出式視窗後再試。");
        return;
      }
      const doc = win.document;
      doc.title = "下載 " + name;
      const main = doc.createElement("main");
      main.style.cssText =
        "max-width:700px;margin:70px auto;padding:30px;font:18px/1.8 system-ui;color:#254d43";
      const title = doc.createElement("h1");
      title.textContent = "檔案已準備好";
      const note = doc.createElement("p");
      note.textContent = "點選下方按鈕保存 " + name + "，下載後可關閉此分頁。";
      const link = doc.createElement("a");
      link.href = href;
      link.download = name;
      link.target = "_self";
      link.textContent = "下載檔案";
      link.style.cssText =
        "display:inline-block;background:#176b70;color:white;padding:12px 24px;border-radius:10px;text-decoration:none";
      main.append(title, note, link);
      doc.body.replaceChildren(main);
    };
    output.append(fallback);
    if (auto) a.click();
    return a;
  }

  function reset() {
    projection.reset();
    invitation.reset();
    qrReady = false;
    qrExportStamp = null;
    qrShownCode = null;
    $("qrJoinCodePanel").hidden = true;
    $("qrJoinCode").textContent = "";
    $("qrCodeStatus").textContent = "";
    clearEmbed();
    epoch++;
    running = false;
    clearInterval(slideTimer);
    slideTimer = null;
    lastEmbedVersion = null;
    $("shareDialog").close();
    $("shareButton").hidden = true;
    $("classAccessButton").hidden = true;
    $("embedViewer").hidden = true;
    clearOutput();
    $("attachmentParts").replaceChildren();
    url = "";
  }
  async function getURL() {
    if (url) return url;
    url = canonicalURL(
      window.MYPAD_DEMO
        ? location.href
        : (await api("getShareInfo", context().token)).url,
    );
    return url;
  }
  async function copy(text, field) {
    try {
      await navigator.clipboard.writeText(text);
      message("已複製。");
    } catch {
      field.value = text;
      field.focus();
      field.select();
      message("請按 Ctrl+C，或長按選取內容複製。");
    }
  }
  function show(name) {
    $("shareDialog").dataset.view = name;
    $("shareHome").hidden = name !== "home";
    $("shareQR").hidden = name !== "qr";
    $("shareEmbed").hidden = name !== "embed";
    $("shareExport").hidden = name !== "export";
    $("shareBack").hidden = name === "home";
    $("shareTitle").textContent = {
      home: "分享此看板",
      qr: qrJoinCode(context(), !!document.body.dataset.embed)
        ? "班級 QR 碼"
        : "看板 QR 碼",
      embed: "嵌入此看板",
      export: "匯出看板",
    }[name];
    message("");
  }
  function snapshot() {
    const b = shareSnapshot(context().board);
    if ($("exportSection").value)
      b.posts = b.posts.filter((p) => p.sectionId === $("exportSection").value);
    return b;
  }
  function options() {
    return {
      layout: $("exportLayout").value,
      paper: $("exportPaper").value,
      landscape: $("exportOrientation").value === "landscape",
      images: $("exportImages").checked,
      comments: $("exportComments").checked,
    };
  }
  function busy(value) {
    running = value;
    $("shareDialog")
      .querySelectorAll(
        "[data-share-action],#generateExport,#previewExport,#exportSection,#exportFormat,#exportLayout,#exportPaper,#exportOrientation,#exportImages,#exportComments",
      )
      .forEach((n) => (n.disabled = value));
    $("cancelExport").hidden = !value;
    syncQR();
  }
  async function task(work) {
    if (running) return;
    const generation = ++epoch,
      token = context().token;
    const check = () => {
      if (generation !== epoch || token !== context().token)
        throw Error("操作已取消。");
    };
    qrExportStamp = null;
    busy(true);
    clearOutput();
    try {
      await work(check, token);
      check();
    } catch (e) {
      if (generation === epoch) {
        message(e.message || "產生失敗，請重試。");
        if (e.code === "LOGIN_REQUIRED") handle(e);
      }
    } finally {
      if (generation === epoch) busy(false);
    }
  }
  const blobFrom = (r) =>
    new Blob([Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0))], {
      type: r.mime,
    });
  function assetReader(token, check) {
    return async (p, a) => {
      check();
      return attachmentBlob(api, token, p.id, a.id, { check });
    };
  }
  async function open(view = "home") {
    const token = context().token,
      generation = epoch;
    try {
      await getURL();
      if (
        token !== context().token ||
        generation !== epoch ||
        !context().identity ||
        !context().board ||
        document.body.dataset.embed
      )
        return;
      invitation.sync();
      $("shareURL").value = url;
      $("shareWho").textContent =
        context().identity.name +
        " · " +
        (context().board.role === "teacher" ? "看板老師" : "班級成員");
      clearOutput();
      show(view);
      $("shareDialog").showModal();
      $("closeShare").focus();
      if (view === "qr") await qr();
    } catch (e) {
      handle(e);
    }
  }
  function syncQR() {
    // 已產生的圖片可能仍帶著上一次的班級代碼。代碼或分享目標改變後，要讓舊下載失效並提示教師重取。
    projection.sync();
    const c = context(),
      embed = !!document.body.dataset.embed,
      teacher = !embed && !!c.identity && c.board?.role === "teacher",
      code = qrJoinCode(c, embed),
      stamp = qrDownloadStamp(c, url, embed);
    $("qrJoinCodePanel").hidden = !teacher;
    $("qrJoinCode").textContent = teacher ? code || "讀取中…" : "";
    if (qrShownCode !== code) {
      $("qrCodeStatus").textContent =
        teacher && qrShownCode ? "班級代碼已更新，請重新下載 QR 碼圖片。" : "";
      qrShownCode = code;
    }
    if (qrExportStamp && qrExportStamp !== stamp) {
      qrExportStamp = null;
      clearOutput();
      if (!$("shareQR").hidden)
        message(teacher ? "班級代碼已更新，請重新下載。" : "");
    }
    for (const id of ["downloadQRImage", "downloadQRPDF"])
      $(id).disabled = running || !qrReady || !c.board || (teacher && !code);
  }
  async function qr() {
    const token = context().token,
      generation = epoch;
    await getURL();
    if (
      token !== context().token ||
      generation !== epoch ||
      !$("shareDialog").open
    )
      return;
    show("qr");
    qrReady = false;
    syncQR();
    await QRCode.toCanvas($("qrCanvas"), url, {
      width: 800,
      margin: 4,
      errorCorrectionLevel: "M",
    });
    if (token !== context().token || generation !== epoch) return;
    $("qrCanvas").style.width = "100%";
    $("qrCanvas").style.height = "auto";
    qrReady = true;
    syncQR();
  }
  function codes() {
    for (const mode of ["board", "preview", "slides"])
      $("embed-" + mode).value = embedCode(
        url,
        mode,
        $("embedSize").value,
        $("embedAutoplay").checked,
      );
  }
  function exportScreen(format) {
    $("attachmentParts").replaceChildren();
    show("export");
    $("exportFormat").value = format;
    $("exportSection").replaceChildren();
    const all = el("option", "", "全部欄位");
    all.value = "";
    $("exportSection").append(all);
    for (const s of context().board.sections) {
      const opt = el("option", "", s.name);
      opt.value = s.id;
      $("exportSection").append(opt);
    }
    formatChanged();
    $("exportPreview").replaceChildren();
  }
  function formatChanged() {
    $("attachmentParts").replaceChildren();
    const format = $("exportFormat").value,
      visual = ["pdf", "png"].includes(format);
    $("visualSettings").hidden = !visual;
    $("previewExport").hidden = !visual;
    $("exportHelp").textContent = {
      pdf: "產生可下載的 PDF。中文以影像保存；長文會自動接續到下一頁。",
      png: "依選擇的版面產生 PNG；多頁會每 8 頁打包成一個 ZIP。",
      csv: "下載貼文 CSV，另提供包含留言、附件索引與投票結果的 CSV 壓縮檔。",
      xlsx: "產生 Excel 活頁簿，含貼文、留言、附件索引、投票四張工作表。",
      files:
        "下載已發布貼文的附件。一般附件每份 ZIP 約 20 MB；大型附件獨立一包，影音單檔最多 1 GB。請逐一下載；外部網址列在清單中。",
    }[format];
  }
  async function generate() {
    // 匯出前固定看板快照與格式，避免分批讀取附件時，畫面更新使檔名和貼文資料分屬不同版本。
    const b = snapshot(),
      opts = options(),
      format = $("exportFormat").value,
      base = safeFilename(b.title);
    await task(async (check, token) => {
      message("正在產生，請保持這個視窗開啟…");
      if (format === "csv") {
        await offer(
          strToU8(csv(exportTables(b).貼文)),
          base + ".csv",
          "text/csv;charset=utf-8",
        );
        await offer(
          csvArchive(b),
          base + "-完整表格.zip",
          "application/zip",
          false,
        );
      } else if (format === "xlsx")
        await offer(
          xlsx(b),
          base + ".xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
      else if (format === "files") {
        const batches = attachmentBatches(b).map(batch=>batch.filter(({asset})=>!mediaType(asset)||mediaAccess(context().board,context().board.role==='teacher','download'))).filter(batch=>batch.length);
        $("attachmentParts").replaceChildren();
        if (!batches.length) {
          message("目前沒有可下載的附件。");
          return;
        }
        batches.forEach((batch, i) => {
          const button = el(
            "button",
            "secondary",
            "產生附件包 " +
              (i + 1) +
              " / " +
              batches.length +
              "（" +
              batch.length +
              " 個檔案）",
          );
          button.onclick = () =>
            task(async (check, token) => {
              const files = {},
                report = [];
              let failed = 0;
              for (const [n, { post, asset, path }] of batch.entries()) {
                check();
                message("讀取附件 " + (n + 1) + " / " + batch.length + "…");
                try {
                  files[path] = new Uint8Array(
                    await (
                      await assetReader(token, check)(post, asset)
                    ).arrayBuffer(),
                  );
                  report.push([path, "成功"]);
                } catch (e) {
                  check();
                  failed++;
                  report.push([path, "未下載：" + (e.message || "讀取失敗")]);
                }
              }
              check();
              files["下載清單.csv"] = strToU8(
                csv([["檔案", "結果"], ...report]),
              );
              files["外部連結.txt"] = strToU8(
                orderedPosts(b)
                  .flatMap((p) => p.links.map((l) => p.title + "\n" + l))
                  .join("\n\n"),
              );
              await offer(
                zipSync(files, { level: 0 }),
                base + "-附件-" + (i + 1) + ".zip",
                "application/zip",
              );
              button.textContent =
                "重新產生附件包 " + (i + 1) + " / " + batches.length;
              message(
                failed
                  ? "已產生；" + failed + " 個附件失敗，請查看下載清單。"
                  : "第 " + (i + 1) + " 包完成，請確認下載後再產生下一包。",
              );
            });
          $("attachmentParts").append(button);
        });
        message(
          "共 " +
            batches.length +
            " 包。請依序點選下方按鈕，每次產生一包以節省裝置記憶體。",
        );
        return;
      } else {
        let warnings = 0,
          pages = 0,
          pdf,
          part = {},
          partNo = 1;
        opts.onWarning = () => warnings++;
        for await (const canvas of renderPages(
          b,
          opts,
          assetReader(token, check),
          check,
        )) {
          check();
          pages++;
          message("正在產生第 " + pages + " 頁…");
          if (format === "pdf") {
            if (!pdf)
              pdf = new RasterPDF(...paperSize(opts.paper, opts.landscape));
            pdf.addCanvas(canvas);
          } else {
            part[String(pages).padStart(3, "0") + ".png"] =
              await canvasBytes(canvas);
            if (Object.keys(part).length === 8) {
              await offer(
                zipSync(part, { level: 0 }),
                base + "-圖片-" + partNo++ + ".zip",
                "application/zip",
                false,
              );
              part = {};
            }
          }
          await new Promise((r) => setTimeout(r, 0));
        }
        check();
        if (pdf) await offer(pdf.blob(), base + ".pdf", "application/pdf");
        else if (Object.keys(part).length) {
          if (pages === 1)
            await offer(Object.values(part)[0], base + ".png", "image/png");
          else
            await offer(
              zipSync(part, { level: 0 }),
              base + "-圖片-" + partNo + ".zip",
              "application/zip",
              false,
            );
        }
        message(
          "已產生 " +
            pages +
            " 頁。" +
            (warnings
              ? " " + warnings + " 個圖片預覽無法讀取，已保留附件名稱。"
              : ""),
        );
        return;
      }
      message("匯出完成，可由下方連結再次下載。");
    });
  }
  async function preview() {
    const b = snapshot(),
      opts = options();
    await task(async (check, token) => {
      message("正在產生第一頁預覽…");
      const pages = renderPages(b, opts, assetReader(token, check), check),
        first = await pages.next();
      await pages.return();
      check();
      $("exportPreview").replaceChildren(first.value);
      message("第一頁預覽。完整匯出會包含所有頁面。");
    });
  }
  async function qrDownload(pdf) {
    if (!qrReady) return;
    await task(async (check) => {
      await document.fonts.ready;
      check();
      const c = context(),
        embed = !!document.body.dataset.embed,
        code = qrJoinCode(c, embed);
      if (c.board?.role === "teacher" && !code)
        throw Error("班級代碼尚未載入，請稍後再下載。");
      const stamp = qrDownloadStamp(c, url, embed),
        verify = () => {
          check();
          if (
            stamp !==
            qrDownloadStamp(context(), url, !!document.body.dataset.embed)
          )
            throw Error("班級代碼已更新，請重新下載。");
        };
      const poster = drawQRPoster($("qrCanvas"), code),
        name = "MyPad-QR" + (code ? "-" + code : "");
      qrExportStamp = stamp;
      if (pdf) {
        const page = document.createElement("canvas");
        page.width = 960;
        page.height = 1358;
        const ctx = page.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 960, 1358);
        ctx.drawImage(poster, 0, (1358 - poster.height) / 2);
        const doc = new RasterPDF();
        doc.addCanvas(page);
        await offer(doc.blob(), name + ".pdf", "application/pdf", true, verify);
      } else {
        const bytes = await canvasBytes(poster);
        verify();
        await offer(bytes, name + ".png", "image/png", true, verify);
      }
      verify();
      message(code ? "QR 碼與班級代碼 " + code + " 已產生。" : "QR 碼已產生。");
    });
  }
  $("shareButton").onclick = () => open();
  $("classAccessButton").onclick = () => open("qr");
  $("closeShare").onclick = () => $("shareDialog").close();
  $("shareBack").onclick = () => show("home");
  $("shareDialog").addEventListener("close", () => {
    epoch++;
    busy(false);
  });
  $("cancelExport").onclick = () => {
    epoch++;
    busy(false);
    message("已取消；已產生的檔案仍可下載。");
  };
  $("shareDialog").addEventListener("click", async (e) => {
    const button = e.target.closest("[data-share-action]");
    if (!button) return;
    try {
      const action = button.dataset.shareAction;
      if (action === "copy") await copy(await getURL(), $("shareURL"));
      else if (action === "qr") await qr();
      else if (action === "embed") {
        await getURL();
        codes();
        show("embed");
      } else if (action === "native") {
        if (navigator.share) {
          try {
            await navigator.share({
              title: context().board.title,
              url: await getURL(),
            });
            message("已開啟系統分享。");
          } catch (e) {
            if (e.name === "AbortError") return;
            await copy(await getURL(), $("shareURL"));
          }
        } else await copy(await getURL(), $("shareURL"));
      } else exportScreen(action);
    } catch (e) {
      message(e.message || "無法開啟，請重試。");
    }
  });
  for (const mode of ["board", "preview", "slides"])
    $("copy-embed-" + mode).onclick = () =>
      copy($("embed-" + mode).value, $("embed-" + mode));
  $("embedSize").onchange = codes;
  $("embedAutoplay").onchange = codes;
  $("downloadQRImage").onclick = () => qrDownload(false);
  $("downloadQRPDF").onclick = () => qrDownload(true);
  $("exportFormat").onchange = formatChanged;
  $("generateExport").onclick = generate;
  $("previewExport").onclick = preview;
  function sync() {
    invitation.sync();
    syncQR();
    $("classAccessButton").hidden =
      !context().board || !!document.body.dataset.embed;
    $("classAccessLabel").textContent =
      context().board?.role === "teacher" ? "班級 QR 碼" : "看板 QR 碼";
    if (document.body.dataset.embed) return;
    $("shareButton").hidden = !context().board;
    if (!url && context().board)
      getURL()
        .then(() => {
          invitation.sync();
          syncQR();
        })
        .catch(() => {});
  }
  function renderEmbed(board, mode) {
    $("loginPanel").hidden = true;
    $("joinPanel").hidden = true;
    $("accountName").textContent = context().identity.displayName || context().identity.loginProfile?.name || context().identity.name;
    $("logoutButton").hidden = false;
    $("boardTitle").textContent = board.title;
    $("description").textContent = board.description;
    $("embedViewer").hidden = false;
    const key = board.version + ':' + board.posts.map((p) => p.id).join(',');
    if (lastEmbedVersion === key) return;
    lastEmbedVersion = key;
    const b = board,
      posts = orderedPosts(b),
      target = $("embedContent");
    const draw = () => {
      // 嵌入頁面等圖片進入可見範圍才讀取。重繪時須斷開舊的觀察器，也要避免前一次讀取完成後覆蓋新卡片。
      clearEmbed();
      const gen = embedGeneration,
        token = context().token;
      target.replaceChildren();
      embedImages = new IntersectionObserver(
        (entries) =>
          entries.forEach(async (entry) => {
            if (!entry.isIntersecting) return;
            embedImages.unobserve(entry.target);
            const { post, asset } = entry.target.assetInfo;
            try {
              const data = await attachmentBlob(api, token, post.id, asset.id);
              if (
                gen !== embedGeneration ||
                token !== context().token ||
                !entry.target.isConnected
              )
                return;
              const href = URL.createObjectURL(data);
              embedURLs.push(href);
              const img = el("img");
              img.src = href;
              img.alt = asset.name;
              entry.target.prepend(img);
            } catch {}
          }),
        { rootMargin: "50px" },
      );
      const shown =
        mode === "preview"
          ? posts.slice(0, 3)
          : mode === "slides"
            ? posts.length
              ? [posts[slideIndex % posts.length]]
              : []
            : posts;
      for (const p of shown) {
        const card = el("article", "embedded-card");
        card.append(
          createHighlightBadges(p),
          el(
            "small",
            "",
            b.sections.find((s) => s.id === p.sectionId)?.name || "",
          ),
          el("h2", "", p.title),
          el("p", "", p.body),
          el("small", "", p.authorName + " · " + p.likeCount + " 個讚"),
          createContentTimestamps(p),
        );
        if (p.poll)
          card.append(
            el(
              "p",
              "",
              p.poll.options
                .map((o) => o.label + "：" + o.count + " 票")
                .join("　"),
            ),
          );
        for (const link of p.links) {
          try {
            const u = new URL(link);
            if (!["https:", "http:"].includes(u.protocol)) continue;
            const a = el("a", "card-link", u.hostname);
            a.href = u.href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            card.append(a);
          } catch {}
        }
        for (const a of p.attachments) {
          if(mediaType(a))continue;
          const wrap = el("div", "embedded-file"),
            button = el("button", "secondary small", "下載 " + a.name);
          button.onclick = async () => {
            button.disabled = true;
            try {
              const r = await attachmentBlob(api, token, p.id, a.id);
              if (gen !== embedGeneration || token !== context().token) return;
              const href = URL.createObjectURL(r);
              embedURLs.push(href);
              const link = el("a");
              link.href = href;
              link.target = "_blank";
              link.download = a.name;
              link.click();
            } catch (e) {
              handle(e);
            } finally {
              button.disabled = false;
            }
          };
          wrap.append(button);
          card.append(wrap);
          if (
            a.size <= 5 * 1024 * 1024 &&
            /^image\/(png|jpeg|webp|gif)$/.test(a.mime)
          ) {
            wrap.assetInfo = { post: p, asset: a };
            embedImages.observe(wrap);
          }
        }
        if (p.comments.length) {
          const discussion = el("details"),
            summary = el(
              "summary",
              "",
              "留言與回覆（" +
                p.comments.filter((c) => !c.deleted).length +
                "）",
            );
          discussion.append(summary);
          for (const c of p.comments) {
            const comment = el("div", "embedded-comment");
            comment.append(
              el(
                "p",
                "",
                c.deleted
                  ? "[這則留言已刪除]"
                  : (c.parentId ? "↳ " : "") +
                      c.authorName +
                      "：" +
                      c.body +
                      " ♡ " +
                      c.likeCount,
              ),
            );
            if (!c.deleted)
              comment.append(createContentTimestamps(c, "comment"));
            discussion.append(comment);
          }
          card.append(discussion);
        }
        target.append(card);
      }
      if (!shown.length) target.append(el("p", "", "目前沒有已發布的貼文。"));
      $("slidePosition").textContent = posts.length
        ? (slideIndex % posts.length) + 1 + " / " + posts.length
        : "0 / 0";
    };
    $("slideControls").hidden = mode !== "slides";
    $("embedContent").dataset.mode = mode;
    $("slidePrevious").onclick = () => {
      slideIndex = (slideIndex - 1 + posts.length) % Math.max(1, posts.length);
      draw();
    };
    $("slideNext").onclick = () => {
      slideIndex++;
      draw();
    };
    clearInterval(slideTimer);
    let playing =
      $("slidePlay").getAttribute("aria-pressed") === "true" ||
      document.body.dataset.autoplay === "1";
    document.body.dataset.autoplay = "0";
    const playback = () => {
      clearInterval(slideTimer);
      $("slidePlay").setAttribute("aria-pressed", String(playing));
      $("slidePlay").textContent = playing ? "暫停播放" : "自動播放";
      if (playing)
        slideTimer = setInterval(() => {
          if (!document.hidden) {
            slideIndex++;
            draw();
          }
        }, 5000);
    };
    $("slidePlay").onclick = () => {
      playing = !playing;
      playback();
    };
    if (mode === "slides") playback();
    draw();
    getURL()
      .then((u) => {
        $("openFullBoard").href = u;
      })
      .catch(() => {});
  }
  return { sync, reset, renderEmbed };
}
