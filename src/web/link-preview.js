/**
 * 貼文網址與公開網頁中繼資料的純資料處理。
 * 前後端共用公開網址限制；本機伺服器另做 DNS 與實際連線位址檢查；
 * 僅接受一般公開網域的 HTTP(S)，不接受憑證、IP、內網、特殊連接埠或反斜線。
 * 這是預覽白名單，並不刪除原貼文中的其他合法連結。
 */
export function previewURL(value, base = "") {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 2048 ||
    /[\s\\<>"'\x00-\x1f]/.test(value)
  )
    return null;
  if (value.startsWith("//")) value = "https:" + value;
  if (!/^https?:\/\//i.test(value) && base) {
    const origin = /^(https?:\/\/[^/]+)(\/[^?#]*)?/i.exec(base);
    if (!origin || /^[a-z][a-z\d+.-]*:/i.test(value)) return null;
    value =
      origin[1] +
      (value.startsWith("/")
        ? value
        : (origin[2] || "/").replace(/[^/]*$/, "") + value);
  }
  const match = /^(https?):\/\/([^/?#]+)([^#]*)/i.exec(value);
  if (!match) return null;
  let host = match[2].toLowerCase();
  host = host.replace(
    match[1].toLowerCase() === "https" ? /:443$/ : /:80$/,
    "",
  );
  if (
    !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(host) ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid|example|home|lan|onion)$/.test(
      host,
    ) ||
    /(?:^|\.)(?:nip\.io|sslip\.io|localtest\.me|lvh\.me)$/.test(host)
  )
    return null;
  return match[1].toLowerCase() + "://" + host + (match[3] || "/");
}

/** 內文與「加入連結」皆處理；去除句尾標點並去重，每篇最多顯示 8 張。 */
export function postPreviewLinks(post) {
  const urls = [
    ...(post?.links || []),
    ...(String(post?.body || "").match(
      /https?:\/\/[^\s<>"'，。！？；、（）【】「」『』]+/gi,
    ) || []),
  ];
  return [
    ...new Set(
      urls
        .map((v) => previewURL(v.replace(/[.,!?;:)\]}]+$/, "")))
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

/** 只解碼文字／屬性，不把來源網頁 HTML 插入 MyPad。 */
function decodeText(value) {
  return String(value || "")
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (all, key) => {
      const named = {
        amp: "&",
        quot: '"',
        apos: "'",
        lt: "<",
        gt: ">",
        nbsp: " ",
      };
      if (key[0] !== "#") return named[key.toLowerCase()] || all;
      const n =
        key[1].toLowerCase() === "x"
          ? parseInt(key.slice(2), 16)
          : Number(key.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** 優先 Open Graph，其次 Twitter 與 title；不執行遠端腳本或解析任意 iframe。 */
export function parseLinkMetadata(html, url) {
  const source = String(html).slice(0, 512000),
    fields = {};
  for (const tag of source.match(/<meta\s[^>]{0,12000}>/gi) || []) {
    const attrs = {};
    for (const a of tag.matchAll(
      /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
    ))
      attrs[a[1].toLowerCase()] = decodeText(a[2] ?? a[3] ?? a[4]);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    if (!fields[key] && attrs.content) fields[key] = attrs.content;
  }
  return {
    title: (
      fields["og:title"] ||
      fields["twitter:title"] ||
      decodeText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(source)?.[1]) ||
      ""
    ).slice(0, 240),
    description: (
      fields["og:description"] ||
      fields["twitter:description"] ||
      fields.description ||
      ""
    ).slice(0, 360),
    image: previewURL(
      fields["og:image:secure_url"] ||
        fields["og:image"] ||
        fields["twitter:image"] ||
        "",
      url,
    ),
  };
}

/** 無預覽圖時也能識別文件：類型標記與完整檔名永遠保留。 */
export function documentLabel(name = "", mime = "") {
  if (/pdf/i.test(mime) || /\.pdf(?:[?#]|$)/i.test(name)) return "PDF";
  if (
    /sheet|excel/i.test(mime) ||
    /\.(xlsx?|ods|csv)(?:[?#]|$)/i.test(name) ||
    /docs\.google\.com\/spreadsheets\//i.test(name)
  )
    return "XLS";
  if (
    /presentation|powerpoint/i.test(mime) ||
    /\.(pptx?|odp)(?:[?#]|$)/i.test(name) ||
    /docs\.google\.com\/presentation\//i.test(name)
  )
    return "PPT";
  if (
    /word|document/i.test(mime) ||
    /\.(docx?|odt)(?:[?#]|$)/i.test(name) ||
    /docs\.google\.com\/document\//i.test(name)
  )
    return "DOC";
  return mime ? "FILE" : "LINK";
}

/**
 * 留言保持純文字。瀏覽器與伺服器以相同規則找出連結，
 * 記錄原文位置以保留換行、標點和網址片段，預覽才去重並限制數量。
 */
export function commentLinks(body) {
  // 中英文標點與括號可能緊接網址。修改切分規則時同時測試正文、回覆及同一網址出現多次。
  const text = String(body || '');
  const pattern = /(?:https?:\/\/|www\.)[^\s<>"'，。！？；：、（）【】「」『』《》〈〉“”‘’]+/gi;
  const seen = new Set(), links = [];
  let match;
  while ((match = pattern.exec(text))) {
    const start = match.index;
    if (start && /[a-z\d_@./-]/i.test(text[start - 1])) continue;
    // 例如括號裡的維基百科條目，只移除網址以外的右括號。
    let label = match[0].replace(/[.,!?;:…]+$/, '');
    for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']]) {
      const extra = label.split(close).length - label.split(open).length;
      for (let i = 0; i < extra && label.endsWith(close); i++) label = label.slice(0, -1);
    }
    const href = /^www\./i.test(label) ? 'https://' + label : label;
    if (!/^https?:\/\/[^/?#@\\]+(?:[/?#]|$)/i.test(href) || /[\\\u202a-\u202e\u2066-\u2069]/.test(href)) continue;
    const url = previewURL(href);
    const preview = url && seen.size < 8 && !seen.has(url) ? url : null;
    if (preview) seen.add(preview);
    links.push({ start, label, href, preview });
  }
  return links;
}

/** 預覽只允許目前可讀貼文或指定的未刪除留言中實際保存的網址。 */
export function hasPreviewLink(post, url, commentId) {
  if (commentId == null) return postPreviewLinks(post).includes(url);
  if (typeof commentId !== 'string' || !commentId || !url || post.status !== 'published') return false;
  const comment = (post.comments || []).find(c => c.id === commentId && !c.deletedAt);
  return !!comment && commentLinks(comment.body).some(link => link.preview === url);
}
