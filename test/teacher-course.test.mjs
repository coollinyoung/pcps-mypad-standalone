import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { Store, hash, md5 } from "../src/server/database.mjs";
import { BoardService } from "../src/server/boards.mjs";
import {
  createCourseArchive,
  openCourseArchive,
} from "../src/web/course-archive.js";
import {
  validateTeacherCourse,
  remapCourseIdentities,
} from "../src/web/teacher-course.js";
import { studentKey } from "../src/web/group-access.js";
import {
  fixture,
  teacher,
  student,
  other,
  temporary,
  png,
  operation,
  post,
} from "./helpers.mjs";

const second = {
  sub: "ntpc:" + "b".repeat(64),
  email: "second@example.test",
  emailVerified: false,
  name: "第二位授課教師",
};
function verified(store, who, role = "教師") {
  store.setSetting("ntpcVerified:" + hash(who.sub), {
    ...who,
    affiliations: [{ role }],
  });
}
test("NTPC owner email is displayed without granting email-based management", (t) => {
  const f = fixture(t);
  verified(f.store, second);
  const created = f.call("createBlankBoard", [{ operationId: operation(), title: "新北帳號顯示" }], second);
  const roster = f.call("getCoTeachers", [], second, created.boardId);
  assert.equal(roster.ownerEmail, second.email);
  assert.equal(roster.ownerName, second.name);
  const impostor = { ...other, email: second.email, emailVerified: true };
  assert.throws(() => f.call("getCoTeachers", [], impostor, created.boardId), /只有這個看板的老師/);
});
function destination(t) {
  const directory = temporary(),
    store = new Store(directory),
    boards = new BoardService(store);
  boards.initialize(teacher);
  verified(store, second);
  t.after(() => {
    try {
      store.close();
    } catch {}
  });
  return {
    directory,
    store,
    boards,
    call: (name, args = [], who = second, id = "") =>
      boards.call(id, name, args, who, "http://127.0.0.1:43120"),
  };
}
function richCourse(t) {
  const f = fixture(t),
    { store, call } = f;
  const a = call("uploadAttachment", [
    {
      id: operation(),
      name: "教材.txt",
      mime: "text/plain",
      base64: Buffer.from("完整教材").toString("base64"),
    },
  ]);
  const p = post(call, teacher, { attachmentIds: [a.id] });
  call(
    "addComment",
    [{ postId: p.id, operationId: operation(), body: "保留的留言" }],
    student,
  );
  call(
    "setPostLike",
    [{ postId: p.id, operationId: operation(), liked: true, baseRevision: 0 }],
    other,
  );
  const cloud = operation();
  call("createWordCloud", [{ operationId: cloud, title: "學習心得" }]);
  call(
    "queueWordCloud",
    [
      {
        operationId: operation(),
        activityId: cloud,
        words: ["理解", "合作"],
        baseRevision: 0,
        answerEpoch: 1,
      },
    ],
    student,
  );
  const bg = call("uploadBoardBackground", [
    {
      id: operation(),
      name: "背景.png",
      mime: "image/png",
      base64: png.toString("base64"),
    },
  ]);
  const row = store.board("");
  row.data.boardLayout = "timeline";
  row.data.backgroundId = bg.id;
  row.data.backgroundTheme = { type: "upload" };
  row.data.coTeachers = [{ sub: other.sub, name: other.name }];
  row.data.lottery = {
    revision: 1,
    round: 1,
    entries: [{ id: "s1", name: "小安" }],
    excluded: ["s1"],
    withoutReplacement: true,
    drawCount: 1,
    history: [{ round: 1, names: ["小安"], createdAt: "2026-12-10" }],
  };
  store.saveBoard(row);
  return { ...f, postId: p.id, cloud };
}
async function archiveFor(f) {
  const snapshot = f.call("exportTeacherCourse");
  const zip = await createCourseArchive(
    snapshot,
    async (id, offset) => {
      const r = f.call("getTeacherCourseFile", [snapshot.exportId, id, offset]);
      return new Uint8Array(Buffer.from(r.base64, "base64"));
    },
    { validate: validateTeacherCourse },
  );
  return {
    zip,
    snapshot,
    ...(await openCourseArchive(zip, { validate: validateTeacherCourse })),
  };
}
function upload(d, m, blobs, id) {
  return (async () => {
    for (const f of m.files) {
      const b = Buffer.from(await blobs.get(f.key).arrayBuffer());
      d.call("uploadTeacherCourseFile", [
        id,
        f.key,
        { offset: 0, base64: b.toString("base64") },
      ]);
    }
  })();
}

