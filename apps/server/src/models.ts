import { recordStep } from "./steps";
import { randomUUID } from "node:crypto";
import {
  modelRequest,
  permission,
  type ModelRequest,
  type Permission,
  type Stroke,
} from "@inkprep/contracts";
import { hash, load, findReceipt, type DB, type Identity } from "./db";
import { lookup, type State } from "./study";
import { Problem, question } from "./content";
import { ask, go } from "./transport";

type Quota = { batch: string; limit: number; label: string };
export type Engines = {
  tutor?: Quota & {
    run: (
      instruction: string,
      question: string,
      signal: AbortSignal,
    ) => Promise<string>;
  };
  ink?: Quota & {
    run: (
      strokes: Stroke[],
      kind: "text" | "latex",
      signal: AbortSignal,
    ) => Promise<string>;
  };
};

export function configured(): Engines {
  const e = process.env;
  const provider =
    e.INKPREP_PROVIDER === "go" && e.INKPREP_GO_KEY
      ? go(e.INKPREP_GO_KEY)
      : e.INKPREP_PROVIDER === "local" && e.INKPREP_LOCAL_MODEL
        ? {
            name: "本机",
            model: e.INKPREP_LOCAL_MODEL,
            endpoint: "http://127.0.0.1:11434/v1/chat/completions",
          }
        : undefined;
  const limit = Number(e.INKPREP_CALL_LIMIT);
  if (
    !provider ||
    !e.INKPREP_BATCH ||
    !Number.isSafeInteger(limit) ||
    limit <= 0
  )
    return {};
  return {
    tutor: {
      batch: e.INKPREP_BATCH,
      limit,
      label: provider.name + " · " + provider.model,
      run: async (i, q, signal) => (await ask(provider, i, q, signal)).text,
    },
  };
}

function deny(): never {
  throw new Problem("授权已失效，请重新确认", 403);
}

function validate(s: State, locked: boolean, p: Permission, engines: Engines) {
  const x = lookup(s, p.id),
    a = x.attempt;
  if (
    locked ||
    a?.parked ||
    !s.profile.ai ||
    (a?.mode === "review" && !a.finished)
  )
    deny();
  const step = p.purpose === "transcribe" || p.purpose === "diagnose";
  const chat = p.purpose === "tutor";
  const content = chat
    ? "question"
    : p.purpose === "diagnose"
      ? "confirmedText"
      : "strokes";
  const engine = content === "strokes" ? engines.ink : engines.tutor;
  if (!engine || engine.label !== p.provider || p.content !== content) deny();
  if (p.scope !== "once" && (chat || p.scope !== (step ? "attempt" : "page")))
    deny();
  if (step && (!a || a.finished || question(a.item).kind !== "written")) deny();
  if (chat && !a?.finished) deny();
  return { x, engine };
}

// 只从服务端保存的当前选区提取笔画。诊断通道只接收核对后的文字。
function payload(
  s: State,
  locked: boolean,
  p: Permission,
  input: ModelRequest,
  engines: Engines,
) {
  const { x, engine } = validate(s, locked, p, engines);
  if (
    input.id !== p.id ||
    input.page !== p.page ||
    input.provider !== p.provider ||
    input.purpose !== p.purpose ||
    input.revision !== x.revision
  )
    deny();
  const a = x.attempt;
  if (input.purpose === "tutor") {
    const q = question(a!.item);
    const prompt =
      "仅解释本次已提交的数学题，不解答其他题。题目 " +
      q.formula +
      "。参考解法 " +
      q.solution;
    return {
      engine,
      send: (signal: AbortSignal) =>
        engines.tutor!.run(prompt, input.question, signal),
    };
  }
  const area = input.purpose === "diagnose" ? "main" : input.area;
  if (input.purpose === "transcribe" && area !== "main") deny();
  const paper = x.draft[area];
  if (
    !paper ||
    input.source.length !== paper.selection.length ||
    !paper.selection.every((v, i) => input.source[i] === v)
  )
    deny();
  const selected = new Set(input.source);
  const strokes = paper.strokes.filter((l) => selected.has(l.id));
  if (selected.size !== input.source.length || strokes.length !== selected.size)
    deny();
  if (input.purpose === "diagnose") {
    const prompt =
      "核对题目 " +
      question(a!.item).formula +
      " 的一个推导步骤。只输出一个标签：OK（该步正确）、ERROR（该步有误）、UNKNOWN（条件不足）。不推断未写步骤。";
    return {
      engine,
      send: (signal: AbortSignal) =>
        engines.tutor!.run(prompt, input.transcript, signal),
    };
  }
  return {
    engine,
    send: (signal: AbortSignal) =>
      engines.ink!.run(
        strokes,
        input.purpose === "latex" ? "latex" : "text",
        signal,
      ),
  };
}

