import {rule} from './lesson-rules.js';
import { copySketch } from './sketch-board.js';
/**
 * 【繁體中文註解版】同一看板內複製欄位與貼文的規則
 * 複製教學內容並產生新的貼文／欄位 ID，插入原項目附近，避免重新建置。
 * 同牆內容複製與跨看板的實體檔案複製不同；跨板需走 board-copy.js 與 storage.gs。
 * 閱讀索引：README.md、docs/ARCHITECTURE.md；沿用 MyPad 共用資料規則，Windows 持久化見 src/server。
 */
import { postingGroup } from './group-access.js';
import { cloneStickyNotes } from './sticky-board.js';
import {
  checkBoard,
  checkMedia,
  requireMember,
  isTeacher,
  assertCanPost,
  assertCanPostInSection,
  postRevision,
  postOrderRevision,
  sectionsRevision,
  requiresModeration,
  publicAsset,
  requirePostFeatures,
  fail,
} from './core.js';

/**
 * shorten：在長度上限內裁切文字，供複製名稱使用。
 */
function shorten(text, max) {
  let value = String(text).slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(value)) value = value.slice(0, -1);
  return value;
}
/**
 * copyName：建立容易識別的副本名稱並套用字數限制。
 */
export function copyName(name, used, max) {
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '（副本）' : '（副本 ' + n + '）',
      candidate = shorten(name, max - suffix.length) + suffix;
    if (!used.includes(candidate)) return candidate;
  }
}
/**
 * copyItem：驗證欄位或貼文複製的權限、版本與重送憑據後建立副本。
 */
