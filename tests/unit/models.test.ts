import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as id } from "node:crypto";
import { app } from "../../apps/server/src/app";
import { connect } from "../../apps/server/src/db";
import { empty, type Action, type Permission, type View } from "../../packages/contracts/src";

const sql = connect("inkprep_test");
const batch = id();
const messages: string[][] = [];
let next = async () => "OK";
const engines = {
  tutor: {
    batch,
    limit: 20,
    label: "测试导师",
    run: async (i: string, q: string) => {
      messages.push([i, q]);
      return next();
    },
  },
};
let api = await app(sql, Date.now, engines);
after(async () => {
  await api.close();
  await sql.end();
});

async function client() {
  const r = await api.inject({
    method: "POST",
    url: "/api/sessions",
    headers: { "x-inkprep": "1" },
    payload: {
      register: true,
      email: id() + "@example.test",
      zone: "Asia/Shanghai",
      password: id(),
    },
  });
  const headers = {
    "x-inkprep": "1",
    "x-user": r.json().user,
    cookie: r.headers["set-cookie"]!.toString().split(";")[0],
  };
  async function request(path: string, body?: object, status = 200) {
    const res = await api.inject({
      method: body ? "POST" : "DELETE",
      url: "/api/" + path,
      headers,
      payload: body,
    });
    assert.equal(res.statusCode, status, res.body);
    return res.json();
  }
  let receipt: string | undefined;
  async function study(action: Action): Promise<View> {
    const result = await request("study", { action, op: id(), receipt });
    if (result.sheet?.receipt) receipt = result.sheet.receipt;
    return result;
  }
  const page = id(),
    sheet = (await study({ type: "open", item: "sine.v1", mode: "practice" })).sheet!;
  const draft = empty(),
    source = [id()];
  draft.main.strokes = [source[0], id()].map((k) => ({
    id: k,
    color: "#222222",
    width: 2,
    points: [[2, 3]],
  }));
  draft.main.selection = source;
  await study({ type: "save", id: sheet.id, revision: 0, draft });
  const base = { page, id: sheet.id };
  const grant = async (p: Partial<Permission> = {}, status = 200) =>
    (
      await request(
        "grants",
        {
          ...base,
          receipt,
          purpose: "diagnose",
          content: "confirmedText",
          scope: "once",
          provider: engines.tutor.label,
          ...p,
        },
        status,
      )
    ).grant;
  const send = (key: string, overrides: object = {}, status = 200) =>
    request(
      "model",
      {
        ...base,
        op: id(),
        grant: key,
        revision: 1,
        source,
        transcript: "sin(3x)/(3x) → 1",
        confirmed: true,
        detail: false,
        purpose: "diagnose",
        provider: engines.tutor.label,
        ...overrides,
      },
      status,
    );
  return {
    request,
    study,
    grant,
    send,
    draft,
    base,
    source,
    user: headers["x-user"],
  };
}
test("旧版转换与步骤识别请求均被拒绝，文字诊断不能改换选区、页面或模型", async () => {
  const { grant, send, request, draft, base } = await client();
  const before = messages.length;
  for (const purpose of ["text", "latex", "transcribe"]) {
    const old = { ...base, purpose, provider: "旧识别服务" };
    await request("grants", { ...old, content: "strokes", scope: "once" }, 422);
    await request(
      "model",
      { ...old, op: id(), grant: id(), area: "main", revision: 1, source: draft.main.selection },
      422,
    );
  }
  const key = await grant();
  await send(key, { provider: "其他" }, 403);
  await send(key, { page: id() }, 403);
  await send(key, { source: draft.main.strokes.map((l) => l.id) }, 403);
  await request("grants/" + key);
  await send(key, {}, 403);
  assert.equal(messages.length, before);
  const once = await grant();
  await send(once);
  await send(once, {}, 403);
  assert.equal(messages.length, before + 1);
});
test("只有确认的文字可以进入诊断，模型回复不能直接解锁参考答案", async () => {
  const { grant, request, base, source, study, draft } = await client();
  const before = messages.length;
  const key = await grant({ scope: "attempt" });
  const input = {
    ...base,
    purpose: "diagnose",
    grant: key,
    source,
    provider: engines.tutor.label,
    revision: 1,
    detail: false,
    confirmed: true,
    transcript: "sin(3x)/(3x) → 1",
  };
  await request("model", { ...input, op: id(), points: [[1, 1]] }, 422);
  await request("model", { ...input, op: id(), confirmed: false }, 422);
  next = async () => "绕过检查直接给出解答";
  const first = { ...input, op: id() };
  const answer = await request("model", first);
  assert.equal(answer.text, undefined);
  const uncertain = await request("model/confirm", first);
  assert.equal(uncertain.attempt.feedback[0].kind, "unclear");
  assert.equal(uncertain.attempt.checked, false);
  next = async () => "OK";
  const second = { ...input, op: id() };
  await request("model", second);
  await request("model/confirm", { ...second, transcript: "新推导" }, 403);
  const confirmed = await request("model/confirm", second);
  assert.equal(confirmed.attempt.help, 1);
  await request("model/confirm", second, 403);
  assert.equal(messages.length, before + 2);
  assert.equal(messages.at(-1)![1], input.transcript);
  assert.ok(!JSON.stringify(messages).includes(source[0]));
  const result = await study({
    type: "submit",
    id: base.id,
    draft,
    revision: 1,
    help: 1,
    skip: false,
  });
  assert.equal(result.sheet?.attempt?.checked, true);
  assert.equal(result.sheet?.attempt?.correct, null);
  assert.equal(result.overview.due["sine.v1"], undefined);
  await request("model", { ...input, revision: 2, op: id() }, 403);
});
test("撤销中的回复丢弃，重启和超时均不再发起同一请求", async () => {
  const { grant, request, send, user } = await client();
  const key = await grant({ scope: "attempt" });
  let start!: () => void, resolve!: (text: string) => void;
  const started = new Promise<void>((r) => {
      start = r;
    }),
    finish = new Promise<string>((r) => {
      resolve = r;
    });
  next = () => {
    start();
    return finish;
  };
  const pending = send(key, {}, 403);
  await started;
  await request("grants/" + key);
  resolve("late");
  await pending;
  const retry = await grant({ scope: "attempt" }),
    op = id();
  next = async () => {
    throw new Error("timeout");
  };
  await send(retry, { op }, 503);
  const count = messages.length;
  await api.close();
  api = await app(sql, Date.now, engines);
  await send(retry, { op }, 409);
  const [row] = await sql`select state from model_calls where owner=${user} and op=${op}`;
  assert.equal(row.state, "unknown");
  assert.equal(messages.length, count);
  next = async () => "OK";
});
test("文字导师按交卷与账号权限裁决，停用、锁定、改稿后不展示旧结果", async () => {
  const { grant, base, request, study, draft, user } = await client();
  const consent = {
    purpose: "tutor",
    content: "question",
    scope: "once",
    provider: engines.tutor.label,
  } as const;
  await grant(consent, 403);
  await study({
    type: "submit",
    id: base.id,
    revision: 1,
    draft,
    help: 0,
    skip: false,
  });
  const prompt = {
    ...base,
    revision: 2,
    provider: engines.tutor.label,
    purpose: "tutor",
    question: "解释一下。",
  };
  next = async () => "模型回复";
  const result = await request("model", {
    ...prompt,
    grant: await grant(consent),
    op: id(),
  });
  assert.equal(result.text, "模型回复");
  const limit = messages.length,
    token = await grant(consent);
  await sql`update users set exam_locked=true where id=${user}`;
  await request("model", { ...prompt, grant: token, op: id() }, 403);
  await sql`update users set exam_locked=false where id=${user}`;
  await study({ type: "ai", enabled: false });
  await study({ type: "ai", enabled: true });
  await request("model", { ...prompt, grant: token, op: id() }, 403);
  assert.equal(messages.length, limit);
  const changed = await grant(consent);
  next = async () => {
    await study({ type: "save", id: base.id, revision: 2, draft });
    return "迟到";
  };
  await request("model", { ...prompt, grant: changed, op: id() }, 403);
});