test("verified second teacher creates an independently owned board; student claims never grant creation", (t) => {
  const { store, call } = fixture(t);
  verified(store, second);
  verified(store, student, "學生");
  assert.equal(call("listMyBoards", [], second).canCreate, true);
  assert.equal(call("listMyBoards", [], second).boards.length, 0);
  const input = {
    operationId: operation(),
    title: "第二位老師的課程",
    sourceBoardId: "does-not-grant-access",
  };
  const result = call("createBlankBoard", [input], second);
  assert.equal(store.board(result.boardId).data.ownerSub, second.sub);
  assert.deepEqual(call("createBlankBoard", [input], second), result);
  assert.equal(call("listMyBoards", [], teacher).boards.length, 1);
  assert.throws(() => call("getBoard", [], teacher, result.boardId));
  assert.throws(
    () =>
      call("createBlankBoard", [{ operationId: operation(), title: "冒充" }], {
        ...student,
        role: "教師",
        affiliations: [{ role: "教師" }],
      }),
    { code: "FORBIDDEN" },
  );
});

test("co-teacher copies own new board but cannot export owner complete course", (t) => {
  const { store, call } = fixture(t);
  verified(store, second);
  call("joinClass", [store.board("").meta.joinCode], second);
  call("setCoTeacher", [
    {
      operationId: operation(),
      sub: second.sub,
      action: "add",
      baseRevision: 1,
    },
  ]);
  assert.throws(() => call("exportTeacherCourse", [], second), {
    code: "FORBIDDEN",
  });
  const r = call(
    "copyBoard",
    [
      {
        operationId: operation(),
        title: "我的副本",
        baseVersion: store.board("").data.version,
      },
    ],
    second,
  );
  assert.equal(store.board(r.boardId).data.ownerSub, second.sub);
  assert.equal(store.board(r.boardId).data.coTeachers.length, 0);
  assert.throws(() => call("getBoard", [], teacher, r.boardId));
});

test("two teachers join, collaborate, revoke and restart without sharing unrelated ownership", (t) => {
  const { store, call, directory } = fixture(t);
  verified(store, second);
  const own = call(
    "createBlankBoard",
    [{ operationId: operation(), title: "乙教師獨立課程" }],
    second,
  );
  const original = post(call);
  const joined = call("joinClass", [store.board("").meta.joinCode], second);
  assert.equal(joined, true);
  assert.equal(call("getBoard", [], second).role, "student");
  assert.throws(() => call("getCoTeachers", [], second), { code: "FORBIDDEN" });
  call("setCoTeacher", [
    {
      operationId: operation(),
      sub: second.sub,
      action: "add",
      baseRevision: 1,
    },
  ]);
  assert.equal(call("getBoard", [], second).role, "teacher");
  const roster = call("getCoTeachers", [], second);
  assert.equal(
    roster.teachers.find((r) => r.sub === second.sub).name,
    second.name,
  );
  const collaborative = post(call, second, { title: "乙教師協同教材" });
  assert.equal(
    store.board("").data.posts.find((p) => p.id === collaborative.id).status,
    "published",
  );
  assert.throws(() => call("getBoard", [], teacher, own.boardId));
  assert.throws(() => call("exportTeacherCourse", [], second), {
    code: "FORBIDDEN",
  });
  call("setCoTeacher", [
    {
      operationId: operation(),
      sub: second.sub,
      action: "remove",
      baseRevision: roster.revision,
    },
  ]);
  assert.equal(call("getBoard", [], second).role, "student");
  assert.throws(() => call("getCoTeachers", [], second), { code: "FORBIDDEN" });
  assert.equal(call("getBoard", [], second, own.boardId).role, "teacher");
  assert.equal(store.board("").data.ownerSub, teacher.sub);
  assert.equal(store.board("").data.posts.length, 2);
  assert.ok(store.board("").data.posts.some((p) => p.id === original.id));
  // 新連線重讀同一資料庫，驗證權限沒有依賴瀏覽器或服務記憶體快取。
  const reopened = new Store(directory);
  t.after(() => reopened.close());
  const service = new BoardService(reopened);
  assert.equal(
    service.call("", "getBoard", [], second, "http://localhost:43120").role,
    "student",
  );
  assert.equal(
    service.call(own.boardId, "getBoard", [], second, "http://localhost:43120")
      .role,
    "teacher",
  );
  assert.throws(() =>
    service.call(
      own.boardId,
      "getBoard",
      [],
      teacher,
      "http://localhost:43120",
    ),
  );
});

