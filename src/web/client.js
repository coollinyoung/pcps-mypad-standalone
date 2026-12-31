import {setupLesson} from './lesson-client.js';
import {guide, rememberLearning} from './learning-rules.js';
import { installLeaveGuard, postSnapshot } from "./unsaved-changes.js";
import { vividPaper, addVividOptions, paintPaper } from './vivid-colors.js';
import {setupWallInk} from './wall-ink-client.js';
import {mediaType,MEDIA_BYTES} from './media-policy.js';
import {allowed,storagePanel,playback,checkSelection,player,createPoster} from './media-client.js';
import { createStudentLab } from './student-lab.js';
import { setupStudentLab } from './student-lab-client.js';
import { setupPinEditor, setupBoardMap } from './map-client.js';
/**
 * 【繁體中文註解版】瀏覽器主控制器：把各功能接到實際畫面
 * Index.html 提供固定元素 ID，本檔以 state 保存目前登入、看板快照、草稿與操作狀態，再把相依函式注入各 setup… 模組。
 * sendAPI 統一處理本機 HTTP RPC；功能模組不直接掌握 Google 密鑰。非同步回應可能晚於登出或切換看板，因此需比對 token、refreshId 或操作代次。
 * 文字雲同步請一併查看 cloud-polling.js 與 src/server/boards.mjs。
 */
import { setupPostTime, appendScheduled, appendTimeBadge, createPostClock } from './post-time-client.js';
import { pollVersion, postVisibleAt } from './post-time.js';
import { setupTeacherHome, confirmPurge, trashResult } from "./teacher-home-client.js";
import { setupTeacherDrive } from "./teacher-drive-client.js";
import { classCodeText } from "./class-code.js";
import sha256 from "node-forge/lib/sha256.js";
import { wantsTeacherHome } from "./teacher-home.js";
import { setupActivitySchedules } from "./activity-schedule-client.js";
import {
  clientWindow,
  windowLabel,
  syncActivityClock,
  activityNow,
} from "./activity-time.js";
import { setupPeerReview } from "./peer-review-client.js";
import { sectionPosts, layoutCard, layoutSection, finishLayout } from "./board-layout.js";
import { setupPostHighlights } from "./post-highlights-client.js";
import { createContentTimestamps, formatContentTime } from "./content-time.js";
import { setupGroups } from "./groups-client.js";
import { mayPostToSection, groupAllowsPosting } from "./group-access.js";
import { setupCourseSharing } from "./course-client.js";
import { setupTeacherCourse } from "./teacher-course-client.js";
import { showAccountIdentity, showAccountEmails, setupDisplayName } from "./account-identity-client.js";
import { setupBlankBoards } from "./board-create-client.js";
import { setupCoTeachers } from "./co-teachers-client.js";
import { enabledFeature } from "./feature-settings.js";
import { setupStickyBoard } from "./sticky-client.js";
import { createLoginDestination } from "./login-navigation.js";
import { setupLogin } from "./login-client.js";
import { createPendingLoginStore } from "./login-storage.js";
import { finishLoginRedirect } from "./login-redirect.js";
import { setupAccountLinks } from "./account-links-client.js";
import { createHostedStorage } from "./hosted-storage.js";
import { setupFullscreen } from "./fullscreen.js";
import { uploadFile, attachmentBlob } from "./transfer-client.js";
import { setupPostViewer } from "./post-viewer.js";
import {
  parseYouTube,
  youtubeVideos,
  createYouTubePreview,
} from "./youtube.js";
import { createPdfReader } from "./pdf-reader.js";
import { loadPrivatePdf } from "./pdf-runtime.js";
import { createStudentViewAccess } from "./student-view.js";
import { cleanLink, MAX_FILE_BYTES } from "./core.js";
import { setupWordCloud } from "./word-cloud-client.js";
import { setupParticipation } from './participation-client.js';
import { setupLottery } from "./lottery-client.js";
import { setupBoardZoom } from "./board-zoom.js";
import { setupPreviews } from "./link-preview-client.js";
import { postPreviewLinks, previewURL } from "./link-preview.js";
import { setupBoardScroll } from "./board-scroll.js";
import { setupSections } from "./section-client.js";
import { setupPostMovement } from "./post-move-client.js";
import { setupResponses } from "./responses-client.js";
import { setupDeletion } from "./delete-client.js";
import { createBoardPolling } from "./board-polling.js";
import { createBoardMessage } from "./board-message.js";
import { setupCopying } from "./copy-client.js";
import { setupBoardCopies } from "./board-copy-client.js";
import { backgroundPhotos } from "./background-photos.js";
import { setupAppearance } from "./appearance-client.js";
import { setupMenu } from "./menu-client.js";
import { setupJoinCode } from "./join-code-client.js";
import { setupPresentations } from "./presentation-client.js";
import { setupSharing } from "./share-client.js";
import {
  isPhoto,
  movePhoto,
  attachmentProblem,
  MAX_ALBUM_ITEMS,
} from "./photo-album.js";
import { isApplePhoto, prepareAlbumPhoto } from "./album-photo.js";
import { setupAlbums } from "./album-client.js";
const embedMode = document.body.dataset.embed || "";
const boardId = document.body.dataset.board || "";
const homeIntent = wantsTeacherHome({
  boardId,
  view: document.body.dataset.view,
  wordcloud: document.body.dataset.wordcloud,
  embed: embedMode,
});
const joinFromHome = homeIntent && !boardId;
const hostedStorage = createHostedStorage(
  window,
  document.body.dataset.entryOrigin,
  document.body.dataset.entryNonce,
);
const scopedKey = (k) =>
  boardId && k !== "mypad:session" ? k + ":board:" + boardId : k;
// 主要頁面狀態集中在 state；切換帳號時需要一起清理，避免前一位使用者的草稿或權限殘留。
const $ = (id) => document.getElementById(id),
  state = {
    token: null,
    identity: null,
    board: null,
    busy: false,
    boardIdentity: null,
    refreshId: 0,
    failures: 0,
    attachments: [],
    photoLayout: "list",
    operationId: null,
    lastFocus: null,
    stream: null,
    pickerActive: false,
  };
addVividOptions($('postColor'));
const colorMap = {
  ...vividPaper,
  ink: "#202b29",
  white: "#fffefa",
  rose: "#f9dce1",
  amber: "#ffe9a6",
  mint: "#d4eadd",
  blue: "#d6e8f7",
  violet: "#e8dcf5",
};
// session 與草稿優先委託 HTTPS 外殼保存；直接進入 Apps Script 時使用瀏覽器 sessionStorage 備援。
const store = {
  get(k) {
    if (studentLab.drafts) return studentLab.drafts.get(k) ?? null;
    try {
      return hostedStorage
        ? hostedStorage.get("session", scopedKey(k))
        : sessionStorage.getItem(scopedKey(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    if (studentLab.drafts) return studentLab.drafts.set(k, v);
    try {
      if (hostedStorage) hostedStorage.set("session", scopedKey(k), v);
      else sessionStorage.setItem(scopedKey(k), v);
    } catch {}
  },
  remove(k) {
    if (studentLab.drafts) return studentLab.drafts.delete(k);
    try {
      if (hostedStorage) hostedStorage.set("session", scopedKey(k), null);
      else sessionStorage.removeItem(scopedKey(k));
    } catch {}
  },
};
const loginStore = createPendingLoginStore(window, boardId);
const mediaCache = new Map(),
  mediaSizes = new Map();
const voting = new Set(),
  voteMessages = new Map();
// 呼叫順序為唯讀預覽 → 練習分頁 → 正式傳輸。一般操作須走 api，
// 直接呼叫 sendAPI 會跳過預覽限制與測試學生的本機攔截。
const studentLab = createStudentLab(sendAPI);
const viewAccess = createStudentViewAccess(studentLab.call);
const api = (name, ...args) => {
  const result=viewAccess.call(name,...args);
  if(!['addComment','submitPost','saveStickyNote'].includes(name)) return result;
  return Promise.resolve(result).then(r=>{
    if(r?.saved && args[0]===state.token) rememberLearning(state,name,args[1]);
    return r;
  });
};
/**
 * sendAPI — 將 JSON 請求送往同源的本機 API；由伺服器驗證登入、看板成員與操作權限。
 */
async function sendAPI(name, ...args) {
  // Windows 版直接呼叫同源 HTTP API；身分與所有權限仍由伺服器驗證。
  const requestBoardId = [
    "listMyBoards",
    "joinByCode",
    "getBoardCardBackground",
  ].includes(name)
    ? ""
    : boardId;
  const response = await fetch("/api/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-MyPad-Request": "1" },
    body: JSON.stringify({ boardId: requestBoardId, name, args }),
  });
  const result = await response.json();
  if (!result.ok)
    throw result.error || { message: "連線中斷，請保留草稿重試。" };
  return result.value;
}
const tell = createBoardMessage($("boardFeedback"));
/**
 * handle：統一處理 RPC 錯誤，包含登入失效時的畫面與身分清理。
 */
function handle(error) {
  if (error.code === "VIEW_CHANGED") return;
  if (studentLab.active && ['FORBIDDEN', 'JOIN_REQUIRED'].includes(error.code) && error.labAccessLost) {
    toggleStudentView();
    return;
  }
  if (error.code === "BOARD_DELETED") {
    const teacher = state.previewTeacher || state.board?.role === "teacher";
    labUI.reset();
    viewAccess.reset();
    state.previewTeacher = false;
    state.board = {
      deleted: true,
      role: teacher ? "teacher" : "student",
      title: "看板已刪除",
      version: 0,
    };
    state.failures = 0;
    render();
    return;
  }
  tell(error.message || "操作未完成，請稍後重試。", true);
  if (error.code === "LOGIN_REQUIRED") resetLogin();
}
/**
 * hint：更新表單提示，將驗證問題放在對應操作附近。
 */
function hint(message) {
  $("saveStatus").textContent = message;
}
/**
 * id — 產生 32 位元組亂數並轉為 64 字元十六進位字串，用作一次操作的唯一識別。重試同一操作時應沿用此值。
 */
function id() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
}
/**
 * digest — 對登入 verifier 計算 SHA-256，轉為 Base64URL 挑戰值。原 verifier 留在原瀏覽器，不直接放到 Google 授權網址。
 */
