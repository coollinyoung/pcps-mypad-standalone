/** 教師一鍵產生簡報；本機分享與課後 Drive 分享分開且明確確認。 */
import QRCode from "qrcode";
import {
  generatePresentation,
  presentationImage,
} from "./presentation-render.js";
import { bytesToBase64 } from "./course-archive.js";
export function setupPresentations({ api, context, handle }) {
  const $ = (id) => document.getElementById(id),
    dialog = $("presentationDialog");
  let busy = false,
    epoch = 0,
    current = null;
  const allowed = () =>
    !!context().token &&
    context().board?.isBoardOwner === true &&
    !context().board?.studentView &&
    !context().board?.deleted &&
    !context().home?.active &&
    !document.body.dataset.embed;
  const message = (value) => {
    $("presentationStatus").textContent = value;
  };
  const controls = () => {
    for (const e of dialog.querySelectorAll("button,input,select"))
      e.disabled = busy;
  };
  function sync() {
    $("presentationButton").hidden = $("presentationMenuButton").hidden =
      !allowed();
    if (!allowed() && dialog.open) reset();
  }
  function reset() {
    epoch++;
    busy = false;
    current = null;
    dialog.close();
    $("presentationResult").hidden = true;
    $("presentationHistory").replaceChildren();
    controls();
    syncButtons();
  }
  function syncButtons() {
    $("presentationButton").hidden = $("presentationMenuButton").hidden =
      !allowed();
  }
  async function task(work) {
    // 讀取圖片和產生簡報可能跨越幾次畫面操作。工作中透過 check 核對登入與權限，離開後不要再顯示舊結果。
    if (busy || !allowed()) return;
    busy = true;
    controls();
    const run = ++epoch,
      token = context().token;
    const check = () => {
      if (run !== epoch || token !== context().token || !allowed())
        throw Error("帳號或看板已變更，操作已停止。");
    };
    try {
      await work(token, check);
      check();
    } catch (e) {
      if (run === epoch) {
        message(e.message || "產生未完成，請重試。");
        if (e.code === "LOGIN_REQUIRED") handle(e);
      }
    } finally {
      if (run === epoch) {
        busy = false;
        controls();
      }
    }
  }
  async function show(item, check = () => {}, useDrive = false) {
    current = item;
    const url = useDrive ? item.drive?.url : item.url;
    if (!url) throw Error("下載網址尚未確認。");
    const image = await QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
    });
    check();
    $("presentationQR").src = image;
    $("presentationURL").value = url;
    $("presentationOpen").href = url;
    $("presentationDownloadKind").textContent = useDrive
      ? "課後下載 · Google Drive 教材 ZIP（內含 PPTX、PDF 與附件）"
      : "現場下載 · PPTX、PDF 與教材附件";
    $("presentationResult").hidden = false;
    $("presentationResult").scrollIntoView({
      block: "start",
      behavior: "smooth",
    });
    $("presentationStopDrive").hidden = !item.drive?.shared;
    $("presentationUseDrive").hidden = !item.drive?.url;
    $("presentationPublishDrive").hidden = !!item.drive?.shared;
  }
  async function history(token, check) {
    const items = await api("listPresentations", token);
    check();
    $("presentationHistory").replaceChildren();
    for (const item of items.filter((j) => j.status === "ready")) {
      const button = document.createElement("button");
      button.className = "secondary";
      button.textContent = `${new Date(item.createdAt).toLocaleString("zh-TW")} · ${item.pages} 頁`;
      button.onclick = () =>
        task(async (t, verify) => {
          await show(item, verify);
          message(
            item.expiresAt <= Date.now()
              ? "本機分享已到期。可停止舊分享後重新產生。"
              : "已開啟這次匯出的下載 QR 碼。",
          );
        });
      $("presentationHistory").append(button);
    }
    return items;
  }
  function open() {
    if (!allowed() || busy) return;
    current = null;
    $("presentationResult").hidden = true;
    $("presentationPreview").hidden = true;
    $("presentationSections").replaceChildren();
    for (const s of context().board.sections) {
      const label = document.createElement("label"),
        input = document.createElement("input");
      input.type = "checkbox";
      input.checked = true;
      input.value = s.id;
      label.append(input, document.createTextNode(s.name));
      $("presentationSections").append(label);
    }
    for (const id of [
      "presentationParticipants",
      "presentationNames",
      "presentationComments",
      "presentationConsent",
      "presentationDriveConsent",
    ])
      $(id).checked = false;
    $("functionDrawer").close();
    dialog.showModal();
    message("選擇欄位，產生後即可投影下載 QR 碼。");
    task(history);
  }
  $("presentationButton").onclick = $("presentationMenuButton").onclick = open;
  $("presentationClose").onclick = () => {
    if (!busy) dialog.close();
  };
  dialog.addEventListener("cancel", (e) => {
    if (busy) e.preventDefault();
  });
  $("presentationGenerate").onclick = () =>
    task(async (token, check) => {
      if (!$("presentationConsent").checked)
        throw Error("請先確認選取內容可提供持有連結的人下載。");
      $("presentationResult").hidden = true;
      const prepared = await api("preparePresentation", token, {
        sections: [
          ...$("presentationSections").querySelectorAll("input:checked"),
        ].map((e) => e.value),
        participants: $("presentationParticipants").checked,
        names: $("presentationNames").checked,
        comments: $("presentationComments").checked,
      });
      check();
      let completed = false;
      try {
        const images = new Map(),
          warnings = [],
          assets = [
            ...new Map(
              prepared.snapshot.posts
                .flatMap((p) => p.attachments)
                .map((a) => [a.key, a]),
            ).values(),
          ];
        for (const a of assets.filter((a) =>
          /^image\/(png|jpeg|webp|gif)$/.test(a.mime),
        )) {
          message("讀取圖片：" + a.name);
          const data = await api(
            "presentationAsset",
            token,
            prepared.id,
            a.key,
          );
          check();
          if (!data) {
            warnings.push(a.name);
            continue;
          }
          try {
            images.set(a.key, await presentationImage(data.mime, data.base64));
          } catch {
            warnings.push(a.name);
          }
          check();
        }
        const linkCards = new Map();
        if ($("presentationLinkImages").checked) {
          const refs = [
            ...new Map(
              prepared.previewReferences.flatMap((p) =>
                p.urls.map((url) => [url, { postId: p.postId, url }]),
              ),
            ).values(),
          ].slice(0, 12);
          for (let i = 0; i < refs.length; i += 3) {
            message("讀取連結封面；無法取得時保留原網址…");
            await Promise.all(
              refs.slice(i, i + 3).map(async (ref) => {
                try {
                  const meta = await api(
                    "getLinkPreview",
                    token,
                    ref.postId,
                    ref.url,
                  );
                  check();
                  const match =
                    /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/.exec(
                      meta.image || "",
                    );
                  if (match)
                    linkCards.set(ref.url, {
                      title: String(meta.title || "").slice(0, 100),
                      image: await presentationImage(match[1], match[2]),
                    });
                } catch {
                  /* 網站沒有公開封面時仍輸出可點擊網址，不使教材匯出失敗。 */
                }
              }),
            );
            check();
          }
        }
        const out = await generatePresentation(prepared.snapshot, images, {
          theme: $("presentationTheme").value,
          linkCards,
          check,
          progress: message,
        });
        check();
        $("presentationPreview").src = out.preview;
        $("presentationPreview").hidden = false;
        for (const format of ["pptx", "pdf"])
          for (
            let offset = 0;
            offset < out[format].length;
            offset += 2 * 1024 * 1024
          ) {
            const block = out[format].slice(offset, offset + 2 * 1024 * 1024);
            message(
              `保存 ${format.toUpperCase()}：${Math.round(((offset + block.length) * 100) / out[format].length)}%`,
            );
            const saved = await api(
              "uploadPresentation",
              token,
              prepared.id,
              format,
              offset,
              {
                base64: bytesToBase64(block),
                last: offset + block.length === out[format].length,
              },
            );
            check();
            if (saved.offset !== offset + block.length)
              throw Error("簡報保存進度不一致。");
          }
        const item = await api(
          "finishPresentation",
          token,
          prepared.id,
          out.pages,
        );
        check();
        completed = true;
        await show(item, check);
        await history(token, check);
        message(
          `已產生 ${out.pages} 頁 PPTX 與 PDF。本機下載七天有效，可隨時停止。` +
            (warnings.length
              ? ` 以下圖片未嵌入，原檔仍可下載：${warnings.join("、")}`
              : ""),
        );
      } finally {
        // 失敗的暫存立即清理；後端另有一小時清理，避免關分頁留下大型半成品。
        if (!completed) {
          try {
            await api("stopPresentation", token, prepared.id);
          } catch {}
        }
      }
    });
  $("presentationCopy").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("presentationURL").value);
      message("已複製下載網址。");
    } catch {
      $("presentationURL").select();
      message("請按 Ctrl+C 複製網址。");
    }
  };
  $("presentationUseLocal").onclick = () =>
    task(async (token, check) => {
      if (current) await show(current, check);
    });
  $("presentationUseDrive").onclick = () =>
    task(async (token, check) => {
      if (current) await show(current, check, true);
    });
  $("presentationPublishDrive").onclick = () =>
    task(async (token, check) => {
      if (!current || !$("presentationDriveConsent").checked)
        throw Error(
          "請先確認允許將這份教材 ZIP 上傳至您的 Drive，並讓持有連結的人下載。",
        );
      message("正在上傳教材 ZIP 並校驗 Google Drive 檔案，請保持頁面開啟…");
      try {
        const result = await api("publishPresentationDrive", token, current.id);
        check();
        current.drive = { ...result, shared: true };
        await show(current, check, true);
        message("課後分享已準備好。此 QR 碼連到 Drive，老師關機後仍可下載。");
      } catch (e) {
        const items = await history(token, check),
          latest = items.find((j) => j.id === current?.id);
        if (latest) await show(latest, check);
        throw e;
      }
    });
  $("presentationStopDrive").onclick = () =>
    task(async (token, check) => {
      if (!current) return;
      await api("stopPresentationDrive", token, current.id);
      check();
      current.drive = null;
      await show(current, check);
      await history(token, check);
      message("已移除這份 Drive ZIP 的公開連結權限。");
    });
  $("presentationStop").onclick = () =>
    task(async (token, check) => {
      if (!current) return;
      await api("stopPresentation", token, current.id);
      check();
      current = null;
      $("presentationResult").hidden = true;
      await history(token, check);
      message("已停止這份本機簡報下載。學員已下載的複本仍由學員持有。");
    });
  return { sync, reset };
}
