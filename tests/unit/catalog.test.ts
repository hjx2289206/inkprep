import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { app } from "../../apps/server/src/app";
import { connect } from "../../apps/server/src/db";
import { importChapter, hideSamples } from "../../apps/server/src/catalog/import";
import { day } from "../../apps/server/src/study";
import { empty, type Action, type View } from "../../packages/contracts/src";
import { fixtureChapter } from "../chapter";

const sql = connect("inkprep_test");
let now = Date.now();
const api = await app(sql, () => now, {
  tutor: { label: "模拟", batch: "isolation", limit: 1, run: async () => assert.fail() },
});
after(async () => {
  await api.close();
  await sql.end();
});

async function client() {
  const email = randomUUID() + "@example.test";
  const session = await api.inject({
    method: "POST",
    url: "/api/sessions",
    headers: { "x-inkprep": "1" },
    payload: { email, password: randomUUID(), zone: "Asia/Shanghai", register: true },
  });
  const headers = {
    "x-inkprep": "1",
    "x-user": session.json().user,
    cookie: session.headers["set-cookie"]!.toString().split(";")[0],
  };
  async function send(action?: Action, expected = 200) {
    const r = await api.inject({
      headers,
      method: action ? "POST" : "GET",
      url: action ? "/api/study" : "/api/today",
      payload: action ? { action, op: randomUUID() } : undefined,
    });
    assert.equal(r.statusCode, expected, r.body);
    return r.json() as View;
  }
  return { email, send, headers };
}
test("重导幂等，拒绝未核验、坏引用与同版覆盖，换版保留旧首答和复测", async () => {
  const { email, send, headers } = await client();
  await assert.rejects(hideSamples(sql, email, true));
  const c = fixtureChapter();
  const q = c.questions[0];
  for (const data of [
    { ...c, verified: false },
    { ...c, questions: [q, q] },
    { ...c, questions: [{ ...q, section: "other" }] },
    { ...c, questions: [{ ...q, key: "E" }] },
  ])
    await assert.rejects(importChapter(sql, email, data));
  await Promise.all([importChapter(sql, email, c), importChapter(sql, email, c)]);
  const first = await send();
  const [old] = first.overview.items.filter((x) => x.private);
  assert.equal(first.overview.items.length, 19);
  assert.ok(!JSON.stringify(first).includes("四加四得八"));
  assert.ok(!JSON.stringify(first).includes("想一想四的两倍"));
  const x = (await send({ type: "open", mode: "practice", item: old.id })).sheet!;
  const submit = async (id: string) =>
    (
      await send({
        type: "submit",
        id,
        revision: 0,
        help: 0,
        skip: false,
        draft: { ...empty(), answer: "B" },
      })
    ).sheet!;
  const result = await submit(x.id);
  assert.equal(result.attempt?.correct, false);
  const grant = await api.inject({
    method: "POST",
    url: "/api/grants",
    headers,
    payload: {
      id: x.id,
      receipt: result.receipt,
      page: randomUUID(),
      provider: "模拟",
      purpose: "tutor",
      content: "question",
      scope: "once",
    },
  });
  assert.equal(grant.statusCode, 403);
  const reordered = { ...c, questions: [{ ...q, options: ["4", "8", "6", "10"], key: "B" }] };
  await assert.rejects(importChapter(sql, email, reordered), /版本/);
  await assert.rejects(importChapter(sql, email, { ...c, chapter: { ...c.chapter, id: "other" } }), /章序/);
  await importChapter(sql, email, { ...reordered, revision: 2 });
  await importChapter(sql, email, c);
  await hideSamples(sql, email, true);
  const o = (await send()).overview;
  const live = o.items.filter((x) => !x.archived);
  assert.equal(live.length, 1);
  assert.equal(live[0].revision, 2);
  assert.equal(o.due[old.id], now + day);
  assert.equal(o.due[live[0].id], undefined);
  const v2 = await send({ type: "open", mode: "practice", item: live[0].id });
  assert.equal((await submit(v2.sheet!.id)).attempt?.correct, true);
  const orig = (await send({ type: "history", id: x.id })).sheet!;
  assert.equal(orig.snapshot?.answer, "B");
  assert.equal(orig.attempt?.correct, false);
  await hideSamples(sql, email, false);
  assert.equal((await send()).overview.items.filter((x) => !x.archived).length, 19);
});
test("同名章、节和题号按学科、来源和账号分开，复测只锁本节", async () => {
  const { email, send } = await client();
  const c = fixtureChapter();
  for (const data of [
    c,
    fixtureChapter("计算机", "cs"),
    { ...c, source: { id: "another", title: "另一本" } },
  ])
    await importChapter(sql, email, data);
  const items = (await send()).overview.items.filter((x) => x.private);
  assert.equal(items.length, 3);
  const [a, b, d] = items.map((q) => q.id);
  const lesson = (item: string) => ({ type: "lesson", item }) as const;
  const margins = new Set();
  for (const id of [a, b, d, "root.v1"]) margins.add((await send(lesson(id))).sheet!.id);
  assert.equal(margins.size, 4);
  const x = (await send({ type: "open", mode: "practice", item: a })).sheet!;
  assert.deepEqual((await send(lesson(b))).exercises, []);
  assert.ok(!(await send()).overview.history[0].openBook);
  await send({
    type: "submit",
    id: x.id,
    revision: 0,
    help: 0,
    skip: false,
    draft: { ...empty(), answer: "A" },
  });
  now += day;
  await send({ type: "open", mode: "review", item: a });
  await send(lesson(a), 409);
  for (const id of [b, d, "root.v1"]) assert.ok((await send(lesson(id))).lesson);
  const other = await client();
  assert.equal((await other.send()).overview.items.length, 18);
  await other.send(lesson(a), 404);
  await other.send({ type: "open", mode: "practice", item: a }, 404);
  const guest = await api.inject({ url: "/api/guest", method: "POST", headers: { "x-inkprep": "1" } });
  assert.equal(guest.json().overview.items.length, 18);
});