async function digest(v) {
  // 校園 HTTP 網址沒有 Web Crypto subtle；使用相同 SHA-256 演算法的 JS 實作。
  if (!crypto.subtle)
    return btoa(sha256.create().update(v, "utf8").digest().getBytes())
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
/**
 * el：建立 DOM 元素，文字內容使用文字節點，避免注入 HTML。
 */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
/**
 * syncAccount — 頁首姓名及 Email 的單一更新點；登入、還原 session 與登出都應經由同一顯示規則。
 */
function syncAccount(identity = state.identity) {
  showAccountIdentity($("accountName"), $("accountEmail"), identity);
}
/**
 * remember：記住可恢復的前端狀態，供重新整理或切換畫面接續。
 */
function remember() {
  if (studentLab.active) return;
  store.set(
    "mypad:session",
    JSON.stringify({ token: state.token, identity: state.identity }),
  );
}
/**
 * draftKey：依帳號與看板區分草稿的儲存鍵。
 */
function draftKey() {
  return (
    "mypad:draft:" +
    (state.identity?.sub || "none") +
    (state.editingPostId ? ":post:" + state.editingPostId : "")
  );
}
// 這份快照只在本頁記憶體比較，不取代作者與看板各自的草稿。
let initialPost = null;
function pendingPost() {
  if (!state.editorIdentity || initialPost === null) return '';
  if (state.attachments.some(a => a.file && !a.remote))
    return '貼文有尚未上傳的附件，離開後可能需要重新選取';
  if ($('linkInput').value.trim() || postSnapshot(postDraft()) !== initialPost)
    return '貼文尚未儲存或發布';
  return '';
}
function pendingWork() {
  if (!state.identity) return '';
  return pendingPost()
    || (responseUI.hasUnsaved() && '留言或回覆尚未送出')
    || (inkUI.hasUnsaved() && '畫筆或共作白板尚未儲存')
    || (stickyUI.hasUnsaved() && '便利貼尚未儲存')
    || (wordCloudUI.hasUnsaved() && '文字雲尚未儲存')
    || (peerReviewUI.hasUnsaved() && '互評尚未送出')
    || (appearanceUI.hasUnsaved() && '看板外觀尚未儲存')
    || (activityScheduleUI.hasUnsaved() && '活動時間尚未儲存')
    || (menuUI.hasUnsaved() && 'AI 助教草稿尚未發布')
    || (participationUI.hasUnsaved() && '學習評量尚未儲存')
    || (lotteryUI.hasUnsaved() && '抽籤名單尚未儲存')
    || ($('sectionName').value.trim() && '新欄位尚未儲存')
    || '';
}
const leaveGuard = installLeaveGuard(window, pendingWork);
function requestCloseEditor() {
  if (state.busy) return;
  if (leaveGuard.confirmLeave('關閉貼文框', pendingPost())) closeEditor();
}

/**
 * saveDraft — 只保存目前作者的編輯草稿與已取得的附件描述，排除無法序列化的 File 及暫時預覽 URL；草稿不代表發布成功。
 */
function saveDraft() {
  // 草稿須跟著登入者及看板切換。保存可重建的欄位，不把 File 或暫時預覽網址當成已上傳附件。
  if (!state.identity || !state.editorIdentity) return;
  store.set(draftKey(), JSON.stringify(postDraft()));
}
function postDraft() {
  return {
    mapPin: pinEditor.read(),
    postTime: postTime.draft(),
    title: $("postTitle").value,
    body: $("postBody").value,
    sectionId: $("postSection").value,
    color: $("postColor").value,
    operationId: state.operationId,
    editingPostId: state.editingPostId || null,
    baseRevision: state.editBaseRevision,
    whiteboardEnabled: !!state.whiteboardEnabled,
    whiteboardDraft: state.stickyDraft,
    stickyCollaboration: state.stickyCollaboration,
    poll: state.pollDraft || null,
    photoLayout: state.photoLayout,
    attachments: state.attachments.map(({ file, preview, ...a }) => a),
    at: Date.now(),
  };
}
/**
 * syncComposerFeatures：依老師功能開關更新編輯器可用的投稿工具。
 */
function syncComposerFeatures() {
  $('mediaTool').hidden=!allowed(state.board,'upload');
  $('mediaTool').disabled=state.busy||!enabledFeature(state.board,'uploads')||!allowed(state.board,'upload');
  const disabled = (key) => state.busy || !enabledFeature(state.board, key);
  for (const [key, ids] of Object.entries({
    uploads: [
      "uploadTool",
      "albumTool",
      "cameraTool",
      "startCamera",
      "capturePhoto",
      "cameraFallback",
    ],
    links: ["linkTool", "addLink"],
    polls: ["pollTool"],
    whiteboard: ["stickyTool"],
  }))
    for (const name of ids) {
      $(name).disabled = disabled(key);
      $(name).title = enabledFeature(state.board, key)
        ? ""
        : "老師已暫停這項功能";
    }
  if (!enabledFeature(state.board, "uploads")) stopCamera();
}
/**
 * changed：標示草稿內容已變動並更新可發布狀態。
 */
function changed() {
  if (state.busy) return;
  state.operationId = id();
  saveDraft();
  publishState();
}
/**
 * publishState：計算發布按鈕狀態，避免不完整或重複送出。
 */
function publishState() {
  // WebKit 在文字欄失焦時先觸發 change。這時重建按鈕文字會讓第一次輕觸失去 click。
  const button = $("submitButton"),
    label = postTime.submitLabel(state.editingPostId);
  if (button.textContent !== label) button.textContent = label;
  const options = state.pollDraft?.options,
    validPoll =
      !options ||
      (options.length >= 2 &&
        options.length <= 6 &&
        options.every((o) => o.label.trim()) &&
        new Set(options.map((o) => o.label.trim())).size === options.length);
  button.disabled =
    state.busy ||
    !!attachmentProblem(state.attachments, state.photoLayout) ||
    (state.photoLayout === "album" && !state.attachments.some(isPhoto)) ||
    !mayPostToSection(state.board, $("postSection").value) ||
    (state.editingPostId &&
      !mayPostToSection(
        state.board,
        editingPost()?.sectionId,
      )) ||
    !$("postTitle").value.trim() ||
    !validPoll ||
    (!$("postBody").value.trim() &&
      !pinEditor.read() &&
      !state.attachments.length &&
      !options &&
      !state.whiteboardEnabled);
  $("colorDot").style.background = colorMap[$("postColor").value];
  syncComposerFeatures();
}
/**
 * setBusy：在保存期間停用相關控制，完成後恢復操作。
 */
function setBusy(value) {
  state.busy = value;
  $("postForm")
    .querySelectorAll("input,select,textarea,button")
    .forEach((e) => (e.disabled = value));
  renderPollEditor();
  renderAttachments();
  renderStickyTool();
  publishState();
}
/**
 * pollLocked：判斷編輯或拖曳狀態是否需要暫緩重繪看板。
 */
function pollLocked() {
  return !!editingPost()?.poll
    ?.total;
}
/**
 * renderPollEditor：呈現投票題目與選項的編輯欄位。
 */
function renderPollEditor() {
  const draft = state.pollDraft,
    locked = pollLocked();
  $("pollEditor").hidden = !draft;
  $("pollTool").setAttribute("aria-pressed", String(!!draft));
  $("pollOptions").replaceChildren();
  if (!draft) return;
  $("pollEditHint").textContent = locked
    ? "已有人投票，選項不可變更或移除；其他內容仍可編輯。"
    : "使用主題作為問題，設定 2～6 個不同選項，每項最多 80 字。每人一票，可更改選擇。";
  draft.options.forEach((o, i) => {
    const row = el("div", "poll-edit-row"),
      field = el("input"),
      remove = el("button", "quiet", "×");
    field.value = o.label;
    field.maxLength = 80;
    field.placeholder = "選項 " + (i + 1);
    field.setAttribute("aria-label", "投票選項 " + (i + 1));
    field.disabled = locked || state.busy;
    field.oninput = () => {
      o.label = field.value;
    };
    remove.type = "button";
    remove.setAttribute("aria-label", "移除投票選項 " + (i + 1));
    remove.disabled = locked || state.busy || draft.options.length <= 2;
    remove.onclick = () => {
      draft.options.splice(i, 1);
      renderPollEditor();
      changed();
    };
    row.append(field, remove);
    $("pollOptions").append(row);
  });
  $("addPollOption").disabled =
    locked || state.busy || draft.options.length >= 6;
  $("removePoll").disabled = locked || state.busy;
}
/**
 * pollBox：建立貼文內的投票選項與結果區。
 */
function pollBox(post) {
  const poll = post.poll,
    box = el("section", "poll-results");
  box.dataset.pollPost = post.id;
  box.setAttribute("aria-label", "投票：" + post.title);
  box.append(el("div", "poll-heading", "單選投票"));
  poll.options.forEach((o) => {
    const selected = o.id === poll.myOptionId,
      percent = poll.total ? Math.round((o.count / poll.total) * 100) : 0,
      button = el("button", "poll-option"),
      fill = el("span", "poll-fill"),
      label = el("span", "poll-label", o.label),
      count = el("span", "poll-count", o.count + " 票 · " + percent + "%");
    button.type = "button";
    button.setAttribute("aria-pressed", String(selected));
    button.setAttribute(
      "aria-label",
      (selected ? "已選擇：" : "投票給：") +
        o.label +
        "，" +
        o.count +
        " 票，" +
        percent +
        "%",
    );
    button.disabled =
      !!state.board?.studentView ||
      voting.has(post.id) ||
      post.status !== "published" ||
      state.board?.settings?.polls === false ||
      !clientWindow(state.board, "polls", post.id).open;
    fill.style.width = percent + "%";
    fill.setAttribute("aria-hidden", "true");
    if (selected) label.prepend(el("span", "poll-check", "✓ "));
    button.append(fill, label, count);
    button.onclick = () => vote(post, o.id);
    box.append(button);
  });
  const time = clientWindow(state.board, "polls", post.id);
  if (time.configured)
    box.append(
      el("small", "activity-time-hint", windowLabel(time, activityNow())),
    );
  box.append(el("div", "poll-total", "共 " + poll.total + " 人投票"));
  const status = el("p", "poll-status");
  status.setAttribute("role", "status");
  status.textContent = state.board?.studentView
    ? "學生檢視為唯讀，顯示目前投票結果。"
    : state.board?.settings?.polls === false
      ? "老師已暫停投票，結果仍保留。"
      : !time.open
        ? "目前不開放投票，結果仍保留。"
        : voting.has(post.id)
          ? "正在保存投票…"
          : voteMessages.get(post.id) ||
            (post.status !== "published"
              ? "發布後即可投票。"
              : poll.myOptionId
                ? "已投票，點選其他選項可更改。"
                : "點選一個選項即可投票。");
  box.append(
    status,
    el("small", "poll-sync", "自己的票即時確認；其他票每 3 秒檢查更新。"),
  );
  return box;
}
/**
 * updatePollBox：以新資料同步投票結果，保留相應互動狀態。
 */
function updatePollBox(post) {
  const old = [...document.querySelectorAll("[data-poll-post]")].find(
    (e) => e.dataset.pollPost === post.id,
  );
  if (old && post.poll) old.replaceWith(pollBox(post));
}
/**
 * vote — 送出明確的選項 ID、個人投票版本與 operationId。只有 saved 回應才顯示成功，較舊 session 的結果不能寫進目前畫面。
 */
async function vote(post, optionId) {
  // 同一篇貼文只允許一個投票請求在途，其他投票仍可操作。是否接受這一票，還要由服務端檢查選項版本與截止時間。
  if (
    voting.has(post.id) ||
    optionId === post.poll.myOptionId ||
    state.board?.settings?.polls === false ||
    !clientWindow(state.board, "polls", post.id).open
  )
    return;
  const token = state.token,
    wasVoted = !!post.poll.myOptionId,
    input = {
      postId: post.id,
      optionId,
      pollRevision: post.poll.revision,
      baseRevision: post.poll.myRevision,
      operationId: id(),
    };
  voting.add(post.id);
  voteMessages.delete(post.id);
  updatePollBox(post);
  try {
    const r = await api("castVote", token, input);
    if (token !== state.token) return;
    if (!r.saved) throw { message: "尚未確認保存，請重新整理確認後再試。" };
    state.refreshId++;
    const current = state.board?.posts.find((p) => p.id === post.id);
    if (current && r.version >= state.board.version) {
      current.poll = r.poll;
      state.renderedVersion = null;
    }
    voteMessages.set(post.id, wasVoted ? "已更改投票。" : "投票已保存。");
    voting.delete(post.id);
    if (current) updatePollBox(current);
    await refresh();
  } catch (e) {
    if (token === state.token) {
      voteMessages.set(
        post.id,
        e.message || "投票尚未確認，請重新整理確認後再試。",
      );
      handle(e);
      await refresh();
    }
  } finally {
    voting.delete(post.id);
    if (token === state.token) {
      const current = state.board?.posts.find((p) => p.id === post.id);
      if (current) updatePollBox(current);
    }
  }
}
/**
 * disposeAttachments：釋放附件預覽資源，避免持續占用 Blob URL 與記憶體。
 */
function disposeAttachments() {
  state.attachments.forEach((a) => {
    if (a.preview) URL.revokeObjectURL(a.preview);
  });
  state.attachments = [];
}
/**
 * stopCamera：停止相機媒體串流，離開拍攝介面後不繼續使用鏡頭。
 */
function stopCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = null;
  $("cameraVideo").srcObject = null;
  $("cameraVideo").hidden = true;
  $("capturePhoto").hidden = true;
  $("startCamera").hidden = false;
}
/**
 * resetLogin — 登出／登入過期時停止排程、關閉功能視窗並清除身分與媒體快取。已在途的請求還可能回來，因此其他回呼仍需做身分檢查。
 */
function resetLogin() {
  // 舊請求可能仍在途中。加入有狀態的功能時，連同計時器、物件網址與身分快取一起檢查。
  if (studentLab.active) state.editorIdentity = null;
  displayNameUI.close();
  boardMap.detach(true);
  pinEditor.close();
  state.renderedVersion = null;
  homeUI.reset();
  labUI.reset();
  viewAccess.reset();
  state.previewTeacher = false;
  syncStudentView();
  state.busy = false;
  postViewerUI.reset();
  stickyUI.reset();
  wordCloudUI.reset();
  albumUI.reset();
  appearanceUI.reset();
  joinCodeUI.reset();
  menuUI.reset();
  copyUI.reset();
  boardCopyUI.reset();
  blankBoardUI.reset();
  courseUI.reset();
  teacherCourseUI.reset();
  coTeacherUI.reset();
  groupsUI.reset();
  peerReviewUI.reset();
  activityScheduleUI.reset();
  shareUI.reset();
  presentationUI.reset();
  responseUI.reset();
  postUI.reset();
  highlightUI.reset();
  sectionUI.reset();
  $("sectionDialog").close();
  $("sectionName").value = "";
  state.sectionOperation = null;
  participationUI.reset(); lessonUI.reset();
  lotteryUI.reset();
  saveDraft();
  boardPolling.stop();
  postClock.stop();
  state.boardIdentity = null;
  state.failures = 0;
  state.refreshId++;
  stopCamera();
  disposeAttachments();
  mediaCache.forEach((url) => URL.revokeObjectURL(url));
  mediaCache.clear();
  mediaSizes.clear();
  voting.clear();
  voteMessages.clear();
  state.pollDraft = null;
  state.token = null;
  state.identity = null;
  initialPost = null;
  state.editorIdentity = null;
  state.editingPostId = null;
  inkUI.reset();
  state.board = null;
  $("deleteDialog").close();
  $("trashDialog").close();
  $("reloadDialog").close();
  store.remove("mypad:session");
  syncAccount(null);
  $("logoutButton").hidden = true;
  loginUI.reset();
  accountLinksUI.reset();
  teacherDriveUI.reset();
  [
    "board",
    "boardTools",
    "ownerBar",
    "newPostButton",
    "joinPanel",
    "editorOverlay",
    "lotteryButton",
    "deletedBoardPanel",
  ].forEach((k) => ($(k).hidden = true));
  boardScroll.refresh();
}
/**
 * schedule：安排下一次看板讀取，交由輪詢器控制請求頻率。
 */
function schedule() {
  boardPolling.schedule();
}
/**
 * refresh：更新看板內容，處理讀取結果與登入／網路錯誤。
 */
const pinEditor = setupPinEditor(changed);
const boardMap = setupBoardMap();
const postTime = setupPostTime(changed);
const postClock = createPostClock(
  () => !homeUI.active && state.board,
  () => {
    state.renderedVersion = null;
    render(true);
    refresh();
  },
);
function editingPost() {
  const match = (p) => p.id === state.editingPostId;
  return (state.board?.teacherPosts || state.board?.posts)?.find(match);
}
function refresh() {
  return boardPolling.request();
}
/**
 * 教師的唯讀學生檢視與可操作的測試學生共用切換流程。
 */
