/** 課程快照 → 共用 16:9 版面 → 可編輯 PPTX 與點陣 PDF。
 * 中文換行以實際字型量測；兩種格式使用相同座標。圖片只讀伺服器選取的附件，
 * 不執行貼文 HTML，也不向外部網站發送教材內容。PDF 保留連結註記。
 */
import pptxgen from "pptxgenjs";
import { RasterPDF } from "./raster-pdf.js";
const W = 1600,
  H = 900,
  FONT = "Microsoft JhengHei",
  RATIO = 120;
export function wrapText(ctx, value, width) {
  const lines = [];
  for (const paragraph of String(value || "")
    .replace(/\r/g, "")
    .split("\n")) {
    let line = "";
    for (const character of paragraph) {
      if (line && ctx.measureText(line + character).width > width) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
    lines.push(line);
  }
  return lines;
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
export async function generatePresentation(
  snapshot,
  images = new Map(),
  {
    theme = "green",
    progress = () => {},
    check = () => {},
    linkCards = new Map(),
  } = {},
) {
  const palette =
    theme === "blue"
      ? {
          bg: "F2F6FB",
          ink: "173452",
          soft: "5B7188",
          accent: "356F9F",
          line: "DAE5F1",
        }
      : {
          bg: "FFFBF0",
          ink: "153F3C",
          soft: "586D64",
          accent: "A77C28",
          line: "E9E6D5",
        };
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d"),
    pages = [];
  const text = (
    value,
    x,
    y,
    size,
    width = 1432,
    color = palette.ink,
    bold = false,
    url = "",
  ) => {
    ctx.font = `${bold ? "600 " : ""}${size}px "${FONT}", sans-serif`;
    return wrapText(ctx, value, width).map((line, index) => ({
      kind: "text",
      text: line,
      x,
      y: y + index * size * 1.5,
      size,
      width,
      color,
      bold,
      url,
    }));
  };
  const page = (label, title, part = "") => [
    { kind: "rect", x: 0, y: 0, w: W, h: H, color: palette.bg },
    { kind: "rect", x: 64, y: 60, w: 8, h: 92, color: palette.accent },
    ...text(label, 96, 64, 23, 1400, palette.accent, true),
    ...text(
      title + part,
      96,
      108,
      String(title + part).length > 60 ? 30 : 40,
      1400,
      palette.ink,
      true,
    ),
  ];
  const add = (p) => {
    if (pages.length >= 150) throw Error("內容超過 150 頁，請分欄位產生簡報。");
    pages.push(p);
  };
  add([
    { kind: "rect", x: 0, y: 0, w: W, h: H, color: palette.ink },
    { kind: "rect", x: 96, y: 165, w: 100, h: 8, color: "D9BC72" },
    ...text("MyPad · 課程講義", 96, 90, 26, 1400, "D9BC72"),
    ...text(
      snapshot.title,
      96,
      235,
      snapshot.title.length > 50 ? 44 : 56,
      1400,
      "FFFFFF",
      true,
    ),
    ...text(snapshot.description, 96, 540, 28, 1400, "DCE5DF"),
    ...text(
      new Date(snapshot.createdAt).toLocaleString("zh-TW", {
        timeZone: "Asia/Taipei",
      }),
      96,
      785,
      22,
      1400,
      "DCE5DF",
    ),
  ]);
  // 封面說明較長時另開內容頁，避免與日期重疊。
  const coverDescription = pages[0].filter(
    (p) => p.kind === "text" && p.y >= 540 && p.y < 785,
  );
  if (coverDescription.some((p) => p.y > 720)) {
    pages[0] = pages[0].filter(
      (p) =>
        !(
          p.kind === "text" &&
          p.y >= 540 &&
          p.color === "DCE5DF" &&
          p.size === 28
        ),
    );
  }
  function contentPages(label, title, lines) {
    // 長文會跨頁，後續頁面仍需預留標題和邊界。調整文字量測時要連同換頁條件一起檢查。
    // 每頁 12 行、每行 42 px；標題保留三行，不壓縮長文以維持投影閱讀。
    for (let i = 0; i < lines.length; i += 12) {
      const p = page(label, title, i ? "（續）" : "");
      lines
        .slice(i, i + 12)
        .forEach((line, index) =>
          p.push({ ...line, x: 96, y: 278 + index * 42 }),
        );
      add(p);
    }
  }
  if (coverDescription.some((p) => p.y > 720))
    contentPages(
      "課程說明",
      snapshot.title,
      text(snapshot.description, 96, 0, 28),
    );
  for (const section of snapshot.sections) {
    const posts = snapshot.posts.filter((p) => p.sectionId === section.id);
    if (!posts.length) continue;
    add([
      ...page("課程章節", section.name),
      ...text(`${posts.length} 篇教材與作品`, 96, 360, 34, 1400, palette.soft),
    ]);
    for (const post of posts) {
      const lines = [];
      if (post.authorName)
        lines.push(
          ...text("作者：" + post.authorName, 96, 0, 28, 1400, palette.soft),
        );
      lines.push(...text(post.body || "（此貼文以圖片或附件為主）", 96, 0, 28));
      for (const url of post.links || [])
        lines.push(
          ...text(
            "開啟連結：" + url,
            96,
            0,
            28,
            1400,
            palette.accent,
            false,
            url,
          ),
        );
      for (const a of post.attachments)
        lines.push(
          ...text("教材附件：" + a.name, 96, 0, 28, 1400, palette.soft),
        );
      for (const c of post.comments)
        lines.push(
          ...text(
            "留言" + (c.authorName ? " · " + c.authorName : "") + "：" + c.body,
            96,
            0,
            28,
            1400,
            palette.soft,
          ),
        );
      contentPages(section.name, post.title, lines);
      for (const url of post.links || []) {
        const card = linkCards.get(url);
        if (!card?.image) continue;
        const img = card.image,
          scale = Math.min(1400 / img.width, 500 / img.height);
        add([
          ...page(section.name, card.title || post.title),
          {
            kind: "image",
            data: img.data,
            element: img.element,
            x: (W - img.width * scale) / 2,
            y: 270,
            w: img.width * scale,
            h: img.height * scale,
          },
          ...text(
            "開啟網站／影片",
            96,
            795,
            24,
            1400,
            palette.accent,
            false,
            url,
          ),
        ]);
      }
      for (const a of post.attachments)
        if (images.has(a.key)) {
          const image = images.get(a.key),
            scale = Math.min(1400 / image.width, 520 / image.height);
          add([
            ...page(section.name, post.title),
            {
              kind: "image",
              data: image.data,
              element: image.element,
              x: (W - image.width * scale) / 2,
              y: 268,
              w: image.width * scale,
              h: image.height * scale,
            },
            ...text(
              a.name.length > 92 ? a.name.slice(0, 91) + "…" : a.name,
              96,
              800,
              20,
              1400,
              palette.soft,
            ),
          ]);
        }
    }
  }
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "MyPad";
  pptx.subject = "課程簡報快照";
  pptx.title = snapshot.title;
  pptx.lang = "zh-TW";
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT, lang: "zh-TW" };
  const pdf = new RasterPDF(338.6667, 190.5);
  let preview = "";
  for (const [index, primitives] of pages.entries()) {
    check();
    progress(`排版 ${index + 1}／${pages.length} 頁…`);
    const slide = pptx.addSlide(),
      links = [];
    primitives.push(
      ...text(
        `${index + 1} / ${pages.length}`,
        1400,
        850,
        18,
        160,
        index ? palette.soft : "DCE5DF",
      ),
    );
    for (const p of primitives) {
      if (p.kind === "rect") {
        ctx.fillStyle = "#" + p.color;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        slide.addShape(pptx.ShapeType.rect, {
          x: p.x / RATIO,
          y: p.y / RATIO,
          w: p.w / RATIO,
          h: p.h / RATIO,
          line: { transparency: 100 },
          fill: { color: p.color },
        });
      }
      if (p.kind === "image") {
        ctx.drawImage(p.element, p.x, p.y, p.w, p.h);
        slide.addImage({
          data: p.data,
          x: p.x / RATIO,
          y: p.y / RATIO,
          w: p.w / RATIO,
          h: p.h / RATIO,
        });
      }
      if (p.kind === "text") {
        ctx.font = `${p.bold ? "600 " : ""}${p.size}px "${FONT}", sans-serif`;
        ctx.textBaseline = "top";
        ctx.fillStyle = "#" + p.color;
        ctx.fillText(p.text, p.x, p.y);
        slide.addText(p.text, {
          x: p.x / RATIO,
          y: p.y / RATIO,
          w: p.width / RATIO,
          h: (p.size * 1.5) / RATIO,
          fontSize: p.size * 0.6,
          fontFace: FONT,
          color: p.color,
          bold: p.bold,
          margin: 0,
          breakLine: false,
          valign: "top",
          ...(p.url ? { hyperlink: { url: p.url } } : {}),
        });
        if (p.url)
          links.push({
            x: p.x / W,
            y: p.y / H,
            width: Math.min(p.width, ctx.measureText(p.text).width) / W,
            height: (p.size * 1.5) / H,
            url: p.url,
          });
      }
    }
    if (!index) preview = canvas.toDataURL("image/jpeg", 0.8);
    pdf.addCanvas(canvas, links);
    await pause();
  }
  progress("封裝 PowerPoint 與 PDF…");
  check();
  return {
    pptx: new Uint8Array(
      await pptx.write({ outputType: "arraybuffer", compression: true }),
    ),
    pdf: pdf.bytes(),
    pages: pages.length,
    preview,
  };
}

/** 影像先縮至簡報解析度，避免手機一次解碼大量原始照片；失敗須明確回報。 */
export async function presentationImage(mime, base64) {
  const image = new Image();
  image.src = `data:${mime};base64,${base64}`;
  await image.decode();
  const scale = Math.min(
      1,
      1600 / image.naturalWidth,
      1000 / image.naturalHeight,
    ),
    canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const c = canvas.getContext("2d");
  c.fillStyle = "#FFFFFF";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = new Image(),
    data = canvas.toDataURL("image/jpeg", 0.9);
  result.src = data;
  await result.decode();
  return { data, element: result, width: canvas.width, height: canvas.height };
}
