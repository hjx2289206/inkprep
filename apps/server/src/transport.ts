import { randomUUID } from "node:crypto";
export interface Provider {
  name: string;
  model: string;
  endpoint: string;
  key?: string;
}
export function go(key: string): Provider {
  return {
    name: "OpenCode Go",
    model: "deepseek-v4.1-flash",
    endpoint: "https://opencode.ai/inference/go/openai/v1/chat/completions",
    key: key.trim(),
  };
}
export async function ask(
  provider: Provider,
  instruction: string,
  content: string,
  signal = AbortSignal.timeout(30000),
  session: string = randomUUID(),
) {
  const openCode = provider.name === "OpenCode Go";
  const messages = [
    { role: "system", content: instruction },
    { role: "user", content },
  ];
  if (Buffer.byteLength(JSON.stringify(messages)) > 1300)
    throw Error("Input limit");
  const res = await fetch(provider.endpoint, {
    method: "POST",
    signal,
    redirect: "error",
    headers: {
      "content-type": "application/json",
      ...(openCode ? { "user-agent": "InkPrep/0.1.0", "x-opencode-session": session } : {}),
      ...(provider.key ? { authorization: "Bearer " + provider.key } : {}),
    },
    body: JSON.stringify({
      model: provider.model,
      messages,
      ...(openCode ? { thinking: { type: "disabled" }, temperature: 0.2 } : {}),
      max_tokens: 500,
      stream: false,
    }),
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  const result = (await res.json()) as {
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };
  const text = result.choices[0]?.message.content?.trim();
  if (!text) throw Error("Empty reply");
  return { text, usage: result.usage };
}