const labUI = setupStudentLab({ state, lab: studentLab, fetchView: token => sendAPI('getStudentBoard', token), switchView: toggleStudentView, handle, openGroups: () => groupsUI.openPractice() });
function syncStudentView() {
  const button = $("studentViewButton"),
    active = viewAccess.active;
  const allowed = !embedMode && !homeUI.active && !!state.token && !!state.previewTeacher;
  labUI.sync(allowed && !active);
  button.hidden = !allowed || studentLab.active;
  $("teacherHomeButton").hidden =
    !!embedMode || homeUI.active || !state.token || viewAccess.active || studentLab.active;
  button.disabled = !!state.switchingView;
  button.textContent = active ? "返回老師模式" : "學生檢視";
  button.setAttribute("aria-pressed", String(active));
  button.title = active
    ? "結束唯讀預覽，返回老師模式"
    : "預覽學生可見的內容（唯讀）";
  document.body.classList.toggle("student-preview", active);
  if (window.MYPAD_DEMO) $("demoSwitch").hidden = active || studentLab.active;
}
/**
 * toggleStudentView — 切換唯讀學生檢視或測試學生身分，先完成或阻擋忙碌中的寫入並清掉舊視圖資源，再透過專用 RPC 重新取得資料。
 */
async function toggleStudentView(entry = null) {
  // 唯讀檢視和可操作的練習副本共用切換入口。前者改寫讀取請求，後者暫換登入身分。
  const testing = studentLab.active || !!entry;
  if ((!state.previewTeacher && !studentLab.active) || state.switchingView) return;
  if (
    viewAccess.busy ||
    state.busy ||
    state.pickerActive ||
    state.addingSection ||
    state.restoring ||
    voting.size ||
    sectionUI.isDragging() ||
    postUI.isDragging()
  ) {
    tell("請先完成目前操作，再切換檢視。", true);
    return;
  }
  if (!leaveGuard.confirmLeave('切換檢視')) return;
  saveDraft();
  stopCamera();
  disposeAttachments();
  initialPost = null;
  state.editorIdentity = null;
  state.editingPostId = null;
  postViewerUI.reset();
  stickyUI.reset();
  wordCloudUI.reset();
  albumUI.reset();
  appearanceUI.reset();
  joinCodeUI.reset();
  menuUI.reset();
  copyUI.reset();
  boardCopyUI.reset();
  blankBoardUI.reset();
  courseUI.reset();
  teacherCourseUI.reset();
  coTeacherUI.reset();
  groupsUI.reset();
  peerReviewUI.reset();
  activityScheduleUI.reset();
  shareUI.reset();
  presentationUI.reset();
  responseUI.reset();
  participationUI.reset(); lessonUI.reset();
  lotteryUI.reset();
  sectionUI.reset();
  postUI.reset();
  highlightUI.reset();
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
  $("editorOverlay").hidden = true;
  imageObserver.disconnect();
  mediaCache.forEach((url) => URL.revokeObjectURL(url));
  mediaCache.clear();
  mediaSizes.clear();
  voteMessages.clear();
  // 共用切換清理流程，唯讀預覽及練習模式互斥，舊請求失效。
  viewAccess.set(!testing && !viewAccess.active);
  if (entry) studentLab.enter(state, entry.index, entry.groupId, entry.view);
  else if (studentLab.active) studentLab.leave(state);
  syncAccount();
  state.switchingView = true;
  state.refreshId++;
  inkUI.reset();
  state.board = null;
  state.boardIdentity = null;
  state.renderedVersion = null;
  state.renderedIdentity = null;
  ["board", "boardTools", "ownerBar", "newPostButton", "lotteryButton"].forEach(
    (k) => ($(k).hidden = true),
  );
  boardMap.detach(true);
  pinEditor.close();
  $("board").replaceChildren();
  syncStudentView();
  menuUI.sync();
  tell("正在切換檢視…");
  try {
    const loaded = await refresh();
    if (loaded) tell("");
  } finally {
    state.switchingView = false;
    participationUI.sync(); lessonUI.sync();
    syncStudentView();
    $(testing ? 'testStudentButton' : 'studentViewButton').focus();
  }
}
$("studentViewButton").onclick = () => toggleStudentView();
/**
 * readLatestBoard：依目前教師或學生檢視狀態取得正確的資料投影。
 */
async function readLatestBoard() {
  // 等待期間可能換了看板、分頁角色或登入者。套用快照前要比對發出時的狀態。
  if (!state.token || homeUI.active) return;
  const n = ++state.refreshId,
    token = state.token,
    identity = state.identity?.sub,
    preview = viewAccess.active,
    knownVersion =
      state.boardIdentity === identity
      ? pollVersion(state.board?.version, state.board?.nextPostChangeAt, state.board?.displayRevision)
      : undefined;
  const current = () =>
    !homeUI.active &&
    n === state.refreshId &&
    token === state.token &&
    identity === state.identity?.sub &&
    preview === viewAccess.active;
  try {
    const readMethod = embedMode ? "getEmbedBoard" : "getBoard";
    const b = await (knownVersion === undefined
      ? api(readMethod, token)
      : api(readMethod, token, knownVersion));
    if (!current()) return;
    syncActivityClock(b.serverNow);
    if (!b.notModified) {
      if (
        !b.deleted &&
        !state.board?.deleted &&
        state.boardIdentity === identity &&
        b.version < state.board?.version
      )
        return;
      if (b.nextPostChangeAt !== state.board?.nextPostChangeAt ||
          b.displayRevision !== state.board?.displayRevision) state.renderedVersion = null;
      if (typeof b.myDisplayName === 'string' && b.myDisplayName !== (state.identity.displayName || '')) {
        state.identity.displayName = b.myDisplayName;
        remember();
      }
      // 只有筆跡變動時保留影片播放、鍵盤焦點與捲動位置。
      if(Number.isInteger(b.inkBaseVersion) && Number.isInteger(state.renderedVersion)
        && state.renderedVersion>=b.inkBaseVersion && state.renderedVersion<b.version
        && state.boardIdentity===identity && state.board?.role===b.role)
        state.renderedVersion=b.version;
      state.board = b;
      postClock.receive(b);
      state.boardIdentity = identity;
    } else if (
      state.board?.role === "teacher" &&
      b.joinCode &&
      (state.board.joinCode !== b.joinCode ||
        state.board.joinCodeRevision !== b.joinCodeRevision)
    ) {
      state.board.joinCode = b.joinCode;
      state.board.joinCodeRevision = b.joinCodeRevision || 1;
      state.renderedVersion = null;
    }
    state.previewTeacher =
      !state.board?.deleted &&
      (state.board?.role === "teacher" || !!state.board?.studentView);
    syncStudentView();
    state.failures = 0;
    render();
    return true;
  } catch (e) {
    if (!current()) return;
    if (e.code === "JOIN_REQUIRED" && !e.labAccessLost) {
      showJoinPanel();
    } else {
      state.failures++;
      handle(e);
    }
  }
}
/** 主入口的學生先選課程，即使已加入預設看板，也不強制回到預設課程。 */
function showJoinPanel() {
  lessonUI.reset();
  postViewerUI.reset();
  albumUI.reset();
  boardPolling.stop();
  $("loginPanel").hidden = true;
  $("loginLoading").hidden = true;
  $("joinPanel").hidden = false;
  $("joinHeading").textContent = joinFromHome
    ? "輸入班級代碼，進入課程"
    : "加入老師的班級";
  $("joinHint").textContent = joinFromHome
    ? "輸入老師提供的 6 位數字，自動找到這台電腦上的對應課程。"
    : "請輸入這個看板的班級代碼；各課程的代碼不同。";
  syncAccount();
  $("logoutButton").hidden = false;
  menuUI.sync();
}
/** 只開啟伺服器核可的同源課程；課程網址不帶班級代碼或登入憑證。 */
function enterCourse(url) {
  const destination = new URL(url, location.href);
  if (destination.origin !== location.origin || destination.pathname !== "/")
    throw new Error("課程連結不正確，請重新整理後再試。");
  leaveGuard.navigate('切換看板', () => location.assign(destination.href));
}
/**
 * blobFrom：把附件回應轉成瀏覽器 Blob，供預覽或下載使用。
 */
function blobFrom(r) {
  const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: r.mime });
}
/**
 * fileURL：取得附件的暫存物件網址，避免公開 Drive 原始檔案。
 */
// 下載過程可能跨越登出和重新登入。最後一段收完仍要核對 token，才可為附件建立瀏覽器暫存網址。
async function fileURL(post, a, progress = () => {}) {
  if (mediaCache.has(a.id)) return mediaCache.get(a.id);
  const token = state.token,
    check = () => {
      if (state.token !== token) throw Error("請重新登入後開啟附件。");
    };
  const blob = await attachmentBlob(api, token, post.id, a.id, {
    check,
    progress,
  });
  check();
  const url = URL.createObjectURL(blob);
  while (
    mediaCache.size &&
    (mediaCache.size >= 24 ||
      [...mediaSizes.values()].reduce((n, s) => n + s, 0) + blob.size >
        128 * 1024 * 1024)
  ) {
    const key = mediaCache.keys().next().value;
    URL.revokeObjectURL(mediaCache.get(key));
    mediaCache.delete(key);
    mediaSizes.delete(key);
  }
  mediaCache.set(a.id, url);
  mediaSizes.set(a.id, blob.size);
  return url;
}
/**
 * download：觸發瀏覽器下載附件並管理暫存資源。
 */
