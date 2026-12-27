import { app } from "./app";
import { connect } from "./db";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { serve } from "./web";
import { configured } from "./models";
const sql = connect(process.env.INKPREP_DB);
const server = await app(sql, Date.now, configured());
const root = resolve("apps/web/dist");
if (existsSync(root)) await server.register(serve, { root });
await server.listen({
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 3418),
});
