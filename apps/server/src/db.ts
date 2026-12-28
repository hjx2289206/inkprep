import postgres from "postgres";
import { resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { catalog, Problem, question, samples } from "./content";
import { apply, lessonAttempts, lookup, lastReview, studyDay, view, type State, type Outcome } from "./study";
import type { Action, Sheet, View } from "@inkprep/contracts";
export const hash = (input: string) => createHash("sha256").update(input).digest("hex");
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
 alter table users add column if not exists hide_samples boolean not null default false;
 create table if not exists personal_chapters(
 owner uuid not null references users on delete cascade,
 course_id text not null,chapter_id text not null,revision integer not null,body jsonb not null,
 primary key(owner,course_id,chapter_id,revision));
 create table if not exists sessions(
 token text primary key,owner uuid references users on delete cascade,expires timestamptz not null);
 alter table sessions add column if not exists public_device boolean not null default false;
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
 create index if not exists history_receipts on events(owner,(outcome->>'receipt')) where kind in ('submit','history','note','excerpt');
 create table if not exists model_grants(
 id uuid primary key,token text not null references sessions(token) on delete cascade,details jsonb not null,used uuid);
 alter table model_grants add column if not exists pending jsonb;
 create index if not exists grants_by_session on model_grants(token);
 create table if not exists model_calls(
 op uuid primary key,owner uuid references users on delete cascade,batch text not null,state text not null,at_ms bigint not null);
 `.simple();
  });
}
export type Identity = { token: string; user: string };
export async function load(tx: postgres.TransactionSql, identity: Identity, now: number, selected?: string) {
  const [row] =
    await tx`select u.id as "user",email,zone,profile,exam_locked,hide_samples from users u join sessions se on se.owner=u.id
 where se.token=${identity.token} and se.expires>now() and u.id=${identity.user} for update of u`;
  if (!row) throw new Problem("请重新登录", 401);
  const list =
    await tx`select case when id=${selected ?? null}::uuid then body else summary end as body from sheets where owner=${identity.user} order by position`;
  const chapters = await tx`select body from personal_chapters where owner=${identity.user}
    order by course_id,(body#>>'{chapter,number}')::integer,revision desc`;
  const s: State = {
    catalog: chapters.length
      ? catalog(
          chapters.map((r) => r.body),
          row.hide_samples,
        )
      : samples,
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
  const [row] = await tx`select body from sheets where owner=${s.user} and id=${id}`;
  s.sheets[index] = row.body;
}
export function resetPlan(s: State, now: number) {
  const today = studyDay(now, s.zone);
  if (s.profile.planDay !== today) {
    s.profile.plan = [];
    s.profile.dismissed = [];
    s.profile.minutes = 30;
    s.profile.planDay = today;
  }
}
export type Command = { op: string; action: Action; receipt?: string };
export async function findReceipt(
  tx: postgres.TransactionSql,
  owner: string,
  id: string,
  key: string,
  saving = false,
): Promise<Outcome> {
  // 书页操作仅授权保存该次已返回的题稿，不能借它请求解析、导师或别题。
  if (saving) {
    const [lesson] = await tx`select 1 from events where owner=${owner} and op=${key}
      and kind='lesson' and (outcome->'exercises') ? ${id}`;
    if (lesson) return { receipt: key, annotations: true };
  }
  const [row] =
    await tx`select outcome from events where owner=${owner} and kind in ('submit','history','note','excerpt','open')
 and outcome->>'id'=${id} and outcome->>'receipt'=${key}`;
  if (!row) throw new Problem("请从学习记录重新打开旧稿", 409);
  return row.outcome;
}
export function execute(s: State, cmd: Command, now: number, proof?: Outcome) {
  const result = apply(s, cmd.action, now, proof);
  if (cmd.action.type === "lesson") {
    result.exercises = lessonAttempts(s, cmd.action.item)
      .filter((a) => a.finished)
      .map((a) => a.id);
  }
  const sheet = s.sheets.find((x) => x.id === result.id);
  const attempt = sheet?.attempt;
  if (sheet?.source) {
    if (cmd.action.type === "note" || cmd.action.type === "excerpt") {
      result.receipt = randomUUID();
    } else if (proof) result.receipt = proof.receipt;
    else throw new Problem("请重新打开笔记", 409);
  }
  if (attempt?.finished || attempt?.parked) {
    const restore = cmd.action.type === "open" && cmd.action.mode === "current";
    if (restore || (cmd.action.type === "save" && proof?.annotations)) result.annotations = true;
    if (restore || cmd.action.type === "history" || cmd.action.type === "submit") {
      result.receipt = randomUUID();
      result.afterReview = lastReview(s, attempt.item)?.id;
    } else if (!s.email || proof) result.receipt = proof?.receipt ?? randomUUID();
    else throw new Problem("请从学习记录打开旧稿", 409);
  }
  return result;
}
function practiceDraft(x: Sheet, receipt: string): Sheet {
  return {
    id: x.id,
    revision: x.revision,
    draft: x.draft,
    receipt,
    copies: [],
    attempt: { ...x.attempt!, hints: [], feedback: [] },
  };
}
export function output(s: State, now: number, id?: string, result?: Outcome, cmd?: Command) {
  const selected = s.sheets.find((x) => x.id === (result?.id ?? id));
  if ((selected?.attempt?.finished || selected?.attempt?.parked || selected?.source) && !result?.receipt)
    throw new Problem("请从学习记录打开旧稿", 409);
  const reply = view(s, now, result?.id ?? id);
  if (cmd?.action.type === "lesson") {
    // 旧操作重放时，仍要按当前复测与作答状态检查。
    const current = lessonAttempts(s, cmd.action.item);
    reply.exercises = current.map((a) => {
      if (a.finished ? !result?.exercises?.includes(a.id) : !a.openBook)
        throw new Problem("请重新打开讲义", 409);
      const x = lookup(s, a.id);
      return a.finished ? practiceDraft(x, cmd.op) : x;
    });
    reply.lesson = (s.catalog ?? samples).lessons.get(question(s, cmd.action.item).sectionId);
  }
  if (reply.sheet && result?.receipt)
    reply.sheet = result.annotations
      ? practiceDraft(reply.sheet, result.receipt)
      : { ...reply.sheet, receipt: result.receipt };
  return {
    ...reply,
    conflict: result?.conflict,
    request: cmd?.op,
  };
}
// 已完成的操作可以核实，不能借回执重新打开当前无权显示的旧稿。
function confirmed(s: State, now: number, outcome: Outcome, cmd?: Command) {
  try {
    return output(s, now, undefined, outcome, cmd);
  } catch (e) {
    if (!(e instanceof Problem) || e.statusCode !== 409) throw e;
    return { ...view(s, now), conflict: outcome.conflict, request: cmd?.op };
  }
}
export function repository(sql: DB) {
  async function run(who: Identity, now: number, cmd?: Command, id?: string): Promise<View> {
    const fingerprint = hash(JSON.stringify(cmd?.action ?? null));
    return sql.begin(async (tx) => {
      const selected = cmd && "id" in cmd.action ? cmd.action.id : id;
      const { s } = await load(tx, who, now, selected);
      if (!cmd) return output(s, now, id);
      if (cmd.action.type === "lesson") {
        for (const a of lessonAttempts(s, cmd.action.item)) await detail(tx, s, a.id);
      }
      const owner = who.user;
      const [prior] = await tx`select fingerprint,outcome from events where owner=${owner} and op=${cmd.op}`;
      if (prior) {
        if (prior.fingerprint !== fingerprint) throw new Problem("请重新操作", 409);
        await detail(tx, s, prior.outcome.id);
        if (cmd.action.type === "save") return confirmed(s, now, prior.outcome, cmd);
        return output(s, now, id, prior.outcome, cmd);
      }
      const before = new Map(s.sheets.map((x) => [x.id, JSON.stringify(x)]));
      const profile = JSON.stringify(s.profile);
      const key = cmd.action.type === "late" ? cmd.action.after : cmd.receipt;
      const proof =
        key && selected ? await findReceipt(tx, owner, selected, key, cmd.action.type === "save") : undefined;
      const result = execute(s, cmd, now, proof);
      if (cmd.action.type === "open" && cmd.action.mode === "review") {
        await tx`delete from model_grants where details->>'id' in (select id::text from sheets where owner=${owner} and (item_version=${cmd.action.item} or summary#>>'{source,item}'=${cmd.action.item}))`;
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
  async function status(who: Identity, now: number, op: string) {
    return sql.begin(async (tx) => {
      const { s } = await load(tx, who, now);
      const [entry] =
        await tx`select outcome from events where owner=${who.user} and op=${op} and kind='submit'`;
      await detail(tx, s, entry?.outcome.id);
      if (!entry) return { done: false };
      return { done: true, view: confirmed(s, now, entry.outcome) };
    });
  }
  return { run, status };
}