async function download(post, a, button) {
  if(mediaType(a)&&!allowed(state.board,'download'))return;
  const label = button.textContent;
  button.disabled = true;
  try {
    const url = await fileURL(post, a, (n, total) => {
        button.textContent = "下載中 " + Math.floor((n / total) * 100) + "%";
      }),
      link = el("a");
    link.href = url;
    link.download = a.name;
    link.click();
  } catch (e) {
    handle(e);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}
const imageObserver = new IntersectionObserver(
  (entries) =>
    entries.forEach(async (entry) => {
      if (!entry.isIntersecting) return;
      const wrap = entry.target;
      imageObserver.unobserve(wrap);
      const { post, a } = wrap.attachmentData;
      if (a.size > 5 * 1024 * 1024) return;
      try {
        const url = await fileURL(post, a);
        if (!wrap.isConnected) return;
        const img = el("img");
        img.alt = a.name;
        img.src = url;
        wrap.prepend(img);
      } catch {}
    }),
  { rootMargin: "50px" },
);
/**
 * renderReviewMode：更新審核模式與待審作品相關提示。
 */
function renderReviewMode() {
  const b = state.board;
  if (!b) return;
  const required = b.moderationRequired !== false,
    teacher = b.role === "teacher";
  $("moderationStatus").textContent = required
    ? "先審核後發布"
    : "免審核・直接發布";
  $("moderationStatus").dataset.direct = String(!required);
  $("moderationToggle").hidden = !teacher;
  $("moderationToggle").setAttribute("aria-checked", String(required));
  $("editNotice").hidden = teacher && !state.editingPostId;
  $("editNotice").textContent = teacher
    ? "編輯自己的貼文；原有附件會保留，可移除或加入新附件。"
    : required
      ? state.editingPostId
        ? "修改後會重新等待老師審核，核准後同學才能看見。"
        : "投稿後會等待老師審核，核准後同學才能看見。"
      : state.editingPostId
        ? "目前免審核，修改儲存後會直接更新到看板。"
        : "目前免審核，發布後同學可以直接看見。";
  $("trashPolicy").textContent =
    "只有你能還原自己的貼文。" +
    (required
      ? "學生還原後須重新經老師審核。"
      : "目前免審核，學生還原後會直接發布。") +
    "清空後，貼文與專用附件將無法還原。";
}
/**
 * renderDeletedBoard：顯示已刪除看板狀態及具權限者的還原入口。
 */
function renderDeletedBoard() {
  if (!state.showingDeleted) {
    saveDraft();
    stopCamera();
    postViewerUI.reset();
    stickyUI.reset();
    wordCloudUI.reset();
    albumUI.reset();
    appearanceUI.reset();
    joinCodeUI.reset();
    menuUI.reset();
    copyUI.reset();
    shareUI.reset();
    presentationUI.reset();
    responseUI.reset();
    postUI.reset();
    highlightUI.reset();
    sectionUI.reset();
    participationUI.reset(); lessonUI.reset();
    lotteryUI.reset();
    document.querySelectorAll("dialog[open]").forEach((d) => {
      if (!["boardsDialog", "boardDeleteDialog"].includes(d.id)) d.close();
    });
    boardMap.detach(true);
    pinEditor.close();
    $("board").replaceChildren();
    $("embedContent").replaceChildren();
    mediaCache.forEach((url) => URL.revokeObjectURL(url));
    mediaCache.clear();
    mediaSizes.clear();
    state.renderedVersion = null;
    state.showingDeleted = true;
  }
  state.previewTeacher = false;
  syncStudentView();
  boardCopyUI.sync();
  blankBoardUI.sync();
  courseUI.sync();
  teacherCourseUI.sync();
  coTeacherUI.sync();
  groupsUI.sync();
  peerReviewUI.sync();
  activityScheduleUI.sync();
  [
    "board",
    "boardTools",
    "ownerBar",
    "newPostButton",
    "joinPanel",
    "loginPanel",
    "editorOverlay",
    "lotteryButton",
    "embedViewer",
  ].forEach((k) => ($(k).hidden = true));
  $("deletedBoardPanel").hidden = false;
  $("boardTitle").textContent = "看板已刪除";
  $("description").textContent = "";
  syncAccount();
  $("deletedBoardMessage").textContent =
    state.board?.role === "teacher" && !embedMode
      ? "您可以開啟「我的看板」切換其他看板，或從「已刪除看板」還原。"
      : "老師已刪除此看板，請向老師索取其他看板網址。";
  boardScroll.refresh();
}
/**
 * render — 將目前可見看板快照重建成畫面，協調角色、卡片、欄位及功能模組。此函式不應自行改變服務端權限或把渲染當作已保存。
 */
function render(force = false) {
  participationUI.sync(); lessonUI.sync();
  inkUI.update();
  storagePanel(state.board,api,state,refresh);
  // 重建卡片也會替換原來的 DOM。要跨刷新保留的輸入及焦點，請參考留言模組的 capture 與 restore。
  teacherDriveUI.sync();
  if (homeUI.active) return;
  syncStudentView();
  const b = state.board;
  if (!b) return;
  if (b.deleted) {
    renderDeletedBoard();
    return;
  }
  // 學生編輯中若貼文已不可見，保留個人草稿並收起編輯器。
  if (b.role === 'student' && state.editingPostId && !state.busy &&
      !$('editorOverlay').hidden && !editingPost()) {
    closeEditor();
    tell('這篇貼文目前無法檢視，已收起編輯器。');
  }
  state.showingDeleted = false;
  $("deletedBoardPanel").hidden = true;
  if (sectionUI.isDragging() || postUI.isDragging()) return;
  menuUI.sync();
  syncComposerFeatures();
  lotteryUI.sync();
  boardCopyUI.sync();
  blankBoardUI.sync();
  courseUI.sync();
  teacherCourseUI.sync();
  coTeacherUI.sync();
  groupsUI.sync();
  peerReviewUI.sync();
  activityScheduleUI.sync();
  joinCodeUI.sync();
  appearanceUI.sync();
  albumUI.sync();
  stickyUI.sync();
  wordCloudUI.sync();
  if (embedMode) {
    shareUI.renderEmbed(b, embedMode);
    return;
  }
  shareUI.sync();
  presentationUI.sync();
  sectionUI.sync();
  copyUI.sync();
  $("loginPanel").hidden = true;
  $("joinPanel").hidden = true;
  $("board").hidden = false;
  $("boardTools").hidden = false;
  syncAccount();
  $("logoutButton").hidden = false;
  $("newPostButton").hidden = (b.locked && b.role !== 'teacher') ||
    !b.sections.some(s => groupAllowsPosting(b, s));
  $("newPostButton").disabled =
    !!b.studentView || !b.sections.some((s) => mayPostToSection(b, s.id));
  $("newPostButton").title = b.sections.some((s) => groupAllowsPosting(b, s))
    ? ""
    : "目前沒有可投稿的欄位";
  $("lotteryButton").hidden = b.role !== "teacher";
  $("lotteryButton").disabled = b.settings?.lottery === false;
  renderReviewMode();
  if (!$("editorOverlay").hidden && pollLocked() && !$("removePoll").disabled)
    renderPollEditor();
  if (!$("editorOverlay").hidden) publishState();
  if (
    !force &&
    state.renderedVersion === b.version &&
    state.renderedIdentity === state.identity.sub
  )
    return;
  responseUI.capture();
  state.renderedVersion = b.version;
  state.renderedIdentity = state.identity.sub;
  const mapEntries = [];
  const layout = document.body.dataset.boardLayout || "columns";
  const selected = $("postSection").value,
    jump = $("sectionJump").value,
    savedBoardScroll = $("board").scrollLeft,
    scroll = {};
  document
    .querySelectorAll(".cards")
    .forEach((e) => (scroll[e.dataset.section] = e.scrollTop));
  imageObserver.disconnect();
  albumUI.resetCards();
  previewUI.reset();
  boardMap.detach();
  $("board").replaceChildren();
  $("sectionJump").replaceChildren();
  $("postSection").replaceChildren();
  $("sectionJump").disabled = !b.sections.length;
  if (!b.sections.length) sectionUI.renderEmpty();
  b.sections.forEach((s, index) => {
    const option = () => {
      const o = el("option", "", s.name);
      o.value = s.id;
      return o;
    };
    $("sectionJump").append(option());
    const allowedGroup = groupAllowsPosting(b, s);
    if (allowedGroup) {
      const postOption = option();
      postOption.disabled = !mayPostToSection(b, s.id);
      if (postOption.disabled) postOption.textContent += '（目前不開放投稿）';
      $('postSection').append(postOption);
    }
    const col = el("section", "column");
    col.id = "section-" + s.id;
    col.dataset.sectionId = s.id;
    const posts = sectionPosts(b.posts, s.id, layout),
      head = el("div", "column-header");
    head.append(
      el("h2", "", s.name),
      el("span", "count", String(posts.length)),
    );
    sectionUI.decorate(head, col, s, index, layout);
    copyUI.section(head, s);
    groupsUI.decorate(head, s);
    col.append(head);
    const time = clientWindow(b, "posting", s.id);
    if (time.configured)
      col.append(
        el("p", "activity-time-hint", windowLabel(time, activityNow())),
      );
    if ((!b.locked || b.role === "teacher") && allowedGroup) {
      const add = el("button", "add", "＋");
      add.setAttribute("aria-label", "在「" + s.name + "」新增貼文");
      add.disabled = !!b.studentView || !mayPostToSection(b, s.id);
      add.title = b.studentView ? "學生檢視為唯讀" : "";
      add.onclick = () => {
        if (!boardMap.newPost(s.id)) openEditor(s.id);
      };
      col.append(add);
    } else if (!allowedGroup)
      col.append(
        el(
          "p",
          "group-readonly-hint",
          '你可以查看這一組的貼文。',
        ),
      );
    appendScheduled(col, b, s, el, openEditor, askDelete);
    const cards = el("div", "cards");
    cards.dataset.section = s.id;
    posts.forEach((p) => {
      const card = el(layout === "table" ? "div" : "article", "card");
      card.dataset.postId = p.id;
      paintPaper(card, p.color || 'ink');
      appendTimeBadge(card, p, el);
      if (p.isMine) {
        const menu = el("details", "post-menu"),
          summary = el("summary", "", "⋯"),
          actions = el("div", "post-menu-actions");
        summary.setAttribute("aria-label", "貼文選單：" + p.title);
        const edit = el("button", "", "編輯貼文"),
          remove = el("button", "danger-text", "刪除貼文");
        edit.disabled = !mayPostToSection(b, p.sectionId);
        edit.onclick = () => {
          menu.open = false;
          openEditor(null, p);
        };
        remove.onclick = () => {
          menu.open = false;
          askDelete(p);
        };
        actions.append(edit, remove);
        menu.append(summary, actions);
        card.append(menu);
      }
      if (p.status !== "published")
        card.append(
          el(
            "span",
            "badge " + (p.status === "rejected" ? "rejected" : ""),
            p.status === "pending" ? "等待老師審核" : "老師未核准",
          ),
        );
      card.append(el("h3", "", p.title));
      const sticky = stickyUI.card(p);
      if (sticky) {
        card.append(sticky);
        const removeNote = stickyUI.deleteButton(p);
        // 貼文作者也可能是授課教師。整區權限看目前身分，不受作者或單張張數限制。
        const removeBoard = canRemoveStickyBoard(p);
        if (removeNote || removeBoard) {
          const controls = el('div', 'sticky-card-actions');
          if (removeNote) controls.append(removeNote);
          if (removeBoard) controls.append(makeRemoveStickyButton(p));
          card.append(controls);
        }
      }
      if (p.sketch) card.append(inkUI.sketchCard(p));
      const gallery = albumUI.card(p);
      if (gallery) card.append(gallery);
      (p.attachments || [])
        .filter((a) => !gallery || !isPhoto(a))
        .forEach((a) => {
          const wrap = el("div", "card-attachment"),
            button = el("button", "", "↓ " + a.name);
          wrap.dataset.attachmentId = a.id;
          if(mediaType(a)){
            const box=playback(api,state,boardId,p,a); box.dataset.attachmentId=a.id;
            if(allowed(b,'download')){ button.title='下載影音';button.onclick=()=>download(p,a,button);box.append(button); }
            card.append(box);return;
          }
          if (!/^image\/(png|jpeg|webp|gif)$/.test(a.mime))
            wrap.append(previewUI.attachment(p, a));
          button.title = "下載附件";
          button.onclick = () => download(p, a, button);
          wrap.append(button);
          card.append(wrap);
          if (/^image\/(png|jpeg|webp|gif)$/.test(a.mime)) {
            wrap.attachmentData = { post: p, a };
            imageObserver.observe(wrap);
          }
        });
      youtubeVideos(p).forEach((video) =>
        card.append(
          createYouTubePreview(video, (v) => postViewerUI.open(p, v)),
        ),
      );
      previewUI.links(p).forEach((preview) => card.append(preview));
      // 預覽不支援的網址仍保留可開啟連結；原始貼文內容完全不變。
      (p.links || [])
        .filter((url) => !postPreviewLinks(p).includes(previewURL(url)))
        .forEach((url) => {
          try {
            cleanLink(url);
            if (parseYouTube(url)) return;
            const a = el("a", "card-link", "↗ " + new URL(url).hostname);
            a.href = url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.append(el("small", "", url));
            card.append(a);
          } catch {}
        });
      if (p.body) card.append(el("p", "", p.body));
      if (p.poll) card.append(pollBox(p));
      const meta = el("div", "card-meta");
      meta.append(
        el("span", "", p.authorName + (p.isMine ? " · 我" : "")),
        createContentTimestamps(p),
      );
      card.append(meta);
      if (p.copiedFromName && p.copiedFromName !== p.authorName)
        card.append(el("div", "card-meta", "複製自：" + p.copiedFromName));
      if (b.role === "teacher" && p.status === "pending") {
        const actions = el("div", "card-actions");
        [
          ["published", "核准"],
          ["rejected", "不發布"],
        ].forEach(([decision, label]) => {
          const btn = el(
            "button",
            "small " + (decision === "rejected" ? "secondary" : ""),
            label,
          );
          btn.onclick = async () => {
            btn.disabled = true;
            try {
              await api(
                "moderatePost",
                state.token,
                p.id,
                decision,
                p.revision,
              );
              await refresh();
            } catch (e) {
              handle(e);
              await refresh();
            }
          };
          actions.append(btn);
        });
        card.append(actions);
      }
      postUI.decorate(card, p, layout);
      highlightUI.decorate(card, p);
      deletion.decorate(card, p);
      copyUI.post(card, p);
      responseUI.decorate(card, p);
      postViewerUI.decorate(card, p);
      if (layout === 'map') mapEntries.push({ post: p, card });
      cards.append(layoutCard(layout, card, s, p));
    });
    if (!posts.length)
      cards.append(el("div", "empty", allowedGroup ? '讓第一個想法，從你開始。' : '目前尚無貼文。'));
    layoutSection(layout, col, cards, s);
    $("board").append(col);
    cards.scrollTop = scroll[s.id] || 0;
  });
  if (b.role === "teacher") {
    const slot = el("div", "add-column-slot"),
      button = el("button", "add-column-button");
    button.id = "addSectionButton";
    button.type = "button";
    button.setAttribute("aria-label", "增加欄位");
    const plus = el("span", "add-column-plus", "＋");
    plus.setAttribute("aria-hidden", "true");
    button.append(plus, el("span", "", "增加欄位"));
    button.onclick = openSectionDialog;
    slot.append(button);
    $("board").append(slot);
  }
  $("board").scrollLeft = savedBoardScroll;
  finishLayout($("board"), layout);
  if (layout === 'map') {
    const canAdd = !b.studentView && b.sections.some(s => mayPostToSection(b, s.id));
    boardMap.mount(
      $('board'), mapEntries,
      canAdd ? (point, section) => openEditor(section, null, point) : null,
      thumb => imageObserver.observe(thumb),
    );
  }
  if (
    state.revealSectionId &&
    b.sections.some((s) => s.id === state.revealSectionId)
  ) {
    if (layout === "columns") $("board").scrollTo({ left: $("board").scrollWidth, behavior: "instant" });
    boardMap.openSections();
    const heading = document
      .getElementById("section-" + state.revealSectionId)
      ?.querySelector("h2");
    if (heading) {
      if (layout !== "columns") heading.scrollIntoView({ block: "nearest", inline: "start" });
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    state.revealSectionId = null;
  }
  boardScroll.refresh();
  if (b.sections.some((s) => s.id === selected && groupAllowsPosting(b, s)))
    $("postSection").value = selected;
  else if (!$("editorOverlay").hidden) {
    const missing = el("option", "", "原欄位已無法投稿，請選擇分享位置");
    missing.value = "";
    missing.disabled = true;
    $("postSection").prepend(missing);
    $("postSection").value = "";
    hint("原欄位已無法投稿，草稿已保留，請重新選擇「分享至」。");
    publishState();
  }
  if (b.sections.some((s) => s.id === jump)) $("sectionJump").value = jump;
  $("ownerBar").hidden = b.role !== "teacher";
  if (b.role === "teacher") {
    $("teacherJoinCode").textContent = b.joinCode;
  }
  const visibleAssets = new Set(
    b.posts.flatMap((p) => (p.attachments || []).map((a) => a.id)),
  );
  for (const [key, url] of mediaCache)
    if (!visibleAssets.has(key)) {
      URL.revokeObjectURL(url);
      mediaCache.delete(key);
    }
  $("trashButton").textContent =
    "我的回收區" + (b.trash?.length ? "（" + b.trash.length + "）" : "");
  if ($("trashDialog").open && !state.restoring) renderTrash();
  postViewerUI.sync();
  responseUI.restore();
  if (!$("editorOverlay").hidden) publishState();
}
/**
 * panel：切換主要頁面區塊，確保目前流程使用正確畫面。
 */
function panel(name) {
  ["link", "camera"].forEach((k) => {
    $(k + "Panel").hidden = k !== name;
    $(k + "Tool").classList.toggle("active", k === name);
  });
  if (name !== "camera") stopCamera();
}
/**
 * openSectionDialog：開啟新增欄位表單並準備輸入狀態。
 */
function openSectionDialog() {
  if (state.board?.role !== "teacher" || state.addingSection) return;
  state.sectionOperation = state.sectionOperation || id();
  $("sectionError").textContent = "";
  $("sectionDialog").showModal();
  $("sectionName").focus();
}
/**
 * createSection：提交新欄位，保存成功後更新看板。
 */
async function createSection(e) {
  e.preventDefault();
  if (state.addingSection || state.board?.role !== "teacher") return;
  const token = state.token,
    input = {
      operationId: state.sectionOperation || id(),
      name: $("sectionName").value,
    };
  state.sectionOperation = input.operationId;
  state.addingSection = true;
  $("sectionForm")
    .querySelectorAll("input,button")
    .forEach((e) => (e.disabled = true));
  $("sectionError").textContent = "";
  $("confirmSection").textContent = "新增中…";
  try {
    const r = await api("addSection", token, input);
    if (token !== state.token) return;
    if (!r.saved) throw { message: "尚未確認保存，請保留名稱並重試。" };
    // 一併套用完整看板及 sectionsRevision，不能先顯示新欄位卻保留舊版號。
    // 舊後端尚未回傳 board 時，先讀取成功再開放後續操作，避免快速更名誤報衝突。
    state.revealSectionId = r.section.id;
    if (r.board) applyBoardChange(r.board);
    else if (!(await refresh()))
      throw {
        message: "欄位已保存，但尚未讀取最新看板，請重試確認；不會重複新增。",
      };
    if (token !== state.token) return;
    $("sectionDialog").close();
    $("sectionName").value = "";
    state.sectionOperation = null;
    if (token === state.token) tell("已新增「" + r.section.name + "」欄位。");
  } catch (error) {
    if (token === state.token) {
      $("sectionError").textContent =
        error.message || "新增尚未確認，請重試；不會重複建立同一欄位。";
      if (error.code === "LOGIN_REQUIRED") handle(error);
    }
  } finally {
    state.addingSection = false;
    $("sectionForm")
      .querySelectorAll("input,button")
      .forEach((e) => (e.disabled = false));
    $("confirmSection").textContent = "新增";
  }
}
/**
 * openEditor：為新貼文或既有貼文建立編輯草稿，保留版本資訊。
 */
function openEditor(section, post, point) {
  // 已發布白板的便利貼由獨立請求維護。編輯貼文時不能以空草稿覆蓋同學剛加入的內容。
  if (state.busy) return;
  if (!state.board?.sections.some((s) => mayPostToSection(state.board, s.id))) {
    tell("目前沒有可投稿的欄位，請確認活動時間或聯絡老師分組。", true);
    return;
  }
  if (
    (section || post) &&
    !mayPostToSection(state.board, section || post.sectionId)
  ) {
    tell("此欄位僅限指定組別投稿。", true);
    return;
  }
  const target = state.identity.sub + ":" + (post?.id || "new"),
    already = state.editorIdentity === target;
  if (!already && !leaveGuard.confirmLeave('切換貼文', pendingPost())) return;
  postViewerUI.close();
  state.lastFocus = document.activeElement;
  if (!already) {
    saveDraft();
    state.editingPostId = post?.id || null;
    state.editBaseRevision = post?.revision;
    state.editorIdentity = target;
    disposeAttachments();
    $("postForm").reset();
    pinEditor.fill(post?.mapPin);
    postTime.fill(state.board.role === 'teacher', post?.displayWindow);
    state.whiteboardEnabled = !!post?.whiteboardEnabled;
    state.stickyDraft = post?.whiteboardEnabled ? undefined : [];
    state.stickyCollaboration = post?.stickyCollaboration !== false;
    state.stickyHasNotes = !!post?.stickyCount;
    state.photoLayout = post?.photoLayout || "list";
    state.pollDraft = post?.poll
      ? { options: post.poll.options.map(({ id, label }) => ({ id, label })) }
      : null;
    state.operationId = id();
    if (post) {
      $("postTitle").value = post.title;
      $("postBody").value = post.body;
      $("postColor").value = post.color;
      $("postSection").value = post.sectionId;
      state.attachments = [
        ...(post.attachments || []).map((a) => ({
          ...a,
          kind: "file",
          remote: a,
        })),
        ...(post.links || []).map((url) => ({
          id: id(),
          kind: "link",
          url,
          name: new URL(url).hostname,
        })),
      ];
    }
    // 先記錄已發布的內容或空白表單，再還原尚未送出的本機草稿。
    if (!post) {
      if (section) $('postSection').value = section;
      if (!mayPostToSection(state.board, $('postSection').value))
        $('postSection').value = state.board.sections.find(s => mayPostToSection(state.board, s.id))?.id || '';
    }
    initialPost = postSnapshot(postDraft());
    try {
      const d = JSON.parse(store.get(draftKey()) || "null");
      if (
        d &&
        Date.now() - d.at < 7 * 86400000 &&
        (d.editingPostId || null) === state.editingPostId
      ) {
        $("postTitle").value = d.title || "";
        $("postBody").value = d.body || "";
        $("postColor").value = d.color || "ink";
        if ('mapPin' in d) pinEditor.fill(d.mapPin);
        if (d.postTime) postTime.fill(state.board.role === 'teacher', post?.displayWindow, d.postTime);
        state.operationId = d.operationId || state.operationId;
        state.editBaseRevision = d.baseRevision || state.editBaseRevision;
        if ("poll" in d) state.pollDraft = d.poll;
        if ("whiteboardEnabled" in d)
          state.whiteboardEnabled =
            state.stickyHasNotes || !!d.whiteboardEnabled;
        if (!post?.whiteboardEnabled) state.stickyCollaboration = d.stickyCollaboration !== false;
        if (!post?.whiteboardEnabled && Array.isArray(d.whiteboardDraft))
          state.stickyDraft = d.whiteboardDraft;
        state.photoLayout = d.photoLayout === "album" ? "album" : "list";
        state.attachments = (d.attachments || []).filter(
          (a) => a.kind === "link" || a.kind === "drive" || a.remote,
        );
        $("postSection").value = d.sectionId;
      }
    } catch {}
  }
  if (point) pinEditor.startAt(point);
  if (section) $("postSection").value = section;
  else if (!mayPostToSection(state.board, $("postSection").value))
    $("postSection").value =
      state.board.sections.find((s) => mayPostToSection(state.board, s.id))?.id || "";
  $("editorHeading").textContent = post ? "編輯貼文" : "新增貼文";
  $("reloadEdit").hidden = !post;
  renderReviewMode();
  $("editorOverlay").hidden = false;
  hint(
    "每篇最多 20 項；MP4、MP3 單檔 1 GB，其他 100 MB，每篇合計 1 GB，看板 3 GB。尚未上傳的照片在重載頁面後須重新選取。",
  );
  panel(null);
  renderAttachments();
  renderPollEditor();
  renderStickyTool();
  publishState();
  $("postTitle").focus();
}
/**
 * closeEditor：離開貼文編輯器並釋放相機及附件預覽資源。
 */
function closeEditor() {
  if (state.busy) return;
  stopCamera();
  saveDraft();
  $("editorOverlay").hidden = true;
  state.lastFocus?.focus();
}
/**
 * renderAttachments：依附件種類建立預覽、移除與相片集控制。
 */
function renderAttachments() {
  const photos = state.attachments.filter(isPhoto);
  $("albumOptions").hidden = !photos.length && state.photoLayout !== "album";
  $("albumLayout").checked = state.photoLayout === "album";
  $("albumTool").setAttribute(
    "aria-pressed",
    String(state.photoLayout === "album"),
  );
  $("albumSummary").textContent = photos.length + " 張照片 · 第一張是封面";
  $("attachmentList").replaceChildren();
  state.attachments.forEach((a) => {
    const photo = isPhoto(a),
      position = photos.indexOf(a),
      item = el(
        "div",
        "attachment-item" +
          (photo && state.photoLayout === "album" ? " album-edit-item" : ""),
      );
    if (mediaType(a) && a.preview) item.append(player(a,null,true));
    else if(mediaType(a) && a.remote && state.editingPostId) item.append(playback(api,state,boardId,{id:state.editingPostId},a));
    else if (a.preview) {
      const img = el("img");
      img.src = a.preview;
      img.alt = a.name;
      item.append(img);
    } else if (photo && a.remote && state.editingPostId) {
      const img = el("img");
      img.alt = a.name;
      item.append(img);
      const token = state.token;
      fileURL({ id: state.editingPostId }, a)
        .then((url) => {
          if (item.isConnected && token === state.token) img.src = url;
        })
        .catch(() => {
          img.alt = "照片預覽暫時無法載入";
        });
    } else
      item.append(
        el(
          "span",
          "file-icon",
          a.kind === "link" ? "↗" : a.kind === "drive" ? "△" : "↑",
        ),
      );
    const info = el("div", "file-info");
    info.append(
      el("strong", "", a.name || a.url),
      el(
        "small",
        "",
        a.kind === "link"
          ? "連結"
          : (a.size ? Math.ceil(a.size / 1024) + " KB · " : "") +
              (a.remote
                ? "已存入本機資料庫"
                : a.kind === "drive"
                  ? "發布時匯入老師電腦"
                  : "發布時上傳"),
      ),
    );
    if (photo && state.photoLayout === "album") {
      info.prepend(
        el(
          "span",
          "album-position",
          position === 0 ? "封面 · 第 1 張" : "第 " + (position + 1) + " 張",
        ),
      );
      const actions = el("div", "album-edit-actions");
      for (const [direction, label, disabled] of [
        [-1, "往前", position === 0],
        [1, "往後", position === photos.length - 1],
        ["cover", "設為封面", position === 0],
      ]) {
        const button = el("button", "quiet small", label);
        button.type = "button";
        button.disabled = state.busy || disabled;
        button.setAttribute("aria-label", label + "：" + a.name);
        button.onclick = () => {
          if (state.busy) return;
          state.attachments = movePhoto(state.attachments, a.id, direction);
          changed();
          renderAttachments();
        };
        actions.append(button);
      }
      info.append(actions);
    }
    const remove = el("button", "", "×");
    remove.type = "button";
    remove.disabled = state.busy;
    remove.setAttribute("aria-label", "移除 " + (a.name || "連結"));
    remove.onclick = () => {
      if (state.busy) return;
      if (a.preview) URL.revokeObjectURL(a.preview);
      state.attachments = state.attachments.filter((x) => x !== a);
      if (!state.attachments.some(isPhoto)) state.photoLayout = "list";
      changed();
      renderAttachments();
    };
    item.append(info, remove);
    $("attachmentList").append(item);
  });
  publishState();
}
/**
 * canAdd：檢查草稿是否仍可加入附件，避免超出數量或容量限制。
 */
function canAdd(size = 0, mime, kind = "file") {
  if (state.attachments.length >= MAX_ALBUM_ITEMS)
    throw Error(
      state.photoLayout === "album"
        ? `相片集的照片、檔案與連結合計最多 ${MAX_ALBUM_ITEMS} 項。`
        : "每篇最多 20 個附件或連結。",
    );
  if(size > (mediaType({mime})?MEDIA_BYTES:MAX_FILE_BYTES)) throw Error('MP4、MP3 單檔上限 1 GB，其他檔案 100 MB。');
  const issue = attachmentProblem(
    [...state.attachments, { size, mime: mime ?? "image/jpeg", kind }],
    state.photoLayout,
  );
  if (issue) throw Error(issue);
}
/**
 * addAlbumFiles：把選取的多張照片加入相片集，套用張數與檔案限制。
 */
async function addAlbumFiles(files) {
  if (!files.length || state.busy) return;
  const token = state.token,
    editor = state.editorIdentity,
    current = () => token === state.token && editor === state.editorIdentity;
  setBusy(true);
  saveDraft();
  try {
    const issue = attachmentProblem(
      [...state.attachments, ...files.map((f) => ({ mime: f.type, size: 0 }))],
      "album",
    );
    if (issue) throw Error(issue);
    const additions = [];
    for (const [i, file] of files.entries()) {
      hint("正在準備照片 " + (i + 1) + " / " + files.length + "…");
      const prepared = await prepareAlbumPhoto(file);
      if (!current()) return;
      additions.push({
        kind: "file",
        id: id(),
        file: prepared,
        name: prepared.name,
        size: prepared.size,
        mime: prepared.type,
        source: "upload",
      });
    }
    const problem = attachmentProblem(
      [...state.attachments, ...additions],
      "album",
    );
    if (problem) throw Error(problem);
    for (const a of additions) a.preview = URL.createObjectURL(a.file);
    state.attachments.push(...additions);
    state.photoLayout = "album";
    state.operationId = id();
    saveDraft();
    hint(
      "已加入 " +
        additions.length +
        " 張照片。可調整順序或設定封面，發布後保存至老師電腦。",
    );
  } catch (e) {
    if (current()) hint(e.message || "照片準備失敗，請重新選取。");
  } finally {
    if (current()) {
      setBusy(false);
      renderAttachments();
    }
  }
}
/**
 * addFiles：處理一般檔案選取與上傳，完成後加入草稿引用。
 */
async function addFiles(files, source = "upload") {
  if (state.busy || !files.length) return;
  const convert = files.some(isApplePhoto);
  const token = state.token,
    editor = state.editorIdentity,
    current = () => token === state.token && editor === state.editorIdentity;
  if (convert) setBusy(true);
  try {
    for (const original of files) {
      let file = original;
      if (isApplePhoto(original)) {
        canAdd(0, "image/jpeg");
        hint("正在將 HEIC／HEIF 照片轉成 JPG…");
        file = await prepareAlbumPhoto(original);
        if (!current()) return;
      }
      if (!file.size) throw { message: "不能加入空白檔案。" };
      const mime=checkSelection(file,state);
      canAdd(file.size,mime);
      const a = {
        kind: "file",
        id: id(),
        file,
        name: file.name,
        size: file.size,
        mime: mime || "application/octet-stream",
        source,
      };
      if(mediaType(a)){ a.preview=URL.createObjectURL(file);createPoster(a); }
      else if (/^image\/(png|jpeg|webp|gif)$/.test(file.type))
        a.preview = URL.createObjectURL(file);
      state.attachments.push(a);
    }
    hint(
      "附件已加入；發布成功後才會保存至老師電腦。未上傳的檔案在重載頁面後須重新選取。",
    );
  } catch (e) {
    if (current()) hint(e.message);
  } finally {
    if (current()) {
      if (convert) setBusy(false);
      changed();
      renderAttachments();
    }
  }
}
/**
 * addLink：驗證網址後加入連結附件，YouTube 預覽沿用同一附件流程。
 */
function addLink() {
  try {
    const url = cleanLink($("linkInput").value.trim());
    canAdd(0, "", "link");
    state.attachments.push({
      kind: "link",
      id: id(),
      url,
      name: new URL(url).hostname,
    });
    $("linkInput").value = "";
    panel(null);
    changed();
    renderAttachments();
  } catch (e) {
    hint(e.message);
  }
}
/**
 * readFile：讀取本機檔案內容，供上傳與預覽處理。
 */
function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject({ message: "無法讀取檔案，請重新選取。" });
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.readAsDataURL(file);
  });
}
/**
 * submit：提交貼文草稿，等待伺服器確認保存後才更新成功畫面。
 */
