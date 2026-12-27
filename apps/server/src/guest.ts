import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { z } from "zod";
import { request } from "@inkprep/contracts";
import { Problem } from "./content";
import { initial, type State } from "./study";
import { execute, output, resetPlan } from "./db";

// 临时进度只留在当前文档内存。服务重启后密钥丢弃，不建立可恢复的游客会话。
export function guestPractice() {
  const key = randomBytes(32);
  const input = z.object({
    progress: z.string(),
    command: request.optional(),
    id: z.uuid().optional(),
  });
  function pack(state: State) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(state)),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      "base64url",
    );
  }
  function unpack(progress: string): State {
    try {
      const bytes = Buffer.from(progress, "base64url");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, 12),
      );
      cipher.setAuthTag(bytes.subarray(12, 28));
      return JSON.parse(
        Buffer.concat([
          cipher.update(bytes.subarray(28)),
          cipher.final(),
        ]).toString(),
      );
    } catch {
      throw new Problem("本次体验已结束，可重新进入样课", 401);
    }
  }
  function start(now: number) {
    const state: State = {
      user: randomUUID(),
      email: "",
      zone: "Asia/Shanghai",
      profile: initial(),
      sheets: [],
    };
    resetPlan(state, now);
    return { ...output(state, now), progress: pack(state) };
  }
  function run(now: number, body: unknown) {
    const { progress, command, id } = input.parse(body);
    const s = unpack(progress);
    resetPlan(s, now);
    const outcome = command && execute(s, command, now);
    return {
      ...output(s, now, id, outcome, command),
      progress: command ? pack(s) : undefined,
    };
  }
  return { start, run };
}