test("real ZIP across independent SQLite stores preserves course history/assets and survives restart without replacing existing course", async (t) => {
  const f = richCourse(t),
    before = JSON.stringify(f.store.board("")),
    d = destination(t),
    destinationBefore = JSON.stringify(d.store.board(""));
  const a = await archiveFor(f);
  assert.equal(a.manifest.board.boardLayout, "timeline");
  assert.equal(a.manifest.board.posts[0].comments[0].body, "保留的留言");
  assert.equal(a.manifest.board.posts[0].likes.length, 1);
  assert.equal(a.manifest.board.wordClouds[0].answers[0].words.length, 2);
  assert.equal(a.manifest.board.coTeachers, undefined);
  assert.equal(a.manifest.board.assets, undefined);
  const input = {
    operationId: operation(),
    title: "轉移的課程",
    manifest: a.manifest,
  };
  const result = d.call("beginTeacherCourseImport", [input]);
  assert.equal(d.call("listMyBoards").boards.length, 0);
  assert.throws(() => d.call("finishTeacherCourseImport", [result.boardId]), {
    code: "COURSE_INCOMPLETE",
  });
  await upload(d, a.manifest, a.blobs, result.boardId);
  const finished = d.call("finishTeacherCourseImport", [result.boardId]);
  assert.deepEqual(d.call("beginTeacherCourseImport", [input]), finished);
  assert.deepEqual(
    d.call("finishTeacherCourseImport", [result.boardId]),
    finished,
  );
  const saved = d.store.board(result.boardId);
  assert.equal(saved.data.ownerSub, second.sub);
  assert.deepEqual(saved.data.coTeachers, []);
  assert.deepEqual(saved.data.posts, a.manifest.board.posts);
  assert.deepEqual(saved.data.members, a.manifest.board.members);
  assert.deepEqual(saved.data.lottery, a.manifest.board.lottery);
  assert.deepEqual(saved.data.wordClouds, a.manifest.board.wordClouds);
  for (const asset of saved.data.assets) {
    const src = f.store.board("").data.assets.find((x) => x.id === asset.id);
    assert.notEqual(asset.fileId, src.fileId);
    assert.equal(
      hash(d.store.readFile(asset.fileId)),
      hash(f.store.readFile(src.fileId)),
    );
  }
  assert.equal(JSON.stringify(f.store.board("")), before);
  assert.equal(JSON.stringify(d.store.board("")), destinationBefore);
  assert.equal(d.store.setting("owner").sub, teacher.sub);
  assert.equal(
    d.call("getBoardBackground", [saved.data.backgroundId], second, saved.id)
      .base64,
    png.toString("base64"),
  );
  d.store.close();
  const reopened = new Store(d.directory);
  t.after(() => reopened.close());
  const service = new BoardService(reopened);
  assert.equal(
    service.call(saved.id, "getBoard", [], second, "http://localhost:43120")
      .posts[0].responses.likeCount,
    1,
  );
  assert.equal(
    service.call(saved.id, "getBoard", [], student, "http://localhost:43120")
      .role,
    "student",
  );
  assert.equal(reopened.board(saved.id).data.ownerSub, second.sub);
  assert.equal(reopened.board(saved.id).data.boardLayout, "timeline");
  assert.equal(
    service.call(saved.id, "getBoard", [], student, "http://localhost:43110")
      .appearance.boardLayout,
    "timeline",
  );
  assert.equal(JSON.stringify(reopened.board("")), destinationBefore);
});