async function submit(e) {
  // 先處理附件，再送出引用它們的貼文。失敗重試要區分原操作和使用者另一次投稿。
  e.preventDefault();
  if (state.busy || $("submitButton").disabled) return;
  if (!guide(state,$('postBody').value,!!state.editingPostId,$('postTitle').value.trim())) return;
  setBusy(true);
  stopCamera();
  saveDraft();
  try {
    const displayWindow = state.board.role === 'teacher' ? postTime.read() : undefined;
    let i = 0;
    for (const a of state.attachments) {
      if (a.kind === "link" || a.remote) continue;
      hint("正在保存附件 " + ++i + "：" + a.name);
      const token = state.token,
        check = () => {
          if (token !== state.token)
            throw Error("登入狀態已變更，請重新登入後重試。");
        },
        progress = (sent, total, label) =>
          hint(
            label +
              " " +
              Math.floor((sent / Math.max(1, total)) * 100) +
              "% · " +
              a.name +
              "（" +
              (sent / 1048576).toFixed(1) +
              " / " +
              (total / 1048576).toFixed(1) +
              " MB）",
          );
      if (a.kind === "drive")
        throw Error("這份舊草稿的 Drive 附件尚未匯入，請下載檔案後重新上傳。");
      a.remote = await uploadFile(api, token, a, { check, progress });
      a.size = a.remote.size;
      a.name = a.remote.name;
      a.mime = a.remote.mime;
      saveDraft();
    }
    hint("附件已保存，正在儲存貼文…");
    const input = {
      mapPin: pinEditor.read(),
      ...(displayWindow !== undefined ? { displayWindow } : {}),
      operationId: state.operationId,
      postId: state.editingPostId,
      baseRevision: state.editBaseRevision,
      title: $("postTitle").value,
      body: $("postBody").value,
      sectionId: $("postSection").value,
      color: $("postColor").value,
      whiteboardEnabled: !!state.whiteboardEnabled,
      whiteboardDraft: state.whiteboardEnabled ? state.stickyDraft : undefined,
      ...(state.board.role === 'teacher' && state.whiteboardEnabled && state.stickyDraft !== undefined
        ? { stickyCollaboration: state.stickyCollaboration !== false } : {}),
      poll: state.pollDraft || null,
      photoLayout: state.photoLayout,
      attachmentIds: state.attachments
        .filter((a) => a.kind !== "link")
        .map((a) => a.remote.id),
      links: state.attachments
        .filter((a) => a.kind === "link")
        .map((a) => a.url),
    };
    const editing = !!state.editingPostId,
      r = await api(editing ? "updatePost" : "submitPost", state.token, input);
    if (!r.saved) throw { message: "尚未確認保存，請保留草稿重試。" };
    store.remove(draftKey());
    disposeAttachments();
    initialPost = null;
    state.editorIdentity = null;
    state.editingPostId = null;
    $("editorOverlay").hidden = true;
    boardMap.revealAfterSave(r.id);
    await refresh();
    if (displayWindow && !postVisibleAt({ displayWindow }, activityNow()))
      tell('已保存，請在該欄的「排程與已到期」查看。');
    else tell(
      window.MYPAD_DEMO
        ? "預覽貼文已保存；未寫入本機資料庫。"
        : r.status === "pending"
          ? "貼文與附件已保存至老師電腦，等待老師審核。"
          : editing
            ? "貼文變更已保存。"
            : "貼文與附件已保存並發布。",
    );
    state.lastFocus?.focus();
  } catch (error) {
    hint(error.message || "保存未完成，草稿仍保留。");
    handle(error);
    renderAttachments();
  } finally {
    setBusy(false);
  }
}
/**
 * startCamera：要求瀏覽器相機串流，拒絕或裝置不可用時顯示提示。
 */
