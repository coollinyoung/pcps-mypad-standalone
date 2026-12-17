// 全部寫入都在該看板的鎖或 SQLite 交易中進行。失敗時呼叫端不保存任何變更。
import {
  addSection,
  deletePost,
  isOwner,
  manageSection,
  requireTeacher,
  sectionsRevision,
  submitPost,
  updatePost,
} from './core.js';
import { aiBatch, aiError, aiPosts, checkKeys } from './ai-format.js';
export const aiGrantName = (id) => 'MYPAD_AI_V1_' + (id || 'main');
const denied = () => aiError('授權無效或已到期，請由看板擁有者重新授權。', 'AI_DENIED');
function active(g) {
  return g && g.expires > Date.now();
}
export function verifyAiKey(key, get, hash) {
  const match = typeof key === 'string' && /^mp1\.(main|[a-f0-9]{64})\.([a-f0-9]{64})$/.exec(key);
  if (!match) denied();
  const id = match[1] === 'main' ? '' : match[1],
    grant = get(aiGrantName(id));
  if (!active(grant) || grant.digest !== hash(key)) denied();
  return { id, grant };
}
const visible = (b) => b.sections.filter((s) => !s.hidden).map(({ id, name }) => ({ id, name }));
function checkedId(id) {
  if (typeof id !== 'string' || !/^[\w-]{12,80}$/.test(id))
    aiError('請提供 12 至 80 字的唯一 requestId。');
  return id;
}
function asInput(p) {
  const { publishAt, hideAt, ...rest } = p;
  return { ...rest, displayWindow: publishAt || hideAt ? { startAt: publishAt, endAt: hideAt } : null };
}
function record(b, who, id, type, result, now, signature) {
  b.aiHistory = [{ id, sub: who.sub, type, result, now, signature }, ...(b.aiHistory || [])].slice(
    0,
    100,
  );
  b.version++;
  return result;
}
function prior(b, id, signature) {
  // 相同的請求識別碼只有在內容也一致時才能重用結果，否則應讓呼叫端辨認衝突。
  const old = b.aiHistory?.find((v) => v.id === id);
  if (old && old.signature !== signature) aiError('同一識別碼的內容已變更，請重新建立請求。');
  return old?.result;
}
function untouched(p) {
  return (
    !p.deletedAt &&
    !p.comments?.length &&
    !p.likes?.length &&
    !p.attachments?.length &&
    !p.poll &&
    !p.whiteboardEnabled &&
    !p.pinned &&
    !p.recommended
  );
}
function publish(b, who, batch, batchId, source, now, signature) {
  // 同批貼文可引用這一批建立的欄位。保存前須將欄名解析成真正的欄位 ID。
  // 先在副本跑完所有原生規則，最後才將結果交給保存層。
  const next = JSON.parse(JSON.stringify(b));
  const sections = batch.sections.map((name, i) => {
    const r = addSection(next, who, { name, operationId: 'ai-s-' + batchId + '-' + i });
    if (!r.changed) aiError('這批欄位已經建立，請重新整理。');
    return { id: r.section.id, name };
  });
  const posts = batch.posts.length ? aiPosts(batch.posts, visible(next)) : [];
  const created = posts.map((p, i) => {
    const r = submitPost(next, who, { ...asInput(p), operationId: 'ai-' + batchId + '-' + i }, now);
    if (!r.changed) aiError('這批貼文已經發布，請重新整理。');
    if (source) r.post.aiOrigin = { source, revision: 1 };
    return { id: r.post.id, revision: r.post.revision };
  });
  Object.assign(b, next);
  return record(
    b,
    who,
    batchId,
    source ? 'api' : 'publish',
    { status: 'published', batchId, posts: created, ...(sections.length ? { sections } : {}) },
    now,
    signature,
  );
}
export function teacherAi(b, who, input, env) {
  // 教師可管理收件匣與授權。擴充動作時要和 externalAi 的對外權限清單分開。
  requireTeacher(b, who);
  const owner = isOwner(b, who),
    keyName = aiGrantName(env.id);
  const { action } = input || {},
    now = new Date().toISOString();
  if (action === 'status') {
    const grant = owner && env.get(keyName);
    return {
      owner,
      endpoint: owner ? env.endpoint : '',
      grant:
        active(grant) && grant.sub === who.sub ? { mode: grant.mode, expires: grant.expires } : null,
      drafts: owner ? b.aiInbox || [] : [],
      history: (b.aiHistory || [])
        .filter((h) => h.sub === who.sub)
        .slice(0, 30)
        .map((h) => ({
          id: h.id,
          type: h.type,
          at: h.now,
          count: h.result.posts?.length ?? h.result.count ?? 1,
          sectionCount: h.result.sections?.length ?? h.result.sectionCount ?? 0,
          undone: !!h.undone,
        })),
    };
  }
  if (action === 'issue' || action === 'revoke') {
    if (!owner) denied();
    if (action === 'revoke') {
      env.set(keyName, null);
      return { revoked: true };
    }
    if (!['draft', 'direct'].includes(input.mode)) aiError('請選擇授權方式。');
    const key = 'mp1.' + (env.id || 'main') + '.' + env.random();
    const expires = Date.now() + 7 * 86400000;
    env.set(keyName, {
      sub: who.sub,
      name: who.name,
      mode: input.mode,
      expires,
      digest: env.hash(key),
      source: env.random(),
    });
    return { key, expires };
  }
  const id = env.hash('teacher/' + who.sub + '/' + checkedId(input.requestId)),
    signature = env.hash(JSON.stringify(input));
  const previous = prior(b, id, signature);
  if (previous) return previous;
  if (action === 'publish' || action === 'discard') {
    if (input.draftId || action === 'discard') {
      if (!owner || !b.aiInbox?.some((d) => d.id === input.draftId))
        aiError('找不到這份草稿，請重新整理收件匣。');
    }
    let result;
    if (action === 'publish') {
      const batch = aiBatch({ sections: input.sections, posts: input.posts }, b.sections);
      result = publish(b, who, batch, id, null, now, signature);
    } else {
      result = record(b, who, id, 'discard', { status: 'discarded' }, now, signature);
    }
    if (input.draftId) b.aiInbox = b.aiInbox.filter((d) => d.id !== input.draftId);
    return result;
  }
  if (action === 'undo') {
    const event = b.aiHistory?.find(
      (h) => h.id === input.batchId && h.sub === who.sub && ['publish', 'api'].includes(h.type),
    );
    if (!event || event.undone) aiError('這一批已撤回或超出紀錄範圍。');
    const next = JSON.parse(JSON.stringify(b));
    for (const item of event.result.posts) {
      const p = next.posts.find((v) => v.id === item.id);
      if (!p || p.revision !== item.revision || !untouched(p))
        aiError('已有貼文變動或收到互動，請逐篇確認，整批未撤回。');
      deletePost(next, who, { postId: p.id, baseRevision: p.revision, operationId: env.random() }, now);
    }
    // 只封存本批新增且未被沿用的欄位。原有同名欄位永遠不在收據中。
    const added = event.result.sections || [];
    if (added.length) {
      const ids = new Set(added.map((s) => s.id));
      const own = new Set(event.result.posts.map((p) => p.id));
      const remaining = next.sections.filter((s) => !ids.has(s.id));
      const target = remaining.find((s) => !s.hidden) || remaining[0];
      if (!target || next.posts.some((p) => ids.has(p.sectionId) && !own.has(p.id)))
        aiError('新增的欄位已被使用或沒有其他欄位可保留，整批未撤回。');
      for (const { id: sectionId, name } of added) {
        const section = next.sections.find((s) => s.id === sectionId);
        if (!section || section.name !== name || section.hidden || section.postingGroupId)
          aiError('新增的欄位已有變動，整批未撤回。');
        manageSection(
          next,
          who,
          {
            action: 'delete',
            sectionId,
            targetId: target.id,
            baseRevision: sectionsRevision(next),
            operationId: env.random(),
          },
          now,
        );
      }
    }
    next.aiHistory.find((h) => h.id === event.id).undone = true;
    Object.assign(b, next);
    return record(
      b,
      who,
      id,
      'undo',
      { status: 'withdrawn', count: event.result.posts.length, sectionCount: added.length },
      now,
      signature,
    );
  }
  aiError('不支援此操作。');
}