export function copyItem(b, identity, input, now) {
  // 原件和副本後續都能獨立編輯，不能沿用原件的修改憑據。新增巢狀欄位時要檢查是否會共用物件。
  checkBoard(b);
  requireMember(b, identity);
  if (
    !input ||
    !['post', 'section'].includes(input.kind) ||
    typeof input.sourceId !== 'string' ||
    input.sourceId.length > 110 ||
    !/^[a-f0-9]{64}$/.test(input.operationId || '')
  )
    fail('INVALID_INPUT', '複製設定不正確，請重新操作。');
  const teacher = isTeacher(b, identity);
  if (input.kind === 'section' && !teacher) fail('FORBIDDEN', '只有老師可以複製欄位。');
  if (input.kind === 'post' && (!Number.isInteger(input.baseRevision) || input.baseRevision < 1))
    fail('INVALID_INPUT', '請重新整理貼文後複製。');
  if (
    input.kind === 'section' &&
    (!Number.isInteger(input.baseSectionsRevision) ||
      input.baseSectionsRevision < 1 ||
      !Array.isArray(input.sourcePosts) ||
      input.sourcePosts.length > 1000 ||
      input.sourcePosts.some(
        (p) =>
          !p ||
          typeof p.id !== 'string' ||
          p.id.length > 110 ||
          !Number.isInteger(p.revision) ||
          p.revision < 1,
      ))
  )
    fail('INVALID_INPUT', '請重新整理欄位後複製。');
  const signature = JSON.stringify({
    sub: identity.sub,
    kind: input.kind,
    sourceId: input.sourceId,
    baseRevision: input.kind === 'post' ? input.baseRevision : undefined,
    baseSectionsRevision: input.kind === 'section' ? input.baseSectionsRevision : undefined,
    sourcePosts:
      input.kind === 'section'
        ? input.sourcePosts.map((p) => ({ id: p.id, revision: p.revision }))
        : undefined,
  });
  // Receipts remain durable even if either source or copy is subsequently edited/deleted.
  const receipt = (b.copyOperations || []).find((r) => r.id === input.operationId);
  if (receipt) {
    if (receipt.signature !== signature)
      fail('OPERATION_CONFLICT', '這筆複製的來源或設定與原操作不同。');
    return { changed: false, ...receipt.result };
  }
  assertCanPost(b, identity);
  let sources,
    section = null;
  if (input.kind === 'section') {
    const source = b.sections.find((s) => s.id === input.sourceId);
    if (!source) fail('SECTION_NOT_FOUND', '來源欄位已不存在。');
    sources = b.posts.filter((p) => p.sectionId === source.id && !p.deletedAt);
    if (
      input.baseSectionsRevision !== sectionsRevision(b) ||
      JSON.stringify(sources.map((p) => ({ id: p.id, revision: postRevision(p) }))) !==
        JSON.stringify(input.sourcePosts.map((p) => ({ id: p.id, revision: p.revision })))
    )
      fail('COPY_CONFLICT', '欄位或欄內貼文已變更，請更新看板後重新複製。');
    if (b.sections.length >= 50) fail('SECTION_LIMIT', '目前每個看板最多 50 個欄位。');
    section = {
      id: 'section-' + input.operationId,
      name: copyName(
        source.name,
        b.sections.map((s) => s.name),
        80,
      ),
      ...(source.hidden === true ? { hidden: true } : {}),
      ...(source.postingGroupId !== undefined || postingGroup(b, source)
        ? { postingGroupId: postingGroup(b, source) } : {}),
    };
    if ([...b.sections, ...(b.deletedSections || [])].some((s) => s.id === section.id))
      fail('OPERATION_CONFLICT', '欄位識別碼已使用，請重新操作。');
  } else {
    const source = b.posts.find((p) => p.id === input.sourceId);
    if (!source || source.deletedAt || (!teacher && source.hiddenByTeacher === true))
      fail('NOT_FOUND', '來源貼文已不存在或已移到回收區。');
    if (!teacher && source.authorSub !== identity.sub)
      fail('FORBIDDEN', '學生只能複製自己的貼文。');
    if (postRevision(source) !== input.baseRevision)
      fail('COPY_CONFLICT', '貼文已變更，請更新看板後重新複製。');
    if (!b.sections.some((s) => s.id === source.sectionId))
      fail('SECTION_NOT_FOUND', '來源欄位已不存在。');
    assertCanPostInSection(b, identity, source.sectionId);
    sources = [source];
  }
  if (b.posts.length + sources.length > 1000)
    fail('PROTOTYPE_LIMIT', '複製後將超過 1,000 篇貼文，請先匯出或減少複製範圍。');
  if (!teacher) for (const source of sources) requirePostFeatures(b, source);
  const assetCount = sources.reduce((n, p) => n + (p.attachments || []).length, 0);
  if ((b.assets || []).length + assetCount > 2000)
    fail('FILE_LIMIT', '複製後附件索引將超過 2,000 個，請減少複製範圍。');
  const newAssets = [],
    copies = sources.map((source, index) => {
      const id = 'copy-' + input.operationId + '-' + index;
      if (b.posts.some((p) => p.id === id))
        fail('OPERATION_CONFLICT', '貼文識別碼已使用，請重新操作。');
      const attachments = (source.attachments || []).map((a, n) => {
        const original = (b.assets || []).find(
          (x) => x.id === a.id && x.postId === source.id && x.status === 'ready',
        );
        if (!original) fail('COPY_FILE', '來源附件尚未就緒，請稍後重新複製。');
        const assetId =
          input.operationId.slice(0, 56) +
          index.toString(16).padStart(4, '0') +
          n.toString(16).padStart(4, '0');
        if (
          (b.assets || []).some((x) => x.id === assetId) ||
          newAssets.some((x) => x.id === assetId)
        )
          fail('OPERATION_CONFLICT', '附件識別碼已使用，請重新操作。');
        // Ready file bytes are immutable. Independent bindings reuse the private Drive file.
        // Future physical garbage collection must retain any file referenced by another binding.
        const copied = {
          ...original,
          id: assetId,
          ownerSub: identity.sub,
          postId: id,
          createdAt: now,
          copiedFromId: a.id,
        };
        checkMedia(b,identity,copied);
      newAssets.push(copied);
        return publicAsset(copied);
      });
      return {
        id,
        operationId: id,
        authorSub: identity.sub,
        authorName: identity.name,
        title: section
          ? source.title
          : copyName(
              source.title,
              b.posts
                .filter((p) => p.sectionId === source.sectionId && !p.deletedAt)
                .map((p) => p.title),
              120,
            ),
        body: source.body,
        ...(source.mapPin ? { mapPin: { ...source.mapPin } } : {}),
        ...(source.displayWindow ? { displayWindow: { ...source.displayWindow } } : {}),
        sectionId: section?.id || source.sectionId,
        color: source.color || 'ink',
        links: [...(source.links || [])],
        attachments,
        photoLayout: source.photoLayout || 'list',
        ...(teacher && source.hiddenByTeacher === true ? { hiddenByTeacher: true } : {}),
        pinned: teacher && source.pinned === true,
        recommended: teacher && source.recommended === true,
        status: teacher ? source.status : (rule(b,source.sectionId).mode==='review'||requiresModeration(b)) ? 'pending' : 'published',
        createdAt: now,
        revision: 1,
        poll: source.poll
          ? {
              options: source.poll.options.map((o, n) => ({
                id: input.operationId + '-option-' + index + '-' + n,
                label: o.label,
              })),
              revision: 1,
              votes: [],
            }
          : null,
        ...(source.sketch ? { sketch: copySketch(source.sketch) } : {}),
        ...cloneStickyNotes(source, identity, id, now),
        copiedFromName: source.copiedFromName || source.authorName,
      };
    });
  if(newAssets.length)checkMedia(b,identity,{size:newAssets.reduce((n,a)=>n+a.size,0)},true);
  // Commit only after validating the entire copy. The server persists this with one locked write.
  if (section) {
    b.sections.splice(b.sections.findIndex((s) => s.id === input.sourceId) + 1, 0, section);
    b.sectionsRevision = sectionsRevision(b) + 1;
    b.posts.push(...copies);
  } else b.posts.splice(b.posts.findIndex((p) => p.id === input.sourceId) + 1, 0, ...copies);
  if (newAssets.length) b.assets = [...(b.assets || []), ...newAssets];
  if (copies.length) b.postOrderRevision = postOrderRevision(b) + 1;
  const result = {
    kind: input.kind,
    sectionId: section?.id || copies[0].sectionId,
    postId: section ? null : copies[0].id,
    count: copies.length,
    name: section?.name || copies[0].title,
    pending: copies.filter((p) => p.status === 'pending').length,
  };
  b.copyOperations = [...(b.copyOperations || []), { id: input.operationId, signature, result }];
  b.version++;
  return { changed: true, ...result };
}