async function startCamera() {
  try {
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error();
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
    if ($("editorOverlay").hidden || $("cameraPanel").hidden) {
      stopCamera();
      return;
    }
    $("cameraVideo").srcObject = state.stream;
    $("cameraVideo").hidden = false;
    await $("cameraVideo").play();
    $("capturePhoto").hidden = false;
    $("startCamera").hidden = true;
    $("cameraHint").textContent = "預覽中。按「拍照」才會加入附件。";
  } catch {
    $("cameraHint").textContent =
      "目前瀏覽器無法直接使用相機。請按「裝置相機／選取照片」，或允許相機權限後重試。";
    stopCamera();
  }
}
/**
 * capturePhoto：擷取目前鏡頭影像並轉為可上傳的照片附件。
 */
async function capturePhoto() {
  try {
    const video = $("cameraVideo");
    if (!video.videoWidth) throw { message: "相機還沒準備好，請稍候。" };
    const scale = Math.min(1, 1920 / Math.max(video.videoWidth, video.videoHeight)),
      canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    canvas.width = canvas.height = 0;
    if (!blob) throw { message: "拍照未完成，請重試。" };
    addFiles(
      [new File([blob], "拍照-" + Date.now() + ".jpg", { type: "image/jpeg" })],
      "camera",
    );
    stopCamera();
    panel(null);
  } catch (e) {
    hint(e.message);
  }
}
const icons = {
  media: '<path d="M5 3v18l16-9z"/>',
  sticky: '<path d="M3 3h18v12l-6 6H3zM15 21v-6h6M7 8h10M7 12h6"/>',
  album:
    '<rect x="3" y="3" width="15" height="15" rx="2"/><path d="m3 14 4-4 4 4 3-3 4 4M7 21h14V7"/><circle cx="13" cy="7" r="1"/>',
  poll: '<path d="M4 21V11h4v10m2 0V3h4v18m2 0v-7h4v7M2 21h20"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',
  camera: '<path d="M3 7h5l2-3h4l2 3h5v14H3z"/><circle cx="12" cy="13" r="4"/>',
  link: '<path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 12a4 4 0 0 0 6 0l5-5a4 4 0 0 0-6-6l-1 1"/>',
  drive: '<path d="m8 3 8 0 7 13-4 6H5l-4-6zm0 0 11 19M1 16h22M16 3 5 22"/>',
};
// 貼文移到原作者的回收區。保留附件、討論與原有還原權限。
async function removePost(input) {
  const token = state.token;
  const result = await api("deletePost", token, input);
  if (token !== state.token) return;
  if (!result.saved) throw { message: "尚未確認刪除，請重試。" };
  $("deleteDialog").close();
  store.remove("mypad:draft:" + state.identity.sub + ":post:" + input.postId);
  if (state.editingPostId === input.postId) {
    initialPost = null;
    state.editorIdentity = null;
    state.editingPostId = null;
    disposeAttachments();
  }
  await refresh();
  tell("貼文已移到原作者的回收區。");
}
/**
 * reloadEditContent：遇到編輯衝突時重讀目前版本，避免舊草稿直接覆寫新內容。
 */
async function reloadEditContent() {
  // 先確認最新貼文仍可讀，再清除原草稿。連線失敗或他人已刪文時，使用者仍可能需要取回正在編輯的文字。
  $("confirmReload").disabled = true;
  $("cancelReload").disabled = true;
  try {
    if (!(await refresh()))
      throw { message: "尚未取得最新貼文，請重試；原草稿仍保留。" };
    const post = editingPost();
    if (!post)
      throw { message: "貼文已刪除或無法讀取，請關閉後查看我的回收區。" };
    store.remove(draftKey());
    initialPost = null;
    state.editorIdentity = null;
    $("reloadDialog").close();
    openEditor(null, post);
    tell("已載入最新內容，請重新修改後儲存。");
  } catch (e) {
    $("reloadError").textContent = e.message || "載入未完成，請重試。";
  } finally {
    $("confirmReload").disabled = false;
    $("cancelReload").disabled = false;
  }
}
/**
 * renderTrash：呈現目前身分有權處理的已刪除貼文。
 */
