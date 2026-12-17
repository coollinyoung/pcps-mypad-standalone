/**
 * 【繁體中文註解版】師生共用首頁的入口與課程篩選規則
 * 一般入口顯示首頁，明確指定課程、文字雲或嵌入目的地時保留原目標。
 * 搜尋與分類只處理服務端已授權的看板摘要，不用前端分類代替權限驗證。排序使用副本，不改動原資料。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// 首頁只採用伺服器回傳的可參加看板；姓名或前端角色不能授予權限。
// 明確的課程、文字雲及嵌入連結保留原目的地，空白入口才優先顯示首頁。
/**
 * wantsTeacherHome — 判斷一般首頁或指定課程目的地；分享連結、文字雲與嵌入不得被首頁攔截。
 */
export function wantsTeacherHome({ boardId = '', view = '', wordcloud = '', embed = '' }) {
  return !embed && !wordcloud && (view === 'home' || (!boardId && view !== 'board'));
}
/**
 * filterTeacherBoards — 從已授權摘要中依分類與搜尋條件取出清單，排序不更動原陣列。
 */
// 這層搜尋只篩選已取得的卡片。是否有權看見課程由服務端逐板判定。
export function filterTeacherBoards(boards, { filter = 'all', query = '', sort = 'newest' } = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return boards
    .filter(
      (b) =>
        (filter === 'trash' ? b.deleted : !b.deleted) &&
        (filter !== 'owned' || b.isOwner) &&
        (filter !== 'shared' || (b.canManage && !b.isOwner)) &&
        (filter !== 'joined' || b.role === 'student') &&
        (!needle || (b.title + ' ' + (b.description || '')).toLocaleLowerCase().includes(needle)),
    )
    .sort((a, b) =>
      sort === 'title'
        ? a.title.localeCompare(b.title, 'zh-Hant')
        : (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          a.title.localeCompare(b.title, 'zh-Hant'),
    );
}
