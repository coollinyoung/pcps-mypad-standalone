import test from "node:test";
import assert from "node:assert/strict";
import {
  createBoard,
  joinBoard,
  submitPost,
  moderate,
  setLocked,
  publicBoard,
} from "../src/web/core.js";
const teacher = { sub: "teacher", email: "teacher@example.test", name: "老師" },
  student = { sub: "s1", email: "s1@example.test", name: "小安" };
const input = {
  operationId: "operation_0000000001",
  title: "心得",
  body: "今天的發現",
  sectionId: "share",
};
const error = (code) => (e) => e.code === code;
test("250 unique student memberships; same identity and teacher do not consume another seat", () => {
  const b = createBoard(teacher, "now");
  for (let i = 0; i < 250; i++)
    assert.equal(joinBoard(b, { sub: "s" + i, name: "學生" }, "now"), true);
  assert.equal(joinBoard(b, student, "now"), false);
  assert.equal(joinBoard(b, teacher, "now"), false);
  assert.throws(
    () => joinBoard(b, { sub: "s251" }, "now"),
    error("CLASS_FULL"),
  );
  assert.equal(b.members.length, 250);
});
test("retries are idempotent and cannot replace another author or change the payload", () => {
  const b = createBoard(teacher, "now");
  joinBoard(b, student, "now");
  assert.equal(submitPost(b, student, input, "now").changed, true);
  assert.equal(submitPost(b, student, input, "later").changed, false);
  assert.equal(b.posts.length, 1);
  assert.throws(
    () => submitPost(b, student, { ...input, body: "changed" }, "later"),
    error("OPERATION_CONFLICT"),
  );
  assert.throws(
    () => submitPost(b, teacher, input, "later"),
    error("OPERATION_CONFLICT"),
  );
});
test("pending and rejected content never reaches other students, including author identifiers", () => {
  const b = createBoard(teacher, "now");
  joinBoard(b, student, "now");
  const other = { sub: "s2", name: "小安", email: "private@example.test" };
  joinBoard(b, other, "now");
  submitPost(b, student, input, "now");
  assert.equal(publicBoard(b, student).posts.length, 1);
  assert.equal(publicBoard(b, other).posts.length, 0);
  assert.throws(
    () => moderate(b, other, input.operationId, "published"),
    error("FORBIDDEN"),
  );
  moderate(b, teacher, input.operationId, "published", 1);
  const result = publicBoard(b, other);
  assert.equal(result.posts.length, 1);
  assert.equal("authorSub" in result.posts[0], false);
  assert.equal("members" in result, false);
  assert.equal(JSON.stringify(result).includes(student.email), false);
  moderate(b, teacher, input.operationId, "rejected", 2);
  assert.equal(publicBoard(b, other).posts.length, 0);
});
test("lock blocks new student submissions while allowing an already-saved retry", () => {
  const b = createBoard(teacher, "now");
  joinBoard(b, student, "now");
  submitPost(b, student, input, "now");
  setLocked(b, teacher, true);
  assert.equal(submitPost(b, student, input, "now").changed, false);
  assert.throws(
    () =>
      submitPost(
        b,
        student,
        { ...input, operationId: "operation_0000000002" },
        "now",
      ),
    error("BOARD_LOCKED"),
  );
  assert.throws(() => setLocked(b, student, false), error("FORBIDDEN"));
});
test("membership and input validation are always enforced on the server", () => {
  const b = createBoard(teacher, "now");
  assert.throws(
    () => submitPost(b, student, input, "now"),
    error("JOIN_REQUIRED"),
  );
  joinBoard(b, student, "now");
  assert.throws(
    () => submitPost(b, student, { ...input, sectionId: "other" }, "now"),
    error("INVALID_INPUT"),
  );
  assert.throws(
    () => submitPost(b, student, { ...input, title: "x".repeat(121) }, "now"),
    error("INVALID_INPUT"),
  );
  b.members[0].status = "removed";
  assert.throws(() => joinBoard(b, student, "now"), error("MEMBER_REMOVED"));
});
