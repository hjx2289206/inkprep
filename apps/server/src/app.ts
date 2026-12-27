import { guestPractice } from "./guest";
import Fastify, { type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { credentials, request } from "@inkprep/contracts";
import { hash, migrate, repository, type DB } from "./db";
import { Problem } from "./content";
import { models, type Engines } from "./models";
import { initial } from "./study";
const derive = promisify(scrypt);
const uuid = z.uuid();
export async function app(
  sql: DB,
  clock = Date.now,
  engines: Engines = {},
  loginLimit = 25,
) {
  await migrate(sql);
  const api = Fastify({ bodyLimit: 8388608 });
  const db = repository(sql);
  const model = models(sql, engines, clock);
  api.addHook("preSerialization", async (req, res, body) => {
    const o = (
      body as {
        overview?: {
          email: string;
          ai: boolean;
          provider?: string;
          ocr?: string;
        };
      }
    )?.overview;
    if (o?.email && o.ai) {
      o.provider = engines.tutor?.label;
      o.ocr = engines.ink?.label;
    }
    return body;
  });
  await api.register(cookie);
  await api.register(rateLimit, { global: false });
  api.addHook("onRequest", async (req, res) => {
    res.header("cache-control", "private, no-store");
    if (req.url.startsWith("/api/") && req.headers["x-inkprep"] !== "1")
      throw new Problem("请从学习页打开", 403);
  });
  api.setErrorHandler((error, req, res) => {
    if (error instanceof Problem)
      return res.code(error.statusCode).send({ error: error.message });
    if (error instanceof z.ZodError)
      return res
        .code(422)
        .send({
          error:
            req.url === "/api/sessions"
              ? "请检查邮箱和密码，密码至少 8 位"
              : "这次修改没有保存，请检查内容后重试",
        });
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 500)
      console.error(
        "API error",
        req.routeOptions.url,
        (error as Error).name,
        (error as { code?: string }).code,
      );
    res.code(status).send({
      error:
        status === 413
          ? "这页的内容较多，请保留此页，精简后再保存"
          : status === 429
            ? "操作太快，请稍后再试"
            : "暂时无法完成，请重试",
    });
  });
  const token = (req: FastifyRequest) => hash(req.cookies.session ?? "");
  const identity = (req: FastifyRequest) => ({
    token: token(req),
    user: uuid.parse(req.headers["x-user"]),
  });
  const guest = guestPractice();
  const limit = {
    config: { rateLimit: { max: loginLimit, timeWindow: "1 minute" } },
  };
  api.post("/api/guest", limit, async () => guest.start(clock()));
  api.post("/api/guest/study", async (req) => guest.run(clock(), req.body));
  api.post("/api/sessions", limit, async (req, res) => {
    const { email, password, zone, register, publicDevice } = credentials.parse(
      req.body,
    );
    try {
      new Intl.DateTimeFormat("zh", { timeZone: zone });
    } catch {
      throw new Problem("请检查时区");
    }
    const [account] = await sql`select id,pass from users where email=${email}`;
    const salt = account?.pass.split(":")[0] ?? randomBytes(16).toString("hex");
    const key = (await derive(password, salt, 64)) as Buffer;
    let user = account?.id;
    if (register) {
      const [created] =
        await sql`insert into users(id,email,pass,zone,profile) values(${randomUUID()},${email},${salt + ":" + key.toString("hex")},${zone},${sql.json(initial())}) on conflict do nothing returning id`;
      if (!created) throw new Problem("邮箱已注册，请登录", 409);
      user = created.id;
    } else if (
      !account ||
      !timingSafeEqual(key, Buffer.from(account.pass.split(":")[1], "hex"))
    )
      throw new Problem("邮箱或密码不正确", 401);
    const secret = randomBytes(32).toString("hex");
    await model.revoke({ token: token(req), user: "" });
    await sql`delete from sessions where token=${token(req)}`;
    await sql`insert into sessions(token,owner,expires,public_device) values(${hash(secret)},${user},now()+interval '14 days',${publicDevice})`;
    res.setCookie("session", secret, {
      path: "/",
      httpOnly: true,
      sameSite: "strict",
      secure: req.protocol === "https",
      maxAge: publicDevice ? undefined : 1209600,
    });
    return { user };
  });
  api.delete("/api/sessions/current", async (req, res) => {
    await model.revoke({ token: token(req), user: "" });
    await sql`delete from sessions where token=${token(req)}`;
    res.clearCookie("session", { path: "/" });
    return { ok: true };
  });
  api.get("/api/session", async (req) => {
    const [session] =
      await sql`select owner,public_device from sessions where token=${token(req)} and expires>now()`;
    return {
      user: session?.owner ?? null,
      publicDevice: session?.public_device ?? false,
    };
  });
  api.get("/api/today", (req) =>
    db.run(
      identity(req),
      clock(),
      undefined,
      z.object({ id: uuid.optional() }).parse(req.query).id,
    ),
  );
  api.post("/api/study", async (req) => {
    const cmd = request.parse(req.body),
      who = identity(req);
    const v = await db.run(who, clock(), cmd);
    if (cmd.action.type === "ai" && !cmd.action.enabled) model.stop(who.user);
    return v;
  });
  api.post("/api/model", (req) => model.run(identity(req), req.body));
  api.post("/api/model/confirm", (req) => model.confirm(identity(req), req.body));
  api.post("/api/grants", (req) => model.grant(identity(req), req.body));
  api.delete("/api/grants/:grant", async (req) => {
    await model.revoke(
      identity(req),
      z.object({ grant: uuid }).parse(req.params).grant,
    );
    return { ok: true };
  });
  api.get("/api/status/:op", (req) =>
    db.status(
      identity(req),
      clock(),
      z.object({ op: uuid }).parse(req.params).op,
    ),
  );
  return api;
}
