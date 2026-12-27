import { resolve } from "node:path";
import { app } from "../../apps/server/src/app";
import { connect } from "../../apps/server/src/db";
import { serve } from "../../apps/server/src/web";
const sql = connect("inkprep_e2e_test");
let time = Date.parse("2026-12-21T20:00:00+08:00");
import { randomUUID } from "node:crypto";
const server = await app(
  sql,
  () => time,
  {
    tutor: {
      label: "模拟导师",
      batch: randomUUID(),
      limit: 20,
      run: async (instruction) =>
        instruction.includes("标签") ? "OK" : "这是测试用的讲解。",
    },
    ink: {
      label: "模拟识别",
      batch: randomUUID(),
      limit: 20,
      run: async (_, kind) => (kind === "latex" ? "x^2" : "极限 limit"),
    },
  },
  150,
);
server.post("/clock", async (req) => ({ time: (time = Number(req.body)) }));
await server.register(serve, { root: resolve("apps/web/dist") });
await server.listen({ host: "127.0.0.1", port: 3428 });
