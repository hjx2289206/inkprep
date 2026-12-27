import postgres from "postgres";
import { resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { Problem } from "./content";
import {
  apply,
  initial,
  lastReview,
  studyDay,
  view,
  type State,
  type Outcome,
} from "./study";
import type { Action, View } from "@inkprep/contracts";
export const hash = (input: string) =>
  createHash("sha256").update(input).digest("hex");
export function connect(name = "inkprep_dev") {
  const database = process.env.PGHOST ? process.env.PGDATABASE : name;
  if (
    !database ||
    !/^inkprep_(dev|trial_local|(?:e2e_)?test)$/.test(database) ||
    (name.endsWith("_test") && database !== name)
  )
    throw Error("Use an isolated InkPrep database");
  return postgres({
    host: process.env.PGHOST || resolve("data"),
    port: process.env.PGHOST ? 5432 : 55481,
    username: "inkprep",
    database,
    onnotice: () => {},
  });
}
export type DB = ReturnType<typeof connect>;
export async function migrate(sql: DB) {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('inkprep.schema'))`;
    await tx`
 create table if not exists users(
 id uuid primary key,email text unique not null,pass text not null,zone text not null,
 space uuid unique not null default gen_random_uuid(), profile jsonb not null,exam_locked boolean not null default false);
 create table if not exists sessions(
 token text primary key,owner uuid references users on delete cascade,expires timestamptz not null);
 create table if not exists sheets(
 id uuid primary key,owner uuid not null references users on delete cascade,
 item_version text,round integer,position bigint generated always as identity,
 body jsonb not null, unique(owner,item_version,round));
 alter table sheets add column if not exists summary jsonb generated always as (
    (body - 'draft' - 'snapshot' - 'copies') #- '{attempt,hints}' #- '{attempt,feedback}'
 ) stored;
 create table if not exists events(
 seq bigint generated always as identity, owner uuid references users on delete cascade,
 op uuid,kind text not null,at_ms bigint not null, fingerprint text not null,outcome jsonb not null,
 primary key(owner,op));
 create index if not exists history_receipts on events(owner,(outcome->>'receipt')) where kind in ('submit','history');
 create table if not exists model_grants(
 id uuid primary key,token text not null references sessions(token) on delete cascade,details jsonb not null,used uuid);
 create index if not exists grants_by_session on model_grants(token);
 create table if not exists model_calls(
 op uuid primary key,owner uuid references users on delete cascade,batch text not null,state text not null,at_ms bigint not null);
 `.simple();
  });
}
export type Identity = { token: string; user: string };
export async function load(
  tx: postgres.TransactionSql,
  identity: Identity,
  now: number,
  selected?: string,
) {
  const [row] =
    await tx`select u.id as "user",email,zone,profile,exam_locked from users u join sessions se on se.owner=u.id
 where se.token=${identity.token} and se.expires>now() and u.id=${identity.user} for update of u`;
  if (!row) throw new Problem("请重新登录", 401);
  const list =
    await tx`select case when id=${selected ?? null}::uuid then body else summary end as body from sheets where owner=${identity.user} order by position`;
  const s: State = {
    user: row.user,
    email: row.email,
    zone: row.zone,
    profile: row.profile,
    sheets: list.map((x) => x.body),
  };
  resetPlan(s, now);
  return { s, locked: row.exam_locked };
}
async function detail(tx: postgres.TransactionSql, s: State, id?: string) {
  if (!id) return;
  const index = s.sheets.findIndex((x) => x.id === id);
  if (index < 0 || "draft" in s.sheets[index]) return;
  const [row] =
    await tx`select body from sheets where owner=${s.user} and id=${id}`;
  s.sheets[index] = row.body;
}
function resetPlan(s: State, now: number) {
  const today = studyDay(now, s.zone);
  if (s.profile.planDay !== today) {
    s.profile.plan = [];
    s.profile.planDay = today;
  }
}
export type Command = { op: string; action: Action; receipt?: string };
export async function findReceipt(
  tx: postgres.TransactionSql,
  owner: string,
  id: string,
  key: string,
): Promise<Outcome> {
  const [row] =
    await tx`select outcome from events where owner=${owner} and kind in ('submit','history')
 and outcome->>'id'=${id} and outcome->>'receipt'=${key}`;
  if (!row) throw new Problem("请从学习记录重新打开旧稿", 409);
  return row.outcome;
}
function execute(s: State, cmd: Command, now: number, proof?: Outcome) {
  const result = apply(s, cmd.action, now, proof);
  const attempt = s.sheets.find((x) => x.id === result.id)?.attempt;
  if (attempt?.finished || attempt?.parked) {
    if (cmd.action.type === "history" || cmd.action.type === "submit") {
      result.receipt = randomUUID();
      result.afterReview = lastReview(s, attempt.item)?.id;
    } else if (!s.email || proof)
      result.receipt = proof?.receipt ?? randomUUID();
    else throw new Problem("请从学习记录打开旧稿", 409);
  }
  return result;
}
function output(
  s: State,
  now: number,
  id?: string,
  result?: Outcome,
  cmd?: Command,
) {
  const selected = s.sheets.find((x) => x.id === (result?.id ?? id));
  if (
    (selected?.attempt?.finished || selected?.attempt?.parked) &&
    !result?.receipt
  )
    throw new Problem("请从学习记录打开旧稿", 409);
  const reply = view(s, now, result?.id ?? id);
  if (reply.sheet && result?.receipt)
    reply.sheet = { ...reply.sheet, receipt: result.receipt };
  return {
    ...reply,
    conflict: result?.conflict,
    request: cmd?.op,
  };
}
export function repository(sql: DB) {
  const guests = new Map<
    string,
    {
      s: State;
      until: number;
      events: Map<string, { fingerprint: string; outcome: Outcome }>;
    }
  >();
  function guest() {
    for (const [k, g] of guests) if (g.until < Date.now()) guests.delete(k);
    const key = randomUUID();
    guests.set(key, {
      s: {
        user: key,
        email: "",
        zone: "Asia/Shanghai",
        profile: initial(),
        sheets: [],
      },
      until: Date.now() + 3600000,
      events: new Map(),
    });
    return key;
  }
  async function run(
    who: Identity,
    now: number,
    cmd?: Command,
    id?: string,
    guestKey?: string,
  ): Promise<View> {
    const fingerprint = hash(JSON.stringify(cmd?.action ?? null));
    if (guestKey) {
      const g = guests.get(guestKey);
      if (!g || g.until < Date.now()) throw new Problem("请重新体验", 401);
      const prior = cmd && g.events.get(cmd.op);
      if (prior && prior.fingerprint !== fingerprint)
        throw new Problem("请重新操作", 409);
      const s = structuredClone(g.s);
      resetPlan(s, now);
      const result = prior?.outcome ?? (cmd && execute(s, cmd, now));
      const reply = output(s, now, id, result, cmd);
      g.s = s;
      if (cmd && result) g.events.set(cmd.op, { fingerprint, outcome: result });
      return reply;
    }
    return sql.begin(async (tx) => {
      const selected = cmd && "id" in cmd.action ? cmd.action.id : id;
      const { s } = await load(tx, who, now, selected);
      if (!cmd) return output(s, now, id);
      const owner = who.user;
      const [prior] =
        await tx`select fingerprint,outcome from events where owner=${owner} and op=${cmd.op}`;
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          throw new Problem("请重新操作", 409);
        await detail(tx, s, prior.outcome.id);
        return output(s, now, id, prior.outcome, cmd);
      }
      const before = new Map(s.sheets.map((x) => [x.id, JSON.stringify(x)]));
      const profile = JSON.stringify(s.profile);
      const key = cmd.action.type === "late" ? cmd.action.after : cmd.receipt;
      const proof =
        key && selected
          ? await findReceipt(tx, owner, selected, key)
          : undefined;
      const result = execute(s, cmd, now, proof);
      if (cmd.action.type === "open" && cmd.action.mode === "review") {
        await tx`delete from model_grants where details->>'id' in (select id::text from sheets where owner=${owner} and item_version=${cmd.action.item})`;
      }
      if (cmd.action.type === "ai" && !cmd.action.enabled)
        await tx`delete from model_grants where token in (select token from sessions where owner=${owner})`;
      if (cmd.action.type === "submit" && !result.conflict)
        await tx`delete from model_grants where details->>'id'=${cmd.action.id} and details->>'purpose' in ('diagnose','transcribe')`;
      if (profile !== JSON.stringify(s.profile))
        await tx`update users set profile=${tx.json(s.profile)} where id=${owner}`;
      for (const x of s.sheets) {
        if (before.get(x.id) === JSON.stringify(x)) continue;
        // 迟到查看或历史回看只更新相关轮次的复测资格和受助标记。
        if (!("draft" in x)) {
          await tx`update sheets set body=jsonb_set(body,'{attempt}',(body->'attempt') || ${tx.json(x.attempt!)}) where owner=${owner} and id=${x.id}`;
          continue;
        }
        await tx`insert into sheets(id,owner,item_version,round,body) values(${x.id},${owner},${x.attempt?.item ?? null},${x.attempt?.round ?? null},${tx.json(x)})
 on conflict(id) do update set body=excluded.body where sheets.owner=excluded.owner`;
      }
      await tx`insert into events(owner,op,kind,at_ms,fingerprint,outcome) values(${owner},${cmd.op},${cmd.action.type},${now},${fingerprint},${tx.json(result)})`;
      await detail(tx, s, result.id);
      return output(s, now, id, result, cmd);
    });
  }
  async function status(who: Identity, now: number, op: string, key?: string) {
    if (key) {
      const g = guests.get(key),
        entry = g?.events.get(op);
      return g && entry
        ? { done: true, view: output(g.s, now, undefined, entry.outcome) }
        : { done: false };
    }
    return sql.begin(async (tx) => {
      const { s } = await load(tx, who, now);
      const [entry] =
        await tx`select outcome from events where owner=${who.user} and op=${op} and kind='submit'`;
      await detail(tx, s, entry?.outcome.id);
      if (!entry) return { done: false };
      try {
        return { done: true, view: output(s, now, undefined, entry.outcome) };
      } catch (e) {
        if (e instanceof Problem && e.statusCode === 409)
          return { done: true, view: view(s, now) };
        throw e;
      }
    });
  }
  return { run, guest, status, forget: (key: string) => guests.delete(key) };
}