test("transfer boundaries reject other accounts, changed operations, missing files, malformed data and forged machine settings", async (t) => {
  const f = richCourse(t),
    a = await archiveFor(f),
    d = destination(t);
  assert.throws(() => f.call("exportTeacherCourse", [], student), {
    code: "FORBIDDEN",
  });
  assert.throws(
    () =>
      f.call(
        "getTeacherCourseFile",
        [a.snapshot.exportId, a.manifest.files[0].assetId, 0],
        other,
      ),
    { code: "FORBIDDEN" },
  );
  assert.throws(
    () => f.call("getTeacherCourseFile", [a.snapshot.exportId, operation(), 0]),
    { code: "INVALID_FILE" },
  );
  const input = {
    operationId: operation(),
    title: "正常",
    manifest: a.manifest,
  };
  d.call("beginTeacherCourseImport", [input]);
  for (const name of [
    "uploadTeacherCourseFile",
    "finishTeacherCourseImport",
    "cancelTeacherCourseImport",
  ])
    assert.throws(
      () =>
        d.call(
          name,
          [input.operationId, a.manifest.files[0].key, null],
          teacher,
        ),
      { code: "FORBIDDEN" },
    );
  assert.throws(
    () => d.call("beginTeacherCourseImport", [{ ...input, title: "不同" }]),
    { code: "OPERATION_CONFLICT" },
  );
  const modified = structuredClone(a.manifest);
  modified.files[0].postId = "other-board";
  assert.throws(
    () =>
      d.call("beginTeacherCourseImport", [
        { ...input, operationId: operation(), manifest: modified },
      ]),
    { code: "TRANSFER_FORMAT" },
  );
  const poisoned = structuredClone(a.manifest);
  poisoned.settings = {
    owner: { sub: second.sub },
    identityLinks: { forged: true },
  };
  poisoned.board.coTeachers = [{ sub: teacher.sub }];
  const poisonedJob = d.call("beginTeacherCourseImport", [
    { ...input, operationId: operation(), manifest: poisoned },
  ]);
  assert.deepEqual(d.store.board(poisonedJob.boardId).data.coTeachers, []);
  assert.equal(d.store.setting("identityLinks"), null);
  assert.equal(d.store.setting("owner").sub, teacher.sub);
  const bad = structuredClone(a.manifest);
  bad.board.posts[0].comments = [JSON.parse('{"__proto__":{"admin":true}}')];
  assert.throws(() => validateTeacherCourse(bad), { code: "TRANSFER_FORMAT" });
  for (const members of [{}, [null], ["不是成員資料"]]) {
    const malformed = structuredClone(a.manifest);
    malformed.board.members = members;
    assert.throws(() => validateTeacherCourse(malformed), {
      code: "TRANSFER_FORMAT",
    });
  }
});

test("corrupt files never publish a course; cancel removes only its staged assets", async (t) => {
  const f = richCourse(t),
    a = await archiveFor(f),
    d = destination(t),
    input = { operationId: operation(), title: "中斷", manifest: a.manifest };
  d.call("beginTeacherCourseImport", [input]);
  const file = a.manifest.files[0];
  assert.throws(() =>
    d.call("uploadTeacherCourseFile", [
      input.operationId,
      file.key,
      { offset: 0, base64: Buffer.alloc(file.size).toString("base64") },
    ]),
  );
  assert.throws(
    () => d.call("finishTeacherCourseImport", [input.operationId]),
    { code: "COURSE_INCOMPLETE" },
  );
  assert.equal(d.call("listMyBoards").boards.length, 0);
  const paths = d.store
    .board(input.operationId)
    .data.assets.flatMap((x) => [
      d.store.filePath(x.fileId),
      d.store.filePath(x.fileId, true),
    ]);
  assert.deepEqual(d.call("cancelTeacherCourseImport", [input.operationId]), {
    cancelled: true,
  });
  assert.equal(d.store.board(input.operationId), null);
  assert.ok(paths.every((p) => !existsSync(p)));
  assert.ok(d.store.board(""));
  assert.equal(d.store.db.prepare("SELECT count(*) n FROM files").get().n, 0);
});

test("ZIP rejects corrupt payload and wrong course format; canonical identity remapping remains course scoped", async (t) => {
  const f = richCourse(t),
    a = await archiveFor(f);
  const bad = Buffer.from(await a.zip.arrayBuffer());
  bad[30 + bad.readUInt16LE(26) + bad.readUInt16LE(28)] ^= 1;
  await assert.rejects(() =>
    openCourseArchive(new Blob([bad]), { validate: validateTeacherCourse }),
  );
  assert.throws(() =>
    validateTeacherCourse({ ...a.manifest, format: "mypad-course" }),
  );
  const mapped = remapCourseIdentities(
    { authorSub: "legacy", body: "legacy", memberKeys: ["sub:legacy"] },
    new Map([["legacy", second.sub]]),
  );
  assert.equal(mapped.authorSub, second.sub);
  assert.equal(mapped.body, "legacy");
  assert.deepEqual(mapped.memberKeys, ["sub:" + second.sub]);
  assert.equal(f.store.setting("identityLinks"), null);
});

