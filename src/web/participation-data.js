/**
 * ACT-07 表格、明細與 Excel 共用一次計算。篩選只影響互動，不會漏掉零參與學生。
 */
import { reactionLabel } from './reactions.js';

export const activityKinds = { all: '所有活動', regular: '一般貼文', sticky: '便利貼白板', poll: '投票貼文', sketch: '共作白板' };
export function inScope(p, {section, kind}) {
  if (section && section !== p.section) return false;
  if (!kind || kind === 'all') return true;
  return kind === 'regular' ? !(p.sticky || p.poll || p.sketch) : !!p[kind];
}

export function columnNames(type) {
  const label = type === 'all' ? '表情' : reactionLabel(type);
  return ['貼文', '便利貼', type === 'like' ? '按讚' : '給的' + label, '留言', '收到的' + label, '收到的留言'];
}

export function participationRows(data, options = {}) {
  const {reaction = 'like', post, sort = 'name', direction = 1, aliases} = options;
  const rows = data.students.map((person, i) => ({
    name: aliases ? aliases[i] : person.name, group: aliases ? '' : person.group || '未分組',
    counts: [0, 0, 0, 0, 0, 0], details: aliases ? null : Array.from({length: 6}, () => [])
  }));
  const sections = new Map(data.sections.map(s => [s.id, s.name]));
  for (const p of data.posts) {
    if (!inScope(p, options) || (post && post !== p.id)) continue;
    function add(index, col, event, label) {
      const row = rows[index];
      if (!row) return;
      row.counts[col]++;
      if (row.details) row.details[col].push({
        post: p.id, title: p.title, section: sections.get(p.section), author: p.author,
        label, time: event?.time || '', text: event?.text || '', target: event?.id || '',
        by: data.students[event?.by ?? index]?.name || ''
      });
    }
    add(p.owner, 0, {time:p.time}, '發表');
    for (const n of p.notes) add(n.by, 1, n, '便利貼');
    for (const [by, type] of p.likes) {
      if (reaction !== 'all' && reaction !== type) continue;
      add(by, 2, {by}, reactionLabel(type));
      if (by !== p.owner) add(p.owner, 4, {by}, reactionLabel(type));
    }
    for (const c of p.comments) {
      add(c.by, 3, c, c.reply ? '回覆' : '留言');
      if (c.by !== p.owner) add(p.owner, 5, c, c.reply ? '回覆' : '留言');
    }
  }
  const collator = new Intl.Collator('zh-Hant', {numeric:true});
  return rows.sort((a,b) => {
    const order = typeof sort === 'number' ? a.counts[sort] - b.counts[sort] : collator.compare(a[sort], b[sort]);
    return direction * order || collator.compare(a.name, b.name);
  });
}
export function localTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Date(value).toLocaleString('zh-TW', {timeZone: 'Asia/Taipei', hour12:false});
}
export function reportTables(rows, options, data) {
  const cols = columnNames(options.reaction);
  const labels = r => options.aliases ? [r.name] : [r.name, r.group];
  const summary = [[...(options.aliases ? ['學生代號'] : ['學生','組別']), ...cols],
    ...rows.map(r => [...labels(r), ...r.counts])];
  const scope = [['統計時間（臺灣）',localTime(data.asOf)], ['活動',activityKinds[options.kind]],
    ['貼文表情', options.reaction === 'all' ? '全部表情' : reactionLabel(options.reaction)],
    ['收到的互動','限其他學生在本人貼文的互動，含回覆']];
  if (options.aliases) {
    scope.push(['範圍', options.post ? '單篇貼文' : options.section ? '單一欄位' : '全板']);
    return {參與統計:summary, 統計範圍:scope};
  }
  scope.push(['欄位',data.sections.find(s=>s.id===options.section)?.name || '全部欄位'],
    ['貼文',data.posts.find(p=>p.id===options.post)?.title || '所有貼文']);
  const details = [['學生','組別','項目','欄位','貼文','貼文作者','互動者','動作','時間（臺灣）','內容摘要']];
  for (const row of rows) row.details.forEach((items,col) => {
    for (const item of items) details.push([row.name,row.group,cols[col],item.section,item.title,
      item.author,item.by,item.label,localTime(item.time),item.text]);
  });
  return {參與統計:summary, 互動明細:details, 統計範圍:scope};
}
