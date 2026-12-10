import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { md5, hash, Store } from "../src/server/database.mjs";
import {
  fixture,
  temporary,
  teacher,
  student,
  other,
  png,
  operation,
  post,
} from "./helpers.mjs";
import { studentKey } from "../src/web/group-access.js";

test("comments, replies, editing and reactions persist; only author/teacher may manage", (t) => {
  const { call, store } = fixture(t),
    p = post(call),
    comment = { postId: p.id, operationId: operation(), body: "留言" };
  call("addComment", [comment], student);
  call(
    "addComment",
    [
      {
        postId: p.id,
        operationId: operation(),
        body: "回覆",
        parentId: comment.operationId,
      },
    ],
    other,
  );
  call(
    "setPostLike",
    [
      {
        postId: p.id,
        operationId: operation(),
        liked: true,
        reaction: "heart",
        baseRevision: 0,
      },
    ],
    student,
  );
  call(
    "setCommentLike",
    [
      {
        postId: p.id,
        commentId: comment.operationId,
        operationId: operation(),
        liked: true,
        reaction: "cheer",
        baseRevision: 0,
      },
    ],
    other,
  );
  const mutation = {
    postId: p.id,
    commentId: comment.operationId,
    operationId: operation(),
    baseRevision: 1,
    body: "修改後",
  };
  assert.throws(
    () => call("updateComment", [mutation], other),
    (e) => e.code === "FORBIDDEN",
  );
  call("updateComment", [mutation], student);
  let pview = call("getBoard", [], student).posts[0];
  assert.equal(pview.responses.comments[0].body, "修改後");
  assert.equal(pview.responses.likeCount, 1);
  assert.equal(pview.responses.comments.length, 2);
  call(
    "deleteComment",
    [{ ...mutation, baseRevision: 2, operationId: operation() }],
    student,
  );
  call(
    "restoreComment",
    [{ ...mutation, baseRevision: 3, operationId: operation() }],
    student,
  );
  assert.equal(store.board("").data.posts[0].comments[0].body, "修改後");
});
test("expired activities reject new comments/reactions without destroying prior records", (t) => {
  const { call, store } = fixture(t),
    p = post(call);
  call(
    "addComment",
    [{ postId: p.id, operationId: operation(), body: "截止前" }],
    student,
  );
  call(
    "setPostLike",
    [{ postId: p.id, operationId: operation(), liked: true, baseRevision: 0 }],
    student,
  );
  const before = JSON.stringify(store.board("").data.posts);
  call("setActivitySchedule", [
    {
      operationId: operation(),
      key: "posting",
      baseRevision: 0,
      startAt: null,
      endAt: "2001-01-01T00:00:00.000Z",
      afterDeadline: { comments: false, likes: false },
    },
  ]);
  for (const [name, input] of [
    ["addComment", { postId: p.id, body: "截止後" }],
    ["setPostLike", { postId: p.id, liked: true, baseRevision: 0 }],
  ])
    assert.throws(
      () => call(name, [{ ...input, operationId: operation() }], other),
      (e) => e.code === "ACTIVITY_TIME_CLOSED",
    );
  assert.equal(JSON.stringify(store.board("").data.posts), before);
  assert.equal(
    call("getActivitySchedules").schedules.posting.endAt,
    "2001-01-01T00:00:00.000Z",
  );
});
test("word cloud answer commits, idempotent retry, title keeps answers, clear rejects old epoch", (t) => {
  const { call, store } = fixture(t),
    activityId = operation();
  call("createWordCloud", [{ operationId: activityId, title: "原問題" }]);
  const answer = {
    operationId: operation(),
    activityId,
    words: ["分享", "學習"],
    baseRevision: 0,
    answerEpoch: 1,
  };
  const saved = call("queueWordCloud", [answer], student);
  assert.equal(saved.saved, true);
  assert.equal(saved.activity.participants, 1);
  assert.equal(
    call("queueWordCloud", [answer], student).activity.participants,
    1,
  );
  call("updateWordCloudTitle", [
    { operationId: operation(), activityId, title: "新問題", baseRevision: 1 },
  ]);
  assert.equal(call("getWordCloud", [activityId], student).participants, 1);
  const a = store.board("").data.wordClouds[0];
  call("clearWordCloudResults", [
    {
      operationId: operation(),
      activityId,
      baseRevision: a.revision,
      confirm: true,
    },
  ]);
  assert.equal(call("getWordCloud", [activityId], student).participants, 0);
  assert.throws(() =>
    call("submitWordCloud", [{ ...answer, operationId: operation() }], student),
  );
  for (const name of ["updateWordCloudTitle", "clearWordCloudResults"])
    assert.throws(
      () => call(name, [{ activityId }], student),
      (e) => e.code === "FORBIDDEN",
    );
});
test("whiteboard coordinates and size survive save, users cannot move others notes", (t) => {
  const { call, store } = fixture(t),
    p = post(call, teacher, { whiteboardEnabled: true }),
    noteId = operation();
  call(
    "saveStickyNote",
    [
      {
        kind: "add",
        postId: p.id,
        operationId: noteId,
        body: "https://example.com",
        color: "blue",
        x: 20,
        y: 40,
      },
    ],
    student,
  );
  const move = {
    kind: "move",
    postId: p.id,
    noteId,
    operationId: operation(),
    baseRevision: 1,
    x: 900,
    y: 550,
  };
  assert.throws(
    () => call("saveStickyNote", [move], other),
    (e) => e.code === "FORBIDDEN",
  );
  call("saveStickyNote", [move], student);
  call(
    "saveStickyNote",
    [
      {
        ...move,
        kind: "resize",
        operationId: operation(),
        baseRevision: 2,
        width: 430,
        height: 310,
      },
    ],
    student,
  );
  const n = call("getStickyBoard", [p.id], student).notes[0];
  assert.equal(n.width, 430);
  assert.equal(n.x, 900);
  assert.equal(n.height, 310);
  assert.equal(
    store.board("").data.posts[0].stickyNotes[0].body,
    "https://example.com",
  );
});
test("co-teacher is board scoped and verified profile names appear", (t) => {
  const { call, store } = fixture(t),
    co = { sub: "co", email: "co@example.test", name: "協同老師" };
  const created = call("createBlankBoard", [
    { operationId: operation(), title: "共同課程" },
  ]);
  call("joinClass", [created.joinCode], co, created.boardId);
  store.setSetting("ntpcVerified:" + hash(co.sub), {
    ...co,
    affiliations: [{ role: "教師" }],
  });
  call(
    "setCoTeacher",
    [
      {
        operationId: operation(),
        action: "add",
        sub: co.sub,
        baseRevision: 1,
      },
    ],
    teacher,
    created.boardId,
  );
  assert.equal(call("getBoard", [], co, created.boardId).role, "teacher");
  assert.equal(
    call("getCoTeachers", [], teacher, created.boardId).teachers[0].name,
    co.name,
  );
  assert.throws(
    () =>
      call(
        "regenerateJoinCode",
        [{ operationId: operation(), baseRevision: 1 }],
        co,
      ),
    (e) => e.code === "FORBIDDEN",
  );
  const list = call("listBoards", [], co);
  assert.equal(list.boards.length, 1);
  assert.equal(list.boards[0].id, created.boardId);
});
test("portable course omits interactions; imports independently and keeps source unchanged", (t) => {
  const { call, store } = fixture(t),
    id = operation(),
    a = call("uploadAttachment", [
      {
        id,
        name: "課程.png",
        mime: "image/png",
        base64: png.toString("base64"),
      },
    ]);
  const p = post(call, teacher, { attachmentIds: [a.id] });
  call(
    "addComment",
    [{ postId: p.id, operationId: operation(), body: "不分享的留言" }],
    student,
  );
  call(
    "setPostLike",
    [{ postId: p.id, operationId: operation(), liked: true, baseRevision: 0 }],
    other,
  );
  const original = JSON.stringify(store.board("")),
    snapshot = JSON.parse(call("exportCourse"));
  assert.ok(!JSON.stringify(snapshot.manifest).includes("不分享的留言"));
  assert.equal(snapshot.manifest.posts[0].comments, undefined);
  snapshot.manifest.files.forEach((f) => (f.md5 = md5(png)));
  const job = call("beginCourseImport", [
    {
      operationId: operation(),
      title: "匯入課程",
      manifest: snapshot.manifest,
    },
  ]);
  assert.throws(() => call("getBoard", [], teacher, job.boardId));
  assert.throws(
    () => call("finishCourseImport", [job.boardId]),
    (e) => e.code === "COURSE_INCOMPLETE",
  );
  for (const f of snapshot.manifest.files) {
    assert.equal(
      call("uploadCourseFile", [job.boardId, f.key, null]).done,
      false,
    );
    const r = call("uploadCourseFile", [
      job.boardId,
      f.key,
      { offset: 0, base64: png.toString("base64") },
    ]);
    assert.equal(r.done, true);
  }
  call("finishCourseImport", [job.boardId]);
  const imported = store.board(job.boardId);
  assert.equal(imported.data.posts.length, 1);
  assert.notEqual(
    imported.data.assets[0].fileId,
    store.board("").data.assets[0].fileId,
  );
  assert.deepEqual(store.readFile(imported.data.assets[0].fileId), png);
  assert.equal(JSON.stringify(store.board("")), original);
  assert.equal(
    call("getBoard", [], teacher, job.boardId).posts[0].responses.likeCount,
    0,
  );
});
test("file finalized before a failed transaction recovers safely on retry", (t) => {
  const { call, store } = fixture(t),
    id = operation(),
    input = {
      id,
      name: "resume.bin",
      mime: "application/octet-stream",
      size: png.length,
      md5: md5(png),
    };
  call("beginAttachmentUpload", [input]);
  const asset = store.board("").data.assets[0];
  assert.throws(() =>
    store.transaction(() => {
      store.appendFile(asset.fileId, 0, png, 0, png.length, md5(png));
      throw Error("simulate interruption before commit");
    }),
  );
  assert.equal(store.file(asset.fileId), undefined);
  assert.equal(
    call("uploadAttachmentChunk", [
      { id, offset: 0, base64: png.toString("base64") },
    ]).done,
    true,
  );
  assert.deepEqual(store.readFile(asset.fileId), png);
});
test("group restrictions only limit posting; discussions remain available and reviews stay private", (t) => {
  const { call, store } = fixture(t),
    groupId = operation();
  call("manageStudentGroups", [
    { operationId: groupId, action: "create", name: "第一組", baseRevision: 1 },
  ]);
  call("manageStudentGroups", [
    {
      operationId: operation(),
      action: "assign",
      groupId,
      studentKeys: [studentKey(student)],
      baseRevision: 2,
    },
  ]);
  call("manageStudentGroups", [
    {
      operationId: operation(),
      action: "restrict",
      groupId,
      sectionId: "share",
      baseRevision: 3,
    },
  ]);
  assert.throws(
    () => post(call, other),
    (e) => e.code === "GROUP_POST_FORBIDDEN",
  );
  const p = post(call);
  call(
    "addComment",
    [{ operationId: operation(), postId: p.id, body: "跨組討論" }],
    other,
  );
  const activityId = operation();
  call("createPeerReview", [
    {
      operationId: activityId,
      title: "互評",
      mode: "individual",
      shareWithAuthor: true,
      assigneeIds: [studentKey(student)],
      postIds: [p.id],
    },
  ]);
  const task = store.board("").data.peerReviews[0].tasks[0];
  call(
    "submitPeerReview",
    [
      {
        operationId: operation(),
        activityId,
        taskId: task.id,
        baseRevision: 0,
        strengths: "清楚",
        suggestions: "補充例子",
        questions: "",
      },
    ],
    student,
  );
  assert.ok(
    JSON.stringify(call("getPeerReviews", [], student)).includes("補充例子"),
  );
  assert.ok(
    !JSON.stringify(call("getPeerReviews", [], other)).includes("補充例子"),
  );
});
test("lottery, polls and feature switches persist with teacher-only administration", (t) => {
  const { call, store } = fixture(t);
  call("saveLotterySettings", [
    {
      operationId: operation(),
      baseRevision: 0,
      names: ["小甲", "小乙"],
      withoutReplacement: true,
    },
  ]);
  const draw = call("drawLottery", [
    { operationId: operation(), baseRevision: 1, style: "wheel" },
  ]);
  assert.equal(draw.state.history.length, 1);
  const option = operation(),
    p = post(call, teacher, {
      poll: {
        options: [
          { id: option, label: "甲" },
          { id: operation(), label: "乙" },
        ],
      },
    });
  assert.equal(
    call(
      "castVote",
      [
        {
          operationId: operation(),
          postId: p.id,
          pollRevision: 1,
          optionId: option,
          baseRevision: 0,
        },
      ],
      student,
    ).poll.total,
    1,
  );
  call("setBoardSetting", [
    { operationId: operation(), key: "polls", enabled: false, baseRevision: 1 },
  ]);
  assert.throws(
    () =>
      call(
        "castVote",
        [
          {
            operationId: operation(),
            postId: p.id,
            pollRevision: 1,
            optionId: option,
            baseRevision: 0,
          },
        ],
        other,
      ),
    (e) => e.code === "FEATURE_DISABLED",
  );
  assert.equal(store.board("").data.posts[0].poll.votes.length, 1);
});