export function models(sql: DB, engines: Engines, clock: () => number) {
  const running = new Map<
    string,
    { token: string; user: string; grant: string; cancel: AbortController }
  >();
  async function revoke(who: Identity, grant?: string) {
    for (const r of running.values()) {
      if (r.token === who.token && (!grant || grant === r.grant))
        r.cancel.abort();
    }
    if (grant)
      await sql`delete from model_grants where token=${who.token} and id=${grant}`;
    else await sql`delete from model_grants where token=${who.token}`;
  }
  async function grant(who: Identity, body: unknown) {
    const p = permission.parse(body);
    return sql.begin(async (tx) => {
      const { s, locked } = await load(tx, who, clock(), p.id);
      const { x } = validate(s, locked, p, engines);
      if (x.attempt?.finished || x.source) {
        if (!p.receipt) deny();
        await findReceipt(tx, who.user, x.id, p.receipt);
      }
      const key = randomUUID();
      await tx`insert into model_grants(id,token,details) values(${key},${who.token},${tx.json(p)})`;
      return { grant: key };
    });
  }
  async function prepare(
    who: Identity,
    input: ModelRequest,
    returning: boolean,
    opinion?: string,
  ) {
    return sql.begin(async (tx) => {
      const { s, locked } = await load(tx, who, clock(), input.id);
      const [row] =
        await tx`select details,used from model_grants where id=${input.grant} and token=${who.token} for update`;
      if (!row) deny();
      const p: Permission = row.details;
      if (p.scope === "once" && (returning ? row.used !== input.op : row.used))
        deny();
      const { send, engine } = payload(s, locked, p, input, engines);
      if (!returning) {
        await tx`select pg_advisory_xact_lock(hashtext(${engine.batch}))`;
        const [budget] =
          await tx`select count(*) as n from model_calls where batch=${engine.batch}`;
        if (+budget.n >= engine.limit)
          throw new Problem("本次可用次数已用完", 429);
        const reserved =
          await tx`insert into model_calls(op,owner,batch,state,at_ms) values(${input.op},${who.user},${engine.batch},'reserved',${clock()}) on conflict do nothing returning op`;
        if (!reserved.length) throw new Problem("这次请求已经发送", 409);
        if (p.scope === "once" || input.purpose === "diagnose")
          await tx`update model_grants set used=${input.op},pending=null where id=${input.grant}`;
      } else if (input.purpose === "diagnose") {
        // 页面核对转写之前，只保存请求摘要和受限标签，不增加核对次数。
        if (row.used !== input.op) deny();
        const verdict = opinion === "OK" || opinion === "ERROR" ? opinion : "UNKNOWN";
        const pending = { fingerprint: hash(JSON.stringify(input)), verdict };
        await tx`update model_grants set pending=${tx.json(pending)} where id=${input.grant}`;
      } else if (p.scope === "once") {
        await tx`delete from model_grants where id=${input.grant}`;
      }
      return { send };
    });
  }
  async function confirm(who: Identity, body: unknown) {
    const input = modelRequest.parse(body);
    if (input.purpose !== "diagnose") deny();
    return sql.begin(async (tx) => {
      const now = clock();
      const { s, locked } = await load(tx, who, now, input.id);
      const [row] = await tx`select details,pending from model_grants
        where id=${input.grant} and token=${who.token} and used=${input.op} for update`;
      if (row?.pending?.fingerprint !== hash(JSON.stringify(input))) deny();
      payload(s, locked, row.details, input, engines);
      const sheet = lookup(s, input.id);
      const verdict = row.pending.verdict;
      const message = verdict === "OK"
        ? "这一步看起来正确。"
        : verdict === "ERROR"
          ? "这一步可能有误，请复核。"
          : "仅凭这一段还无法判断。";
      recordStep(sheet, now, input.source, input.transcript,
        { message, kind: verdict === "UNKNOWN" ? "unclear" : "check" }, "model");
      if (row.details.scope === "once")
        await tx`delete from model_grants where id=${input.grant}`;
      else
        await tx`update model_grants set pending=null where id=${input.grant}`;
      await tx`update sheets set body=${tx.json(sheet)} where owner=${who.user} and id=${input.id}`;
      await tx`insert into events(owner,op,kind,at_ms,fingerprint,outcome)
        values(${who.user},${input.op},'diagnose',${now},${row.pending.fingerprint},${tx.json({ id: input.id })})`;
      return { op: input.op, attempt: sheet.attempt };
    });
  }
  async function run(who: Identity, body: unknown) {
    const input = modelRequest.parse(body);
    const cancel = new AbortController();
    if (running.has(input.op)) throw new Problem("请求正在处理", 409);
    running.set(input.op, { ...who, grant: input.grant, cancel });
    try {
      const { send } = await prepare(who, input, false);
      if (cancel.signal.aborted) deny();
      let text: string;
      try {
        text = (
          await send(
            AbortSignal.any([cancel.signal, AbortSignal.timeout(30000)]),
          )
        ).trim();
        if (!text) throw Error("empty");
      } catch {
        await sql`update model_calls set state='unknown' where op=${input.op}`;
        if (cancel.signal.aborted) deny();
        throw new Problem("这次没有收到结果，原稿已保留", 503);
      }
      await sql`update model_calls set state='returned' where op=${input.op}`;
      await prepare(who, input, true, text);
      if (cancel.signal.aborted) deny();
      const receipt = { op: input.op, id: input.id, revision: input.revision };
      return input.purpose === "diagnose" ? receipt : { ...receipt, text };
    } finally {
      running.delete(input.op);
    }
  }
  function stop(user: string) {
    for (const r of running.values()) if (r.user === user) r.cancel.abort();
  }
  return { revoke, grant, run, confirm, stop };
}