function renderTrash() {
  $("trashList").replaceChildren();
  const posts = state.board?.trash || [];
  const empty = $("emptyPostTrash");
  if (empty) {
    empty.hidden = !!state.board?.studentView;
    empty.disabled = !posts.length || !!state.restoring || (state.board?.locked && state.board.role !== "teacher");
    empty.textContent = "清空回收桶（" + posts.length + "）";
    empty.onclick = async () => {
      if (state.restoring || empty.disabled || empty.hidden) return;
      const token = state.token;
      const items = posts.map(p => [p.id, p.revision, p.deletedAt]);
      state.restoring = true;
      empty.disabled = true;
      try {
        if (!await confirmPurge("將永久刪除此看板中您已刪除的 " + items.length +
          " 篇貼文，以及其中的留言、白板和專用附件。其他作者的貼文會保留。")) return;
        if (token !== state.token || state.board?.studentView || !$("trashDialog").open) return;
        const result = await api("emptyPostTrash", token, { operationId: id(), items });
        if (token !== state.token) return;
        if (!result.saved) throw Error("尚未確認清空結果，請重新整理。");
        await refresh();
        $("trashError").textContent = "";
        $("trashResult").textContent = trashResult(result, "篇貼文");
      } catch (e) {
        if (token === state.token) $("trashError").textContent = e.message || "請重新整理後確認回收桶。";
      } finally {
        state.restoring = false;
        if (token === state.token) renderTrash();
      }
    };
  }

  if (!posts.length)
    $("trashList").append(el("p", "hint", "目前沒有已刪除的貼文。"));
  posts.forEach((p) => {
    const row = el("div", "trash-row"),
      text = el("div");
    text.append(
      el("strong", "", p.title),
      el("small", "hint", "刪除於 " + formatContentTime(p.deletedAt)),
    );
    const btn = el("button", "secondary small", "還原貼文"),
      input = { postId: p.id, baseRevision: p.revision, operationId: id() };
    btn.disabled =
      (state.board.locked && state.board.role !== "teacher") ||
      !mayPostToSection(state.board, p.sectionId);
    btn.onclick = async () => {
      if (state.restoring) return;
      state.restoring = true;
      btn.disabled = true;
      try {
        const r = await api("restorePost", state.token, input);
        if (!r.saved) throw { message: "尚未確認還原，請重試。" };
        await refresh();
        tell(
          r.status === "pending"
            ? "貼文已還原，等待老師審核。"
            : "貼文已還原。",
        );
        $("trashError").textContent = "";
        state.restoring = false;
        renderTrash();
      } catch (e) {
        $("trashError").textContent = e.message || "還原未完成，請重試。";
        btn.disabled = false;
      } finally {
        state.restoring = false;
      }
    };
    row.append(text, btn);
    $("trashList").append(row);
  });
}
document.querySelectorAll("[data-icon]").forEach((b) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = icons[b.dataset.icon];
  b.prepend(svg);
});
$("deletedLogout").onclick = () => $("logoutButton").click();
$("logoutButton").onclick = async () => {
  if (studentLab.active) return toggleStudentView();
  if (state.busy || !leaveGuard.confirmLeave('登出')) return;
  try {
    await api("logout", state.token);
  } catch {}
  resetLogin();
  tell("已登出。");
};
$("joinCode").addEventListener("input", () => {
  $("joinCode").value = classCodeText($("joinCode").value);
});
$("joinForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector("button");
  btn.disabled = true;
  try {
    const result = await api(
      joinFromHome ? "joinByCode" : "joinClass",
      state.token,
      $("joinCode").value,
    );
    if (joinFromHome) {
      // 同源切換保留此分頁的登入；只接受本站根路徑，不能成為任意網址跳轉入口。
      enterCourse(result.url);
      return;
    }
    await refresh();
    tell("");
  } catch (error) {
    handle(error);
  } finally {
    btn.disabled = false;
  }
};
$("newPostButton").onclick = () => { if (!boardMap.newPost()) openEditor(); };
$("closeEditor").onclick = requestCloseEditor;
$("minimizeEditor").onclick = closeEditor;
$("expandEditor").onclick = () => {
  $("composer").classList.toggle("expanded");
  $("expandEditor").setAttribute(
    "aria-label",
    $("composer").classList.contains("expanded") ? "還原貼文框" : "放大貼文框",
  );
};
$("refreshButton").onclick = refresh;
$("reloadEdit").onclick = () => {
  $("reloadError").textContent = "";
  $("reloadDialog").showModal();
  $("cancelReload").focus();
};
$("confirmReload").onclick = reloadEditContent;
$("cancelReload").onclick = () => $("reloadDialog").close();
$("reloadDialog").addEventListener("cancel", (e) => {
  if ($("confirmReload").disabled) e.preventDefault();
});
const deletion = setupDeletion({ $, context: () => state, id, removePost });
const { askDelete } = deletion;
$("trashButton").onclick = () => {
  if ($("trashResult")) $("trashResult").textContent = "";
  renderTrash();
  $("trashError").textContent =
    state.board.locked && state.board.role !== "teacher"
      ? "老師已暫停投稿，目前可刪除自己的貼文，暫時不能修改或還原。"
      : "";
  $("trashDialog").showModal();
};
$("closeTrash").onclick = () => $("trashDialog").close();
$("postForm").oninput = changed;
$("postForm").onchange = changed;
$("postForm").onsubmit = submit;
$("sectionForm").onsubmit = createSection;
$("sectionName").oninput = () => {
  state.sectionOperation = id();
  $("sectionError").textContent = "";
};
$("cancelSection").onclick = () => {
  if (!state.addingSection) $("sectionDialog").close();
};
$("sectionDialog").addEventListener("cancel", (e) => {
  if (state.addingSection) e.preventDefault();
});
$("pollTool").onclick = () => {
  panel(null);
  if (!state.pollDraft) {
    state.pollDraft = {
      options: [
        { id: id(), label: "" },
        { id: id(), label: "" },
      ],
    };
    changed();
  }
  renderPollEditor();
  $("pollEditor").scrollIntoView({ behavior: "smooth", block: "nearest" });
  $("pollOptions").querySelector("input:not(:disabled)")?.focus();
};
$("addPollOption").onclick = () => {
  if (!state.pollDraft || pollLocked() || state.pollDraft.options.length >= 6)
    return;
  state.pollDraft.options.push({ id: id(), label: "" });
  renderPollEditor();
  changed();
  $("pollOptions").lastElementChild?.querySelector("input")?.focus();
};
$("removePoll").onclick = () => {
  if (pollLocked()) return;
  state.pollDraft = null;
  renderPollEditor();
  changed();
};
$("albumTool").onclick = () => {
  panel(null);
  $("albumInput").click();
};
$("albumInput").onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  await addAlbumFiles(files);
};
$("albumLayout").onchange = () => {
  if (state.busy) return;
  const layout = $("albumLayout").checked ? "album" : "list",
    issue = attachmentProblem(state.attachments, layout);
  if (issue) {
    hint(issue);
    renderAttachments();
    return;
  }
  state.photoLayout = layout;
  changed();
  renderAttachments();
};
$('mediaTool').onclick=()=>{panel(null);$('mediaInput').click()};
$('mediaInput').onchange=e=>{
  const files=[...e.target.files];e.target.value='';
  if(files.some(f=>!mediaType(f)))return hint('請選擇 MP4 影片或 MP3 音訊。');
  addFiles(files);
};
$("uploadTool").onclick = () => {
  panel(null);
  $("fileInput").click();
};
$("fileInput").onchange = (e) => {
  addFiles([...e.target.files]);
  e.target.value = "";
};
$("cameraInput").onchange = (e) => {
  addFiles([...e.target.files], "camera");
  e.target.value = "";
  panel(null);
};
$("cameraTool").onclick = () => {
  // 瀏覽器未提供預覽時，在學生輕觸的當下開啟系統選擇器，保留操作授權。
  if (!navigator.mediaDevices?.getUserMedia) {
    panel(null);
    $("cameraInput").click();
    return;
  }
  panel("camera");
};
$("linkTool").onclick = () => {
  panel("link");
  $("linkInput").focus();
};
$("addLink").onclick = addLink;
$("linkInput").onkeydown = (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addLink();
  }
};
$("startCamera").onclick = startCamera;
$("capturePhoto").onclick = capturePhoto;
$("cameraFallback").onclick = () => $("cameraInput").click();
$("sectionJump").onchange = () => {
  boardMap.openSections();
  document
    .getElementById("section-" + $("sectionJump").value)
    ?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
};
$("exportButton").onclick = async () => {
  try {
    const text = await api("exportBoard", state.token),
      url = URL.createObjectURL(new Blob([text], { type: "application/json" })),
      a = el("a");
    a.href = url;
    a.download =
      "MyPad-index-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    tell("已匯出文字與附件索引；附件實體保留在老師電腦。");
  } catch (e) {
    handle(e);
  }
};
$("copyCodeButton").onclick = async () => {
  try {
    await navigator.clipboard.writeText(state.board.joinCode);
    tell("已複製班級代碼。");
  } catch {
    tell("班級代碼：" + state.board.joinCode, false, { needsAction: true });
  }
};
document.addEventListener("keydown", (e) => {
  if (
    $("editorOverlay").hidden ||
    state.pickerActive ||
    document.querySelector("dialog[open]")
  )
    return;
  if (e.key === "Escape") {
    e.preventDefault();
    requestCloseEditor();
  }
  if (e.key === "Tab") {
    const items = [
      ...$("composer").querySelectorAll("button,input,select,textarea,a[href]"),
    ].filter((x) => !x.disabled && x.getClientRects().length);
    if (!items.length) return;
    const first = items[0],
      last = items.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopCamera();
    schedule();
  } else if (state.token) refresh();
});
window.addEventListener("pagehide", stopCamera);
window.addEventListener("online", () => {
  if (state.token) refresh();
});
/**
 * init：啟動看板，接回登入、載入公開設定並恢復可用的 session。
 */
async function init() {
  if (homeIntent) {
    $("boardTitle").textContent = "我的看板";
    $("description").textContent = "選擇您的課程，開始今天的教學與學習。";
    $("loginPanel").querySelector("h2").textContent = "歡迎使用 MyPad";
    $("loginPanel").querySelector("p").textContent =
      "選擇自己的登入方式，即可查看您管理或已加入的所有看板。";
  }
  if (window.MYPAD_DEMO) {
    loginUI.signedIn();
    document.body.classList.add("demo-mode");
    $("demoSwitch").hidden = false;
    state.token = "demo";
    state.identity = window.MYPAD_DEMO.identity;
    $("demoSwitch").onclick = () => {
      if (!leaveGuard.confirmLeave('切換身分')) return;
      saveDraft();
      homeUI.reset();
      if (voting.size || viewAccess.busy || viewAccess.active || studentLab.active) return;
      labUI.reset();
      viewAccess.reset();
      state.previewTeacher = false;
      state.refreshId++;
      state.boardIdentity = null;
      voteMessages.clear();
      postViewerUI.reset();
      stickyUI.reset();
      wordCloudUI.reset();
      albumUI.reset();
      appearanceUI.reset();
      joinCodeUI.reset();
      menuUI.reset();
      copyUI.reset();
      boardCopyUI.reset();
      blankBoardUI.reset();
      courseUI.reset();
      teacherCourseUI.reset();
      coTeacherUI.reset();
      groupsUI.reset();
      peerReviewUI.reset();
      activityScheduleUI.reset();
      shareUI.reset();
      presentationUI.reset();
      responseUI.reset();
      participationUI.reset(); lessonUI.reset();
      lotteryUI.reset();
      sectionUI.reset();
      postUI.reset();
      highlightUI.reset();
      state.identity = window.MYPAD_DEMO.toggle();
      initialPost = null;
      state.editorIdentity = null;
      mediaCache.forEach((url) => URL.revokeObjectURL(url));
      mediaCache.clear();
      mediaSizes.clear();
      $("demoSwitch").textContent =
        state.identity.sub === "teacher" ? "切換為學生" : "切換為老師";
      openLanding();
    };
    await openLanding();
    return;
  }
  try {
    const info = await api("getPublicInfo");
    loginUI.configure(info.loginProviders, info.ntpcBrowserLogin === true);
    const hasLoginReturn = !!new URLSearchParams(location.hash.slice(1)).get("login");
    // 新北回跳須先兌換當次登入，不能先用上一個分頁或 Cookie 的帳號取得看板。
    if (info.ntpcBrowserLogin && hasLoginReturn) {
      finishLoginRedirect(null, loginUI.finish);
      return;
    }
    // 尚未建立空間也須處理回跳，才能在分頁資料遺失時顯示正確的重試指引。
    if (!info.ready && !loginUI.hasOwnerSetup() && !hasLoginReturn) {
      loginUI.unavailable();
      syncAccount(null);
      tell(
        "請老師回到桌面 MyPad，按「使用新北帳號建立教學空間」完成首次登入。",
        true,
      );
      return;
    }
    if (loginUI.hasOwnerSetup() && !hasLoginReturn) {
      loginUI.showLogin();
      syncAccount(null);
      await loginUI.begin("ntpc");
      return;
    }
    let saved = JSON.parse(store.get("mypad:session") || "null");
    // 桌面捷徑每次可能開新分頁，由服務端檢查 Cookie／原分頁 token 後恢復登入。
    // 不把 Google 憑證寫進網頁儲存區，也不延長原登入期限。
    if (info.standalone) saved = await api("resumeLogin", saved?.token || null);
    if (saved?.token && saved?.identity) {
      state.token = saved.token;
      state.identity = saved.identity;
      remember();
      loginUI.signedIn();
      syncAccount();
      $("logoutButton").hidden = false;
      await openLanding();
    } else {
      store.remove("mypad:session");
      loginUI.showLogin();
      syncAccount(null);
    }
    finishLoginRedirect(null, loginUI.finish);
  } catch (e) {
    if (!state.token) {
      loginUI.showLogin();
      syncAccount(null);
    }
    handle(e);
  }
}
/**
 * renderStickyTool：同步貼文草稿中的便利貼白板工具與縮圖。
 */
function renderStickyTool() {
  $("stickyTool").setAttribute(
    "aria-pressed",
    String(!!state.whiteboardEnabled),
  );
  $("stickyTool").disabled =
    state.busy || !enabledFeature(state.board, "whiteboard");
  $("stickyComposerHint").hidden = !state.whiteboardEnabled;
  if (state.whiteboardEnabled) {
    const p = editingPost(),
      notes = state.stickyDraft ?? p?.stickyPreview ?? [];
    removeStickyBoard.hidden = !canRemoveStickyBoard(state.stickyDraft === undefined ? p : null);
    removeStickyBoard.disabled = state.busy;
    removeEmptySticky.hidden = state.board.role === 'teacher' || state.board.studentView || !!notes.length || !enabledFeature(state.board, 'whiteboard');
    removeEmptySticky.disabled = state.busy;
    const preview = $("stickyDraftPreview");
    preview.replaceChildren(
      stickyUI.thumbnail(notes),
      el("strong", "", "便利貼白板"),
      el("small", "", notes.length + " 張便利貼 · 點擊滿版開啟"),
    );
  }
}
/**
 * openComposerWhiteboard：從貼文編輯器直接滿版開啟便利貼白板。
 */
