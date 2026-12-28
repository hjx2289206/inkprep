import { checkStep } from "../../apps/server/src/steps";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../apps/server/src/app";
import { connect } from "../../apps/server/src/db";
import { day, studyDay } from "../../apps/server/src/study";
import { empty, type Action, type View } from "../../packages/contracts/src";
import { grade, samples } from "../../apps/server/src/content";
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
  const receipts = new Map<string, string>();
  return async (action: Action, status = 200, op = randomUUID(), useReceipt = true) => {
    const r = await api.inject({
      method: "POST",
      url: "/api/study",
      headers,
      payload: {
        op,
        action,
        receipt:
          useReceipt && "id" in action && action.type !== "history" ? receipts.get(action.id) : undefined,
      },
    });
    assert.equal(r.statusCode, status, r.body);
    const v = r.json() as View;
    if (v.sheet?.receipt) receipts.set(v.sheet.id, v.sheet.receipt);
    for (const x of v.exercises ?? []) if (x.receipt) receipts.set(x.id, x.receipt);
    return v;
  };
}
const item = "root.v1";
const open = { type: "open", mode: "practice", item } as const;
const submit = (id: string, answer: string, help = 0, revision = 0): Action => ({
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
  assert.equal((await send(submit(early.sheet!.id, "1/2"))).overview.due[item], monday + day);
  time += 60000;
  const re = await send(review),
    rid = re.sheet!.id;
  assert.deepEqual(re.sheet!.draft, empty("fraction"));
  assert.deepEqual(re.sheet!.attempt!.hints, []);
  await send({ type: "history", id }, 409);
  await send({ ...hint, id: rid }, 409);
  assert.equal((await send(submit(rid, "1/2"))).overview.due[item], undefined);
  time += 300000;
  const late = { type: "late", id, after: right.sheet!.receipt } as const,
    key = randomUUID(),
    due = time + day;
  const amended = await send(late, 200, key);
  assert.equal(amended.overview.due[item], due);
  assert.equal(amended.overview.history.at(-1)?.uncertain, true);
  time += 60000;
  assert.equal((await send(late, 200, key)).overview.due[item], due);
  time = due;
  const next = await send(review);
  assert.equal((await send(submit(next.sheet!.id, "1/2"))).overview.due[item], undefined);
  assert.equal((await send({ type: "history", id })).sheet!.snapshot!.answer, "2/4");
});
test("并发提交和身份隔离，重复投递只有一份首答", async () => {
  const send = await client(),
    other = await client();
  const { id } = (await send(open)).sheet!;
  const [a, b] = await Promise.all([send(submit(id, "2")), send(submit(id, "3"))]);
  assert.equal([a, b].filter((r) => r.conflict).length, 1);
  const x = (await send({ type: "history", id })).sheet!;
  assert.equal(x.copies.length, 1);
  assert.notEqual(x.snapshot!.answer, x.copies[0].answer);
  await other({ type: "history", id }, 403);
  const due = time + day;
  time += 1000;
  assert.equal((await send({ type: "history", id })).overview.due[item], due + 1000);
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
  assert.equal(studyDay(monday + 8 * 3600000 - 1, "Asia/Shanghai"), "2026-12-21");
  assert.equal(studyDay(monday + 8 * 3600000, "Asia/Shanghai"), "2026-12-22");
  assert.equal(
    grade(samples.questions.get("root.v1")!, {
      ...empty(),
      answer: "50000000000000001/100000000000000000",
    }),
    false,
  );
  assert.throws(() => grade(samples.questions.get("variant.v1")!, { ...empty(), answer: "5/1" }));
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

test("步骤依据按交卷阶段隔离，正误、具体帮助、自核与补练分记", async () => {
  const send = await client();
  const item = "sine.v1";
  const { id } = (await send({ ...open, item })).sheet!;
  const draft = empty(),
    stroke = randomUUID();
  draft.main.strokes.push({
    id: stroke,
    width: 2,
    color: "#222222",
    points: [
      [10, 14],
      [10, 30],
    ],
  });
  await send({ type: "save", id, revision: 0, draft });
  const feedback: Extract<Action, { type: "feedback" }> = {
    type: "feedback",
    id,
    source: [stroke],
    revision: 1,
    transcript: "原式=1",
    detail: true,
    help: 0,
    confirmed: true,
  };
  const unclear = await send(feedback);
  assert.equal(unclear.sheet?.attempt?.help, 0);
  assert.equal(unclear.sheet?.attempt?.feedback.at(-1)?.kind, "unclear");
  const transcript = "sin(3x)/(3x) → 1，所以原式=1";
  const result = await send({ ...feedback, transcript, detail: false });
  assert.equal(result.sheet?.attempt?.checked, true);
  assert.equal(result.sheet?.attempt?.assisted, false);
  assert.equal(result.sheet?.attempt?.feedback.at(-1)?.message, "这段推导有误。");
  const help = await send({ ...feedback, transcript, help: 1 });
  assert.equal(help.sheet?.attempt?.feedback.at(-1)?.practice, "variant.v1");
  assert.deepEqual(help.sheet?.attempt?.feedback.at(-1)?.demonstrated, ["正弦基本极限"]);
  await send({ ...submit(id, "", 2, 1), draft } as Action);
  await send({ type: "save", id, revision: 2, draft: empty() });
  await send({ ...feedback, revision: 3, help: 2 }, 422);
  const review = await send({
    ...feedback,
    revision: 3,
    help: 2,
    original: true,
    transcript: "sin(3x)~3x",
  });
  const opinion = review.sheet?.attempt?.feedback.at(-1)!;
  assert.equal(opinion.stage, "复核原稿");
  assert.equal(opinion.revision, 1);
  assert.equal(review.sheet?.attempt?.help, 2);
  assert.equal(review.sheet?.attempt?.correct, null);
  assert.deepEqual(opinion.excerpt, draft.main.strokes);
  const variant = (await send({ ...open, item: "variant.v1" })).sheet!;
  await send(submit(variant.id, "0"));
  const own = await send({ type: "mistake", id });
  const when = own.overview.due[item];
  time += 12000;
  assert.equal((await send({ type: "mistake", id })).overview.due[item], when);
  const original = (await send({ type: "history", id })).sheet!;
  assert.equal(original.attempt?.correct, null);
  assert.deepEqual(original.snapshot?.main.strokes, draft.main.strokes);
});
test("不同推导、跳步和证明题仅确认有依据的部分", () => {
  const check = (text: string) => checkStep("sine.v1", text, true);
  assert.equal(check("sin(3x)/(3x)=1").kind, "unclear");
  assert.equal(check("lim(x→0) sin(3x)/(3x)=1").kind, "check");
  assert.equal(check("\\lim_{x\\to0}\\frac{\\sin(3x)}{3x}=1").kind, "check");
  assert.equal(check("令 t=3x，原式=3sin(t)/t→3").kind, "check");
  assert.equal(check("sin(3x) ~ 3x").kind, "check");
  assert.equal(check("洛必达：3cos(3x)→3").kind, "check");
  assert.equal(check("结果是 3").kind, "unclear");
  assert.equal(checkStep("proof.v1", "|2x+1−3|=2|x−1|", true).kind, "check");
  assert.equal(checkStep("proof.v1", "取 δ=ε/3", true).kind, "check");
  assert.equal(checkStep("proof.v1", "取 δ=ε", false).kind, "check");
  assert.equal(checkStep("proof.v1", "取 δ=ε", true).kind, "help");
  const d = empty();
  d.main.strokes.push({
    id: randomUUID(),
    width: 2,
    color: "#333333",
    points: [[-100, 1234]],
  });
  d.answer = "\u200B";
  assert.throws(() => grade(samples.questions.get("sine.v1")!, d));
  d.answer = "3";
  assert.equal(grade(samples.questions.get("sine.v1")!, d), null);
});

test("复测期间旧稿不回传，交卷后可证实的查看不修订成绩", async () => {
  time = monday;
  const send = await client();
  const op = randomUUID();
  const first = (await send(open, 200, op)).sheet!;
  const wrong = (await send(submit(first.id, "0"))).sheet!;
  await send(open, 409, op);
  const save: Action = {
    type: "save",
    id: first.id,
    revision: wrong.revision,
    draft: { ...empty(), answer: "0" },
  };
  await send(save, 409, randomUUID(), false);
  const early = (await send(open)).sheet!;
  await send({
    type: "save",
    id: early.id,
    revision: 0,
    draft: { ...empty(), answer: "2" },
  });
  time += day;
  const re = await send({ ...open, mode: "review" });
  assert.equal(re.overview.history.length, 1);
  assert.equal(re.sheet?.draft.answer, "");
  const conflict = await send({
    ...save,
    revision: 0,
    draft: { ...empty(), answer: "2" },
  });
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.sheet, undefined);
  assert.equal(JSON.stringify(conflict).includes("平方差"), false);
  await send({ type: "history", id: early.id }, 409);
  const rid = re.sheet!.id;
  await send(submit(rid, "1/2"));
  const parked = await send({ type: "history", id: early.id });
  assert.equal(parked.sheet?.attempt?.parked, true);
  assert.equal(parked.sheet?.draft.answer, "2");
  assert.equal(parked.sheet?.solution, undefined);
  const proof = await send({ type: "history", id: first.id });
  time += 300000;
  const after = proof.sheet!.receipt;
  const viewed = await send({ type: "late", id: first.id, after });
  assert.equal(viewed.overview.due[item], undefined);
  assert.equal(viewed.overview.history.at(-1)?.uncertain, undefined);
  await send({ type: "late", id: early.id, after }, 409);
  await send({ type: "late", id: first.id, after: randomUUID() }, 409);
});
test("复测中收到较早旧稿的查看，保留原答，结束后仍需独立复测", async () => {
  time = monday;
  const send = await client();
  const first = (await send(open)).sheet!;
  const result = (await send(submit(first.id, "0"))).sheet!;
  time += day;
  const review = (await send({ ...open, mode: "review" })).sheet!;
  await send({ type: "late", id: first.id, after: result.receipt });
  time += day;
  const checked = await send(submit(review.id, "1/2"));
  assert.equal(checked.sheet?.attempt?.correct, true);
  assert.equal(checked.sheet?.attempt?.seenBeforeSubmission, true);
  assert.equal(checked.overview.due[item], time + day);
});

test("同一天显式加入不抵消，跨学习日更新安排，实际经过 24 小时才可复测", async () => {
  time = monday;
  const send = await client();
  const plan = { type: "plan", item, include: true } as const;
  await send(plan);
  const phone = await send(plan);
  assert.deepEqual(phone.overview.plan, [item]);
  const attempt = (await send(open)).sheet!;
  const submitted = await send(submit(attempt.id, "0"));
  assert.deepEqual(submitted.overview.todayDone, [item]);
  time = monday + 8 * 3600000 - 1;
  const late = await send({ type: "minutes", value: 0 });
  assert.deepEqual(late.overview.plan, [item]);
  assert.deepEqual(late.overview.todayDone, [item]);
  time++;
  const next = await send({ type: "goal", name: "考研数学" });
  assert.deepEqual(next.overview.plan, []);
  assert.deepEqual(next.overview.completed, [item]);
  assert.deepEqual((await send(plan)).overview.todayDone, []);
  assert.equal(next.overview.due[item], monday + day);
  await send({ ...open, mode: "review" }, 409);
});

test("笔记摘录按来源隔离，查看旧解法才重新计时", async () => {
  time = monday;
  const send = await client();
  const other = await client();
  const book = await send({ type: "book", title: "微积分" });
  assert.equal(book.overview.books.length, 1);
  assert.equal(book.overview.pages.length, 0);
  const free = (await send({ type: "page", book: "微积分", title: "空白页" })).sheet!;
  const { id } = (await send(open)).sheet!;
  const draft = empty();
  const mark = randomUUID();
  draft.main.strokes = [mark, randomUUID()].map((id, i) => ({
    id,
    width: 2,
    color: "#223344",
    points: [[30, i + 30]],
  }));
  draft.main.selection = [mark];
  await send({ type: "save", id, revision: 0, draft });
  const excerpt = {
    type: "excerpt",
    id,
    revision: 1,
    area: "main",
    book: "微积分",
    title: "演算",
    source: [mark],
  } as const;
  const action: Action = { ...excerpt, source: [mark] };
  await send({ ...action, revision: 0 }, 409);
  await send({ ...action, source: [draft.main.strokes[1].id] }, 409);
  await other(action, 403);
  const copy = (await send(action)).sheet!;
  assert.equal(copy.draft.main.strokes.length, 1);
  assert.notEqual(copy.draft.main.strokes[0].id, mark);
  assert.equal(copy.source?.attempt, id);
  await send(submit(id, "0", 0, 1));
  time += day - 7200000;
  const simple = await send({ type: "note", id: free.id });
  assert.equal(simple.overview.due[item], monday + day);
  const opened = await send({ type: "note", id: copy.id }, 200, randomUUID(), false);
  assert.equal(opened.overview.due[item], time + day);
  time += day;
  const review = await send({ ...open, mode: "review" });
  assert.deepEqual(
    review.overview.pages.map((p) => p.id),
    [free.id],
  );
  await send({ type: "note", id: copy.id }, 409);
  await send({ ...action, id: review.sheet!.id, revision: 0 }, 409);
  assert.equal((await send({ type: "note", id: free.id })).sheet?.id, free.id);
  await send(submit(review.sheet!.id, "1/2"));
  const restored = await send({ type: "note", id: copy.id });
  assert.deepEqual(restored.sheet?.draft.main.strokes, copy.draft.main.strokes);
  assert.equal(restored.overview.due[item], undefined);
});

test("确认已完成的保存不重新展示后来交卷的题目，也不推迟复测", async () => {
  time = monday;
  const send = await client();
  const id = (await send(open)).sheet!.id;
  const op = randomUUID();
  const save = { type: "save", id, revision: 0, draft: { ...empty(), answer: "2" } } as const;
  await send(save, 200, op);
  await send(submit(id, "2", 0, 1));
  time += 120000;
  const seen = await send(save, 200, op, false);
  assert.equal(seen.sheet, undefined);
  assert.equal(seen.overview.due[item], monday + day);
  time = monday + day;
  const current = (await send({ ...open, mode: "review" })).sheet!;
  const masked = await send(save, 200, op, false);
  assert.equal(masked.sheet, undefined);
  assert.deepEqual(
    masked.overview.history.map((row) => row.id),
    [current.id],
  );
});

test("书页批注独立保存，开卷看例题不计提示，独立复测封闭旧请求与书页", async () => {
  const send = await client();
  time = monday;
  const read: Action = { type: "lesson", item };
  const op = randomUUID();
  const first = await send(read, 200, op);
  assert.ok(first.lesson?.example.includes("9+x"));
  assert.equal(first.overview.history.length, 0);
  const note = first.sheet!;
  note.draft.main.height += 10;
  await send({ type: "save", id: note.id, revision: 0, draft: note.draft });
  const x = (await send(open)).sheet!;
  const access = await send(read);
  assert.equal(access.sheet?.draft.main.height, 1050);
  assert.equal(access.exercises![0].id, x.id);
  assert.equal(access.overview.history[0].help, 0);
  assert.equal(access.overview.history[0].openBook, true);
  const right = await send(submit(x.id, "1/2"));
  assert.equal(right.overview.due[item], undefined);
  const retry = (await send({ ...open, mode: "book" })).sheet!;
  assert.equal(retry.attempt?.openBook, true);
  await send(submit(retry.id, "0"));
  time += day;
  const review = (await send({ ...open, mode: "review" })).sheet!;
  assert.ok(!review.attempt!.openBook);
  await send(read, 409, op);
  await send(read, 409);
  await send({ ...open, mode: "book" }, 409);
  await send({ type: "save", id: note.id, revision: 1, draft: note.draft }, 409);
  assert.ok((await send({ type: "lesson", item: "seq.v1" })).lesson);
});

test("同节共享书页，翻书只改变本节未交的练习", async () => {
  const send = await client();
  const first = await send({ ...open, item: "sine.v1" });
  await send({ ...open, item: "variant.v1" });
  await send(open);
  const read = await send({ type: "lesson", item: "sine.v1" });
  const other = await send({ type: "lesson", item: "variant.v1" });
  assert.equal(read.sheet?.id, other.sheet?.id);
  assert.deepEqual(
    read.exercises!.map((x) => x.attempt?.openBook),
    [true, true],
  );
  assert.equal(first.sheet!.attempt!.help, 0);
  assert.ok(!(await send(open)).sheet!.attempt!.openBook);
});

test("日常批注自动恢复不推迟复测，复测完成后仍回到日常练习", async () => {
  const send = await client();
  time = monday;
  const lesson = { type: "lesson", item } as const;
  const x = (await send({ ...open, mode: "book" })).sheet!;
  const first = await send(submit(x.id, "0"));
  time += day / 2;
  const restore = await send(lesson);
  const saved = restore.exercises![0];
  assert.equal(saved.id, x.id);
  assert.equal(saved.solution, undefined);
  assert.equal(saved.snapshot, undefined);
  assert.ok(saved.receipt);
  const draft = saved.draft;
  draft.main.height += 48;
  const edit = { type: "save", id: x.id, revision: saved.revision, draft } as const;
  await send(edit, 409, randomUUID(), false);
  const updated = await send(edit);
  assert.equal(updated.sheet?.solution, undefined);
  assert.equal(updated.overview.due[item], first.overview.due[item]);
  const current = await send({ ...open, mode: "current" });
  assert.equal(current.sheet?.draft.main.height, draft.main.height);
  assert.equal(current.sheet?.solution, undefined);
  assert.equal(current.overview.due[item], monday + day);
  time = monday + day;
  const review = (await send({ ...open, mode: "review" })).sheet!;
  assert.notEqual(review.id, x.id);
  assert.equal(review.draft.answer, "");
  await send(lesson, 409);
  await send(submit(review.id, "1/2"));
  const after = await send(lesson);
  assert.equal(after.exercises?.length, 1);
  assert.equal(after.exercises![0].id, x.id);
  assert.equal(after.exercises![0].draft.answer, "0");
  assert.equal(after.exercises![0].draft.main.height, draft.main.height);
  assert.equal(after.overview.due[item], undefined);
});
