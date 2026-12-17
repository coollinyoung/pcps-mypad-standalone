/**
 * 【繁體中文註解版】便利貼中的安全超連結
 * 將文字內可接受的連結拆成文字與連結節點，點擊時開新分頁。
 * 不得把整段便利貼文字設成 innerHTML；連結另開視窗時需隔離 opener。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// Render as text first. Only explicit web URLs become links; never interpret HTML.
export function appendStickyText(node, text) {
  // 便利貼內容來自使用者。只為辨認出的網址建立連結，其餘字元保留為文字。
  const doc = node.ownerDocument;
  let offset = 0;
  for (const m of String(text).matchAll(/https?:\/\/[^\s<>"'`\\]+/gi)) {
    const raw = m[0].replace(/[.,!?;:，。！？；：、）】」』]+$/u, '');
    let url;
    try {
      url = new URL(raw);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
    } catch {
      continue;
    }
    node.append(doc.createTextNode(text.slice(offset, m.index)));
    const a = doc.createElement('a');
    a.textContent = raw;
    a.href = url.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    node.append(a);
    offset = m.index + raw.length;
  }
  node.append(doc.createTextNode(text.slice(offset)));
}