function openComposerWhiteboard() {
  if (
    state.busy ||
    (!enabledFeature(state.board, "whiteboard") && !state.whiteboardEnabled)
  )
    return;
  stopCamera();
  state.whiteboardEnabled = true;
  changed();
  renderStickyTool();
  const post = editingPost();
  if (post?.whiteboardEnabled) {
    void stickyUI.open(post, renderStickyTool);
    return;
  }
  stickyUI.openDraft({
    title: $("postTitle").value || "便利貼白板",
    notes: state.stickyDraft || [],
    collaboration: state.stickyCollaboration !== false,
    onSharing(enabled) {
      state.stickyCollaboration = enabled;
      changed();
    },
    onChange(notes) {
      state.stickyDraft = notes;
      changed();
      renderStickyTool();
    },
    onClose: renderStickyTool,
  });
}
// 整區移除與單張刪除分開。尚未發布的白板只清除本地草稿，已發布的由伺服器
// 核對兩個版號後一次寫入，不逐張刪除，也不代替老師儲存尚在編輯的貼文。
function canRemoveStickyBoard(post) {
  return state.board?.role === 'teacher' && !state.board.studentView &&
    enabledFeature(state.board, 'whiteboard') &&
    (!post || clientWindow(state.board, 'whiteboard', post.id).open);
}
function makeRemoveStickyButton(post) {
  const button = el('button', 'sticky-remove-board', '刪除整個便利貼白板');
  button.type = 'button';
  button.onclick = (event) => {
    event.stopPropagation();
    if (state.busy) return;
    const inEditor = !post, draft = inEditor && state.stickyDraft !== undefined;
    const current = draft ? null : post || editingPost();
    if ((!draft && !current?.whiteboardEnabled) || !canRemoveStickyBoard(current)) return;
    const count = draft ? state.stickyDraft.length : current.stickyCount;
    const editor = state.editorIdentity, token = state.token;
    const dialog = el('dialog', 'sticky-remove-confirm');
    dialog.setAttribute('aria-label', '刪除整個便利貼白板');
    const cancel = el('button', 'quiet', '取消'), confirm = el('button', 'danger', '確認刪除');
    cancel.type = confirm.type = 'button';
    cancel.autofocus = true;
    dialog.append(el('strong', '', '刪除整個便利貼白板？'),
      el('p', '', '將移除這篇的便利貼白板和全部 ' + count + ' 張便利貼。' +
        (draft ? '其他草稿內容會保留。' : '確認後立即生效，原貼文、附件及留言會保留。')),
      cancel, confirm);
    dialog.onclose = () => dialog.remove();
    cancel.onclick = () => dialog.close();
    confirm.onclick = async () => {
      dialog.close();
      if (state.busy || state.token !== token || !canRemoveStickyBoard(current) ||
          (inEditor && state.editorIdentity !== editor)) return;
      let saved;
      if (!draft) {
        setBusy(true);
        try {
          saved = await api('saveStickyNote', token, {
            kind: 'removeBoard', postId: current.id, operationId: id(),
            baseRevision: current.revision, boardRevision: current.whiteboardRevision || 0,
          });
          if (!saved?.removed) throw Error('尚未確認刪除，請重新整理看板。');
        } catch (error) {
          handle(error);
          if (inEditor) hint(error.message || '請重新整理看板再試。');
          await refresh();
          return;
        } finally {
          setBusy(false);
        }
      }
      if (token !== state.token) return;
      if (inEditor && state.editorIdentity === editor) {
        if (saved && state.editBaseRevision === current.revision) state.editBaseRevision = saved.postRevision;
        state.whiteboardEnabled = state.stickyHasNotes = false;
        state.stickyDraft = [];
        state.stickyCollaboration = true;
        changed();
        renderStickyTool();
        hint('已刪除便利貼白板，其他內容已保留。');
      } else tell('已刪除便利貼白板，原貼文已保留。');
      if (saved) await refresh();
    };
    document.body.append(dialog);
    dialog.showModal();
  };
  return button;
}
const removeStickyBoard = makeRemoveStickyButton();
const removeEmptySticky = el('button', 'quiet sticky-choose-delete', '移除空白便利貼區');
removeEmptySticky.type = 'button';
removeEmptySticky.onclick = () => {
  if (state.busy || (state.stickyDraft ?? editingPost()?.stickyPreview ?? []).length ||
      !enabledFeature(state.board, 'whiteboard')) return;
  state.whiteboardEnabled = false;
  changed();
  renderStickyTool();
};
$("stickyComposerHint").append(removeStickyBoard, removeEmptySticky);
$("stickyTool").onclick = openComposerWhiteboard;
$("stickyDraftPreview").onclick = openComposerWhiteboard;
const stickyUI = setupStickyBoard({
  onSaved(postId, revision) {
    // 只接受由這個編輯器連續寫出的版本，別人的異動仍交給版本衝突檢查。
    if (editingPost()?.id === postId && revision === state.editBaseRevision + 1) {
      state.editBaseRevision = revision;
      changed();
    }
  },
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  api,
  id,
  refresh,
  handle,
  beforeOpen: () => postViewerUI.close(),
});
const wordCloudUI = setupWordCloud({
  api,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  id,
  store,
  refresh,
  handle,
});
const participationUI = setupParticipation({
  api, handle, tell,
  context: () => ({
    token: state.token, subject: state.identity?.sub, boardId, board: state.board,
    inactive: !!embedMode || homeUI.active || viewAccess.active || studentLab.active || state.switchingView,
  }),
  showPost: (post) => postViewerUI.open(post),
  showNote: (post) => stickyUI.open(post, renderStickyTool),
});
const lessonUI = setupLesson({
  api,refresh,showPost:post=>postViewerUI.open(post),edit:post=>openEditor(null,post),
  assess:id=>participationUI.assess(id),
  context:()=>({token:state.token,subject:state.identity?.sub,boardId,board:state.board,
    inactive:!!embedMode||homeUI.active||viewAccess.active||studentLab.active||state.switchingView}),
});
const lotteryUI = setupLottery({
  api,
  context: () => ({
    token: state.token,
    identity: state.identity,
    role: state.board?.role,
    board: state.board,
  }),
  id,
  store,
  handle,
});
const boardScroll = setupBoardScroll({
  board: $("board"),
  dock: $("boardScrollDock"),
  track: $("boardScrollTrack"),
  spacer: $("boardScrollSpacer"),
  previous: $("boardScrollLeft"),
  next: $("boardScrollRight"),
});
const boardZoom = setupBoardZoom({
  board: $("board"),
  slider: $("boardZoomSlider"),
  output: $("boardZoomValue"),
  minus: $("boardZoomOut"),
  plus: $("boardZoomIn"),
  reset: $("boardZoomReset"),
  store,
  refresh: () => boardScroll.refresh(),
});
const previewUI = setupPreviews({
  context: () => state,
  api,
  fileURL,
  loadPdf: loadPrivatePdf,
  openAttachment: (post, asset) => postViewerUI.open(post, asset),
});
/**
 * applyBoardChange：接收已保存的看板資料並同步相關功能畫面。
 */
function applyBoardChange(board) {
  // 寫入回覆和輪詢的抵達順序未必相同。若回覆已落後就重新查詢，接受新內容時則更新 refreshId，讓先前發出的讀取失效。
  syncActivityClock(board.serverNow);
  if (viewAccess.active || !state.board) return;
  if (board.version < state.board.version) {
    refresh();
    return;
  }
  state.refreshId++;
  state.board = { ...state.board, ...board };
  postClock.receive(state.board);
  state.boardIdentity = state.identity.sub;
  state.failures = 0;
  state.renderedVersion = null;
  render();
  schedule();
}
const sectionUI = setupSections({
  api,
  id,
  context: () => ({ token: state.token, board: state.board }),
  apply: applyBoardChange,
  refresh,
  render,
  tell,
  handle,
});
const postUI = setupPostMovement({
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  render,
  tell,
  handle,
});
const highlightUI = setupPostHighlights({
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  render,
  tell,
  handle,
});
const responseUI = setupResponses({
  askDelete,
  commentPreview: previewUI.comment,
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  render,
  tell,
  handle,
  store,
});
const homeContext = () => ({
  token: state.token,
  identity: state.identity,
  board: state.board,
  home: homeUI,
});
const blankBoardUI = setupBlankBoards({
  api,
  id,
  context: homeContext,
  store,
  handle,
  onCreated: () => {
    if (homeUI.active) homeUI.open();
  },
});
const courseUI = setupCourseSharing({
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  store,
  handle,
});
const teacherCourseUI = setupTeacherCourse({
  api,
  id,
  context: homeContext,
  store,
  handle,
  onImported: () => {
    if (homeUI.active) void homeUI.open();
  },
});

const activityScheduleUI = setupActivitySchedules({
  api,
  id,
  store,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  render,
  handle,
});
const peerReviewUI = setupPeerReview({
  api,
  id,
  store,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  handle,
  apply: applyBoardChange,
  openPost: (post) => postViewerUI.open(post),
});
const groupsUI = setupGroups({
  lab: studentLab, showStudents: () => labUI.open(),
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  handle,
  apply: applyBoardChange,
});
const coTeacherUI = setupCoTeachers({
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  store,
  handle,
  apply: applyBoardChange,
});
const boardCopyUI = setupBoardCopies({
  api,
  id,
  context: homeContext,
  store,
  handle,
  refresh,
  onList: () => (homeUI.active ? homeUI.open() : goTeacherHome()),
});
const homeUI = setupTeacherHome({
  api,
  context: () => state,
  id,
  photos: backgroundPhotos,
  deletion: boardCopyUI.deletion,
  onCreate: () => blankBoardUI.open(),
  onJoined: (url) => enterCourse(url),
  onLogout: () => $("logoutButton").click(),
  onReady: (teacher) => {
    teacherCourseUI.sync();
    presentationUI.sync();
    return teacherDriveUI.syncHome(teacher);
  },
  handle,
  onIdentity(identity) {
    state.identity = identity;
    remember();
    syncAccount();
  },
  onVisibility(active) {
    state.refreshId++;
    if (active) {
      boardPolling.stop();
      $("functionDrawer").close();
      $("boardsDialog").close();
      $("loginPanel").hidden = true;
      $("loginLoading").hidden = true;
      $("joinPanel").hidden = true;
      tell("");
    }
    syncAccount();
  },
});
/**
 * goTeacherHome：切換至師生共用首頁並保留正確的入口路由。
 */
function goTeacherHome() {
  return leaveGuard.navigate('返回我的看板', showTeacherHome);
}
function showTeacherHome() {
  const url = document.body.dataset.homeUrl || new URL("/?view=home", location.href).href;
  const link = document.createElement("a");
  link.href = url;
  link.target = "_top";
  link.click();
}
$("teacherHomeButton").onclick = goTeacherHome;
/**
 * openLanding：依登入角色與明確指定的目的地決定首頁或課程畫面。
 */
async function openLanding() {
  const token = state.token;
  if (homeIntent && !wordCloudUI.pendingTarget()) {
    const shown = await homeUI.open();
    if (shown || !state.token || token !== state.token) return;
  }
  return refresh();
}
const copyUI = setupCopying({
  api,
  id,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  tell,
  handle,
  store,
});
const albumUI = setupAlbums({
  onOpen: (p, a) => postViewerUI.open(p, a),
  context: () => ({ token: state.token, board: state.board }),
  fileURL,
  download,
  handle,
});
const presentationUI = setupPresentations({
  api,
  context: homeContext,
  handle,
});
const shareUI = setupSharing({
  api,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  handle,
});
const appearanceUI = setupAppearance({
  tell,
  refreshScroll: boardScroll.refresh,
  // 外觀草稿立即預覽。同步資料時若已畫好同一版面，不需重建卡片。
  refreshLayout: () => queueMicrotask(() => {
    const board = $("board");
    if (!board.hidden && state.board && document.body.dataset.boardLayout &&
        board.dataset.layout !== document.body.dataset.boardLayout) render(true);
  }),
  api,
  id,
  store,
  photos: backgroundPhotos,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  handle,
});
/**
 * applyJoinCode：同步最新班級碼至分享、QR 及相關提示。
 */
function applyJoinCode(result) {
  if (
    !state.board ||
    result.joinCodeRevision < (state.board.joinCodeRevision || 1)
  )
    return;
  state.refreshId++;
  state.board.joinCode = result.joinCode;
  state.board.joinCodeRevision = result.joinCodeRevision;
  state.renderedVersion = null;
  render();
  schedule();
}
const joinCodeUI = setupJoinCode({
  api,
  id,
  store,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyJoinCode,
  refresh,
  handle,
});
const menuUI = setupMenu({
  flushAppearance: appearanceUI.flush,
  api,
  id,
  store,
  context: () => ({
    token: state.token,
    identity: state.identity,
    board: state.board,
  }),
  apply: applyBoardChange,
  refresh,
  tell,
  handle,
  addSection: openSectionDialog,
  newPost: () => openEditor(),
});
const teacherDriveUI = setupTeacherDrive({
  api,
  id,
  context: () => state,
  onIdentity(identity) {
    state.identity = identity;
    remember();
    syncAccount();
    menuUI.sync();
    if (homeUI.active) {
      const profile = identity.loginProfile || identity;
      $("homeGreeting").textContent = "您好，" + (identity.displayName || profile.name || "歡迎回來");
      showAccountEmails($("homeEmail"), identity);
    }
  },
  addAttachment(asset) {
    if (state.attachments.some((a) => a.id === asset.id)) return;
    const issue = attachmentProblem(
      [...state.attachments, { ...asset, kind: "upload" }],
      state.photoLayout,
    );
    if (issue) throw Error(issue);
    state.attachments.push({ ...asset, kind: "upload", remote: asset });
    renderAttachments();
    saveDraft();
  },
});
const postViewerUI = setupPostViewer({
  mediaPlayer:(p,a)=>playback(api,state,boardId,p,a),
  context: () => ({ token: state.token, board: state.board }),
  fileURL,
  download,
  handle,
  createPdf: (options) => createPdfReader({ ...options, load: loadPrivatePdf }),
});
const inkUI = setupWallInk(api, () => ({
  key: JSON.stringify([boardId, state.identity?.sub, state.board?.role, !!state.board?.studentView, !!studentLab.active]),
  valid: !!state.token && !homeUI.active && !embedMode,
  board: state.board, token: state.token,
  loadPdf: loadPrivatePdf,
  uploadImage: (asset, check) => uploadFile(api, state.token, asset, { check }),
  readImage: (postId, assetId) => attachmentBlob(api, state.token, postId, assetId)
}),refresh);
const boardPolling = createBoardPolling({
  run: readLatestBoard,
  enabled: () => !!state.token && !homeUI.active && !$("wordCloudDialog").open,
  hidden: () => document.hidden,
  failures: () => state.failures,
});
const accountLinksUI = setupAccountLinks({
  document,
  api,
  context: () => ({ token: state.token }),
  begin: (provider) => loginUI.begin(provider, true),
  tell,
  handle,
});
const loginUI = setupLogin({
  document,
  api,
  launch: () => createLoginDestination(window, hostedStorage),
  pending: loginStore,
  id,
  digest,
  flush: () => hostedStorage?.flush(),
  target: () => wordCloudUI.pendingTarget(),
  home: () => homeIntent && !wordCloudUI.pendingTarget(),
  hasSession: () => !!state.token,
  sessionToken: () => state.token,
  accept(r, p) {
    wordCloudUI.setTarget(p.wordcloud);
    state.token = r.token;
    state.identity = r.identity;
    remember();
    syncAccount();
    $("logoutButton").hidden = false;
  },
  async afterLogin(result) {
    // 登入交接完成後只讓一般入口回首頁。掃碼指定的課程由 refresh 檢查資格，未加入者仍需班級代碼。
    if (result?.landingView === "home" && homeIntent && !wordCloudUI.pendingTarget()) {
      location.replace(new URL("/?view=home", location.href).href);
      return;
    }
    await openLanding();
  },
  tell,
  handle,
});
const displayNameUI = setupDisplayName({
  document, context: () => state, api, handle,
  apply(displayName) {
    state.identity.displayName = displayName;
    remember();
    syncAccount();
    if (!studentLab.active) $('homeGreeting').textContent = '您好，' + (displayName || state.identity.loginProfile?.name || state.identity.name);
    if (!homeUI.active) {
      // 讓較早發出的輪詢失效；下一次讀取直接取得新的作者投影。
      state.refreshId++;
      state.boardIdentity = null;
      menuUI.sync();
      refresh();
    }
  },
});
setupFullscreen({ tell });
if (hostedStorage)
  hostedStorage.ready.then(init).catch((e) => {
    loginUI.unavailable();
    syncAccount(null);
    handle(e);
  });
else init();