// 外部金鑰沒有讀取貼文、學生、附件、其他看板或教師 RPC 的權限。
export function externalAi(b, grant, input, hash) {
  // 外部請求的識別包含金鑰來源，內容摘要另計。送審模式只建立待審草稿，直接發布須有對應授權。
  if (!active(grant) || grant.sub !== b.ownerSub) denied();
  const who = { sub: grant.sub, name: grant.name || '老師' };
  const { action, requestId, args = {} } = input;
  if (typeof action !== 'string') aiError('操作名稱無效。');
  checkKeys(input, ['key', 'action', 'requestId', 'args']);
  const sections = visible(b);
  if (action === 'list_boards') return { boards: [{ title: b.title, mode: grant.mode }] };
  if (action === 'list_sections') return { sections };
  const id = hash(grant.source + '/' + checkedId(requestId)),
    signature = hash(JSON.stringify({ action, args }));
  const previous = prior(b, id, signature);
  if (previous) return previous;
  const now = new Date().toISOString();
  if (action === 'create_posts' || action === 'create_post') {
    if (action === 'create_posts') checkKeys(args, ['posts', 'sections']);
    const batch = aiBatch(action === 'create_posts' ? args : [args], sections);
    if (
      batch.sections.length + b.sections.length > 50 ||
      b.sections.some((s) => s.hidden && batch.sections.includes(s.name))
    )
      aiError('無法新增這批欄位，請核對欄名與數量。');
    if (grant.mode === 'direct') return publish(b, who, batch, id, grant.source, now, signature);
    if (b.aiInbox?.some((d) => d.id === id)) aiError('這份草稿已經送達。');
    if (b.aiInbox?.length >= 8) aiError('收件匣已滿，請先處理待審草稿。');
    b.aiInbox = [...(b.aiInbox || []), { id, at: now, ...batch }];
    return record(
      b,
      who,
      id,
      'draft',
      {
        status: 'awaiting_review',
        draftId: id,
        count: batch.posts.length,
        sectionCount: batch.sections.length,
      },
      now,
      signature,
    );
  }
  if (grant.mode !== 'direct') aiError('送審金鑰請用 create_posts 提交欄位或貼文草稿。', 'AI_DENIED');
  if (action === 'create_section') {
    checkKeys(args, ['name']);
    const { section } = addSection(b, who, { name: args.name, operationId: 'ai-' + id });
    return record(
      b,
      who,
      id,
      action,
      { section: { id: section.id, name: section.name } },
      now,
      signature,
    );
  }
  const fields = {
    update_post: ['title', 'body', 'sectionId', 'color', 'links'],
    schedule_post: ['publishAt', 'hideAt'],
    set_map_pin: ['mapPin'],
  };
  if (!Object.prototype.hasOwnProperty.call(fields, action)) aiError('不支援此操作。');
  checkKeys(args, ['postId', 'baseRevision', ...fields[action]]);
  if (!fields[action].some((k) => args[k] !== undefined)) aiError('請指定要修改的內容。');
  const p = b.posts.find((v) => v.id === args.postId);
  if (
    !p ||
    p.authorSub !== who.sub ||
    p.aiOrigin?.source !== grant.source ||
    p.aiOrigin.revision !== p.revision ||
    p.revision !== args.baseRevision ||
    !untouched(p)
  )
    denied();
  const patch = {
    title: p.title,
    body: p.body,
    color: p.color,
    sectionId: p.sectionId,
    links: p.links,
    mapPin: p.mapPin,
    publishAt: p.displayWindow?.startAt,
    hideAt: p.displayWindow?.endAt,
  };
  for (const k of fields[action]) if (args[k] !== undefined) patch[k] = args[k];
  const [validated] = aiPosts([patch], sections);
  const r = updatePost(
    b,
    who,
    { ...asInput(validated), postId: p.id, baseRevision: p.revision, operationId: 'ai-' + id },
    now,
  );
  r.post.aiOrigin.revision = r.post.revision;
  return record(b, who, id, action, { id: r.post.id, revision: r.post.revision }, now, signature);
}
