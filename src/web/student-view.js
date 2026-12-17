/**
 * 【繁體中文註解版】老師的唯讀學生檢視
 * 切換後讀取專用的學生資料投影，並阻擋寫入 RPC；並沒有登入成某一位真實學生。
 * 切換前後的非同步回應以代次隔離，避免老師畫面較晚回來的資料混入學生檢視。伺服器也會重新核對權限。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
// The Google session stays unchanged. Preview reads use a teacher-authorized
// projection, and all non-read RPCs are blocked until the teacher returns.
const reads = new Set([
  'getPeerReviews',
  'getBoard',
  'getEmbedBoard',
  'getWordCloud',
  'getStickyBoard',
  'getAttachment',
  'getAttachmentChunk',
  'getBoardBackground',
  'getShareInfo',
  'getPublicInfo',
]);
const previewMethods = {
  getPeerReviews: 'getStudentPeerReviews',
  getBoard: 'getStudentBoard',
  getWordCloud: 'getStudentWordCloud',
  getStickyBoard: 'getStudentStickyBoard',
};
/**
 * createStudentViewAccess：包裝唯讀學生檢視的 API 存取，禁止把預覽身分用於寫入。
 */
export function createStudentViewAccess(send) {
  let active = false,
    writes = 0,
    generation = 0;
  return {
    get active() {
      return active;
    },
    get busy() {
      return writes > 0;
    },
    set(value) {
      if (writes) throw { code: 'VIEW_BUSY', message: '正在保存操作，請完成後再切換檢視。' };
      active = !!value;
      generation++;
    },
    reset() {
      active = false;
      generation++;
    },
    async call(name, ...args) {
      // 唯讀預覽只轉送允許的讀取方法。新增 API 時要確認切換身分前發出的回覆不會套用到新畫面。
      const read = reads.has(name),
        epoch = generation;
      if (active && !read && name !== 'logout')
        throw { code: 'STUDENT_VIEW_READ_ONLY', message: '目前為學生檢視；請返回老師模式後操作。' };
      if (!read) writes++;
      try {
        const result = await send(active ? previewMethods[name] || name : name, ...args);
        if (epoch !== generation) throw { code: 'VIEW_CHANGED', message: '檢視模式已切換。' };
        return result;
      } finally {
        if (!read) writes--;
      }
    },
  };
}
