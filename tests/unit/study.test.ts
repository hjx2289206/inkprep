import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../apps/server/src/app";
import { connect } from "../../apps/server/src/db";
import { day, studyDay } from "../../apps/server/src/study";
import { empty, type Action, type View } from "../../packages/contracts/src";
import { grade, questions } from "../../apps/server/src/content";
const sql = connect("inkprep_test");
const monday = Date.parse("2026-12-21T20:00:00+08:00");
let time = monday;
const api = await app(sql, () => time);
const base = { "x-inkprep": "1" };
after(async () => {
  await api.close();
  await sql.end();
});
async function client() {
  const result = await api.inject({
    method: "POST",
    url: "/api/sessions",
    headers: base,
    payload: {
      email: randomUUID() + "@example.test",
      password: randomUUID(),
      register: true,
      zone: "Asia/Shanghai",
    },
  });
  assert.equal(result.statusCode, 200, result.body);
  const headers = {
    ...base,
    cookie: result.headers["set-cookie"]!.toString().split(";")[0],
    "x-user": result.json().user,
  };
  return async (action: Action, status = 200, op = randomUUID()) => {
    const r = await api.inject({
      method: "POST",
      url: "/api/study",
      headers,
      payload: { op, action },
    });
    assert.equal(r.statusCode, status, r.body);
    return r.json() as View;
  };
}
const item = "root.v1";
const open = { type: "open", mode: "practice", item } as const;
const submit = (
  id: string,
  answer: string,
  help = 0,
  revision = 0,
): Action => ({
  type: "submit",
  id,
  revision,
  help,
  skip: false,
  draft: { ...empty(), answer },
});
test("领提示重放、提前练习、跨端隔离和迟到旧稿", async () => {
  time = monday;
  const send = await client();
  const first = await send(open),
    id = first.sheet!.id;
  assert.ok(!JSON.stringify(first).includes("平方差"));
  assert.equal(first.sheet?.solution, undefined);
  const hint = { type: "hint", id, help: 0, revision: 0 } as const,
    op = randomUUID();
  await send(hint, 200, op);
  assert.equal((await send(hint, 200, op)).sheet?.attempt?.hints.length, 1);
  await send(open, 409, op);
  await send(submit(id, "1/0", 1), 422);
  const right = await send(submit(id, "2/4", 1));
  assert.equal(right.sheet?.attempt?.correct, true);
  assert.equal(right.overview.due[item], monday + day);
  time += day - 60000;
  const review = { ...open, mode: "review" } as const;
  await send(review, 409);
  const early = await send(open);
  assert.equal(
    (await send(submit(early.sheet!.id, "1/2"))).overview.due[item],
    monday + day,
  );
  time += 60000;
  const re = await send(review),
    rid = re.sheet!.id;
  assert.deepEqual(re.sheet!.draft, empty());
  assert.deepEqual(re.sheet!.attempt!.hints, []);
  await send({ type: "history", id }, 409);
  await send({ ...hint, id: rid }, 409);
  assert.equal((await send(submit(rid, "1/2"))).overview.due[item], undefined);
  time += 300000;
  const late = { type: "late", id } as const,
    key = randomUUID(),
    due = time + day;
  const amended = await send(late, 200, key);
  assert.equal(amended.overview.due[item], due);
  assert.equal(amended.overview.history.at(-1)?.uncertain, true);
  time += 60000;
  assert.equal((await send(late, 200, key)).overview.due[item], due);
  time = due;
  const next = await send(review);
  assert.equal(
    (await send(submit(next.sheet!.id, "1/2"))).overview.due[item],
    undefined,
  );
  assert.equal(
    (await send({ type: "history", id })).sheet!.snapshot!.answer,
    "2/4",
  );
});
test("并发提交和身份隔离，重复投递只有一份首答", async () => {
  const send = await client(),
    other = await client();
  const { id } = (await send(open)).sheet!;
  const [a, b] = await Promise.all([
    send(submit(id, "2")),
    send(submit(id, "3")),
  ]);
  assert.equal([a, b].filter((r) => r.conflict).length, 1);
  const x = (await send({ type: "history", id })).sheet!;
  assert.equal(x.copies.length, 1);
  assert.notEqual(x.snapshot!.answer, x.copies[0].answer);
  await other({ type: "history", id }, 403);
  const due = time + day;
  time += 1000;
  assert.equal(
    (await send({ type: "history", id })).overview.due[item],
    due + 1000,
  );
});
test("手写复练只交有效原稿，订正与原稿分离", async () => {
  const send = await client(),
    item = "sine.v1";
  const { id } = (await send({ ...open, item })).sheet!;
  const d = empty();
  d.scratch.strokes.push({
    id: randomUUID(),
    width: 2,
    color: "#222222",
    points: [[4, 6]],
  });
  const act = {
    type: "submit",
    id,
    help: 0,
    revision: 0,
    draft: d,
    skip: false,
  } as const;
  await send(act, 422);
  await send({ ...act, skip: true });
  time += day;
  const r = (await send({ ...open, item, mode: "review" })).sheet!;
  d.main.strokes = d.scratch.strokes;
  const result = await send({ ...act, id: r.id });
  assert.equal(result.sheet?.attempt?.correct, null);
  assert.equal(result.overview.due[item], undefined);
  const updated = await send({
    type: "save",
    id: r.id,
    revision: 1,
    draft: empty(),
  });
  assert.equal(updated.sheet?.snapshot?.main.strokes.length, 1);
});
test("按账号时间凌晨四点切日，分数精确判定", () => {
  assert.equal(
    studyDay(monday + 8 * 3600000 - 1, "Asia/Shanghai"),
    "2026-12-21",
  );
  assert.equal(studyDay(monday + 8 * 3600000, "Asia/Shanghai"), "2026-12-22");
  assert.equal(
    grade(questions[0], {
      ...empty(),
      answer: "50000000000000001/100000000000000000",
    }),
    false,
  );
  assert.throws(() => grade(questions[3], { ...empty(), answer: "5/1" }));
});
test("回看前一轮只更新帮助状态，当前稿和已领提示完整保留", async () => {
  const send = await client();
  const a = (await send(open)).sheet!;
  await send(submit(a.id, "2"));
  const b = (await send(open)).sheet!;
  const draft = { ...empty(), answer: "2/4" };
  await send({ type: "save", id: b.id, revision: 0, draft });
  const old = await send({ type: "history", id: a.id });
  assert.equal(old.overview.history.at(-1)?.assisted, true);
  const current = await send(open);
  assert.equal(current.sheet?.draft.answer, "2/4");
  const hinted = await send({ type: "hint", id: b.id, revision: 1, help: 1 });
  assert.equal(hinted.sheet?.attempt?.hints.length, 1);
  const [row] = await sql`select summary from sheets where id=${b.id}`;
  assert.equal("draft" in row.summary, false);
  assert.equal("hints" in row.summary.attempt, false);
  assert.equal("feedback" in row.summary.attempt, false);
  assert.equal((await send(open)).sheet?.attempt?.hints.length, 1);
});
