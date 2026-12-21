// 同一個代號供貼文、便利貼、縮圖及匯入驗證使用。純色布景沿用色碼，舊看板不需轉檔。
export const VIVID = [
  { id: 'popGold', name: '向日黃', color: '#ffdb12' },
  { id: 'popBerry', name: '莓果紅', color: '#ff587e' },
  { id: 'popBlue', name: '亮海藍', color: '#26baff' },
  { id: 'popGreen', name: '鮮翠綠', color: '#14e697' },
  { id: 'popPurple', name: '電光紫', color: '#b287ff' },
  { id: 'popOrange', name: '蜜橙橘', color: '#ff8622' },
];
export const vividPaper = Object.fromEntries(VIVID.map(({ id, color }) => [id, color]));
export const vividNames = Object.fromEntries(VIVID.map(({ id, name }) => [id, name]));
export const vividInk = '#11162b';

// 原生下拉選單在觸控裝置上可能只顯示文字，保留分組與每個色名。
export function addVividOptions(select) {
  const doc = select.ownerDocument;
  const group = doc.createElement('optgroup');
  group.label = '鮮豔配色';
  for (const { id, name, color } of VIVID) {
    const option = doc.createElement('option');
    option.value = id;
    option.textContent = name;
    option.style.backgroundColor = color;
    option.style.color = vividInk;
    group.append(option);
  }
  select.append(group);
}

// 編輯器會重用同一節點，切回原色時移除覆寫，避免沿用上一張的底色。
export function paintPaper(node, id) {
  node.dataset.color = id;
  const color = vividPaper[id];
  node.classList.toggle('vivid-paper', typeof color === 'string');
  if (typeof color === 'string') node.style.setProperty('--vivid-paper', color);
  else node.style.removeProperty('--vivid-paper');
}