test("groups, private peer feedback, votes and activity schedules retain scope after transfer", async (t) => {
  const f = fixture(t),
    { call, store } = f,
    groupId = operation(),
    option = operation();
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
  const p = post(call, teacher, {
    poll: {
      options: [
        { id: option, label: "甲" },
        { id: operation(), label: "乙" },
      ],
    },
  });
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
  );
  const review = operation();
  call("createPeerReview", [
    {
      operationId: review,
      title: "互評",
      mode: "individual",
      shareWithAuthor: true,
      assigneeIds: [studentKey(student)],
      postIds: [p.id],
    },
  ]);
  call(
    "submitPeerReview",
    [
      {
        operationId: operation(),
        activityId: review,
        taskId: store.board("").data.peerReviews[0].tasks[0].id,
        baseRevision: 0,
        strengths: "清楚",
        suggestions: "保留私人建議",
        questions: "",
      },
    ],
    student,
  );
  call("setActivitySchedule", [
    {
      operationId: operation(),
      key: "posting",
      baseRevision: 0,
      startAt: null,
      endAt: "2099-12-10T12:00:00.000Z",
      afterDeadline: { comments: false, likes: false },
    },
  ]);
  const a = await archiveFor(f),
    d = destination(t),
    input = {
      operationId: operation(),
      title: "活動轉移",
      manifest: a.manifest,
    };
  d.call("beginTeacherCourseImport", [input]);
  d.call("finishTeacherCourseImport", [input.operationId]);
  const b = d.store.board(input.operationId).data;
  assert.deepEqual(b.studentGroups, a.manifest.board.studentGroups);
  assert.deepEqual(b.peerReviews, a.manifest.board.peerReviews);
  assert.deepEqual(b.activitySchedules, a.manifest.board.activitySchedules);
  assert.equal(
    d.call("getBoard", [], second, input.operationId).posts[0].poll.total,
    1,
  );
  assert.ok(
    JSON.stringify(
      d.call("getPeerReviews", [], student, input.operationId),
    ).includes("保留私人建議"),
  );
  assert.ok(
    !JSON.stringify(
      d.call("getPeerReviews", [], other, input.operationId),
    ).includes("保留私人建議"),
  );
});

test("a partial import resumes after service restart; repeated chunks cannot change saved bytes", async (t) => {
  const f = fixture(t),
    bytes = Buffer.alloc(4 * 1024 * 1024 + 123, 71),
    asset = f.call("uploadAttachment", [
      {
        id: operation(),
        name: "大教材.bin",
        mime: "application/octet-stream",
        base64: bytes.toString("base64"),
      },
    ]);
  post(f.call, teacher, { attachmentIds: [asset.id] });
  const a = await archiveFor(f),
    d = destination(t),
    id = operation(),
    input = { operationId: id, title: "續傳", manifest: a.manifest };
  d.call("beginTeacherCourseImport", [input]);
  const chunk = {
    offset: 0,
    base64: bytes.subarray(0, 4 * 1024 * 1024).toString("base64"),
  };
  d.call("uploadTeacherCourseFile", [id, "f0", chunk]);
  assert.equal(
    d.call("uploadTeacherCourseFile", [id, "f0", chunk]).offset,
    4 * 1024 * 1024,
  );
  d.store.close();
  const reopened = new Store(d.directory);
  t.after(() => reopened.close());
  const boards = new BoardService(reopened);
  const call = (name, args) =>
    boards.call("", name, args, second, "http://localhost:43120");
  assert.equal(call("beginTeacherCourseImport", [input]).saved, false);
  assert.equal(
    call("uploadTeacherCourseFile", [id, "f0", null]).offset,
    4 * 1024 * 1024,
  );
  assert.throws(() =>
    call("uploadTeacherCourseFile", [
      id,
      "f0",
      {
        offset: 0,
        base64: Buffer.alloc(4 * 1024 * 1024, 72).toString("base64"),
      },
    ]),
  );
  call("uploadTeacherCourseFile", [
    id,
    "f0",
    {
      offset: 4 * 1024 * 1024,
      base64: bytes.subarray(4 * 1024 * 1024).toString("base64"),
    },
  ]);
  assert.equal(call("finishTeacherCourseImport", [id]).saved, true);
  assert.equal(
    hash(reopened.readFile(reopened.board(id).data.assets[0].fileId)),
    hash(bytes),
  );
});
