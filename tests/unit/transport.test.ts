import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ask, go } from "../../apps/server/src/transport";

test("文字导师传输只发本次内容，401 后不重发，超长输入不出站（模拟）", async (t) => {
  const page = randomUUID();
  const provider = { ...go(randomUUID()), endpoint: "http://127.0.0.1/test" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls++;
    assert.equal(url, provider.endpoint);
    assert.equal(options.redirect, "error");
    const headers = new Headers(options.headers);
    assert.equal(headers.get("authorization"), "Bearer " + provider.key);
    assert.equal(headers.get("user-agent"), "InkPrep/0.1.0");
    assert.equal(headers.get("x-opencode-session"), page);
    assert.deepEqual(JSON.parse(String(options.body)), {
      model: provider.model,
      messages: [
        { role: "system", content: "讲解这一步" },
        { role: "user", content: "为什么可以约分？" },
      ],
      max_tokens: 500,
      thinking: { type: "disabled" },
      temperature: 0.2,
      stream: false,
    });
    if (calls === 1) return new Response(null, { status: 401 });
    return Response.json({ choices: [{ message: { content: "  测试讲解  " } }] });
  });
  const send = () => ask(provider, "讲解这一步", "为什么可以约分？", undefined, page);
  await assert.rejects(send(), /HTTP 401/);
  await assert.rejects(ask(provider, "讲解这一步", "长".repeat(500)), /Input limit/);
  assert.equal(calls, 1);
  assert.equal((await send()).text, "测试讲解");
  assert.equal(calls, 2);
});

test("本机导师不附加 OpenCode 的会话与生成参数（模拟）", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const headers = new Headers(options.headers);
    assert.equal(headers.has("x-opencode-session"), false);
    assert.equal(headers.has("user-agent"), false);
    const body = JSON.parse(String(options.body));
    assert.equal(body.thinking, undefined);
    assert.equal(body.temperature, undefined);
    return Response.json({ choices: [{ message: { content: "本机模拟" } }] });
  });
  const local = { name: "本机", model: "test", endpoint: "http://127.0.0.1/test" };
  assert.equal((await ask(local, "讲解", "这一步")).text, "本机模拟");
});
