import { bookDraft } from "@inkprep/contracts/paper";
import { book, notebooks, page } from "./notebooks";
import { diagnose, summarize } from "./steps";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import {
  empty,
  type Attempt,
  type Sheet,
  type Action,
  type View,
  type Overview,
} from "@inkprep/contracts";
import { question, items, grade, Problem } from "./content";
export const day = 86400000;
export type Profile = Pick<
  Overview,
  "goals" | "last" | "reading" | "due" | "flags" | "minutes" | "plan" | "ai" | "dismissed"
> & { planDay: string; books?: Overview["books"] };
// 概览不携带原稿、提示和诊断原文。
type SheetHeader = Pick<
  Sheet,
  "id" | "revision" | "book" | "title" | "bookId" | "updated" | "source" | "margin"
> & {
  attempt?: Omit<Attempt, "hints" | "feedback">;
};
export type State = {
  user: string;
  email: string;
  zone: string;
  profile: Profile;
  sheets: (Sheet | SheetHeader)[];
};
export const initial = (): Profile => ({
  goals: [],
  last: items[0].id,
  due: {},
  flags: {},
  minutes: 30,
  plan: [],
  planDay: "",
  ai: true,
});
export function studyDay(time: number, zone: string) {
  const fields = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
  }).format(time);
  const [date, hour] = fields.split(" ");
  return Number(hour.slice(0, 2)) >= 4
    ? date
    : new Date(Date.parse(date) - day).toISOString().slice(0, 10);
}
export const active = (s: State, item: string) =>
  s.sheets.find(
    (x) =>
      x.attempt?.item === item &&
      !x.attempt.finished &&
      x.attempt.mode === "review",
  );
export function lookup(s: State, id: string) {
  const x = s.sheets.find((x) => x.id === id);
  if (!x || !("draft" in x)) throw new Problem("无法访问这份记录", 403);
  if (x.margin) lessonAttempts(s, x.margin);
  const a = x.attempt;
  if (
    (a && active(s, a.item) && active(s, a.item) !== x) ||
    (x.source && active(s, x.source.item))
  )
    throw new Problem("正在独立复测，请先继续复测或转为练习", 409);
  return x;
}
export function view(s: State, time: number, id?: string): View {
  const { user, email, zone, profile: p } = s;
  const inReview = new Map(
    s.sheets.flatMap(({ attempt: a }) =>
      a?.mode === "review" && !a.finished ? [[a.item, a.id] as const] : [],
    ),
  );
  const history = s.sheets.flatMap((x) => {
    if (!x.attempt) return [];
    const review = inReview.get(x.attempt.item);
    if (review && review !== x.id) return [];
    if (!("hints" in x.attempt))
      return [{ ...x.attempt, revision: x.revision }];
    const { hints, feedback, ...a } = x.attempt;
    return [{ ...a, revision: x.revision }];
  });
  const books = notebooks(s);
  const pages = s.sheets
    .filter((x) => x.book && (!x.source || !inReview.has(x.source.item)))
    .map((x) => ({
      id: x.id,
      book: x.book!,
      bookId: x.bookId ?? books.find((b) => b.title === x.book)!.id,
      updated: x.updated,
      source: x.source,
      title: x.title!,
      revision: x.revision,
    }));
  const completed = new Set<string>(),
    todayDone = new Set<string>();
  for (const { attempt: a } of s.sheets) {
    if (!a?.finished) continue;
    completed.add(a.item);
    if ((a.completedDay ?? studyDay(a.finished, zone)) === p.planDay)
      todayDone.add(a.item);
  }
  const overview = {
    ...p,
    completed: [...completed],
    todayDone: [...todayDone],
    user,
    email,
    zone,
    items,
    now: time,
    history,
    pages,
    books,
  };
  const sheet = id ? lookup(s, id) : undefined;
  if (sheet?.attempt?.finished)
    return {
      overview,
      sheet: {
        ...sheet,
        solution: question(sheet.attempt.item).solution,
      },
    };
  return { overview, sheet };
}
function start(s: State, act: Extract<Action, { type: "open" }>, now: number) {
  const { item, mode } = act,
    p = s.profile;
  const q = question(item);
  p.last = item;
  if (mode === "book") {
    lessonAttempts(s, item);
    p.reading = item;
  } else delete p.reading;
  const rounds = s.sheets.filter((x) => x.attempt?.item === item);
  const review = active(s, item);
  if (review) return review;
  if (mode === "current") {
    const current = rounds.findLast((x) => x.attempt?.mode === "practice" && !x.attempt.parked);
    if (current) return current;
  }
  if (mode === "review") {
    if (!p.due[item] || now < p.due[item])
      throw new Problem("还没到复测时间", 409);
    const early = rounds.at(-1)?.attempt;
    if (early && !early.finished) early.parked = true;
  } else {
    const prev = rounds.at(-1);
    if (prev?.attempt && !prev.attempt.finished) {
      if (mode === "book") prev.attempt.openBook = true;
      return prev;
    }
  }
  const id = randomUUID();
  const attempt: Attempt = {
    id,
    item,
    round: rounds.length + 1,
    mode: mode === "review" ? "review" : "practice",
    help: 0,
    checked: false,
    hints: [],
    assisted: false,
    feedback: [],
  };
  const sheet = { id, revision: 0, draft: empty(q.kind), copies: [], attempt };
  if (mode === "book") {
    attempt.openBook = true;
    sheet.draft = bookDraft(q.kind);
  }
  s.sheets.push(sheet);
  return sheet;
}
function storeCopy(x: Sheet, draft: Sheet["draft"]) {
  if (!same(draft, x.draft) && !x.copies.some((c) => same(c, draft)))
    x.copies.push(draft);
}
export type Outcome = {
  id?: string;
  conflict?: boolean;
  receipt?: string;
  afterReview?: string;
  revised?: string;
  exercises?: string[];
  annotations?: boolean;
};
export function lastReview(s: State, item: string) {
  return s.sheets.findLast(
    (x) =>
      x.attempt?.item === item &&
      x.attempt.mode === "review" &&
      x.attempt.finished,
  )?.attempt;
}
// 同题的复测卷单独保存，不能取代书上最后一次普通练习。
export function lessonAttempts(s: State, item: string) {
  const topic = question(item).topic;
  const current = new Map<string, NonNullable<SheetHeader["attempt"]>>();
  for (const { attempt: a } of s.sheets) {
    if (!a || a.parked || question(a.item).topic !== topic) continue;
    if (a.mode === "practice") current.set(a.item, a);
    else if (!a.finished) throw new Problem("这部分正在复测，交卷后再看讲解。", 409);
  }
  return [...current.values()];
}
export function apply(
  s: State,
  act: Action,
  now: number,
  receipt?: Outcome,
): Outcome {
  const p = s.profile;
  const schedule = (item: string, base = now) =>
    (p.due[item] = Math.max(p.due[item] || 0, base + day));
  function viewed(item: string) {
    if (p.due[item]) schedule(item);
    const current = s.sheets.findLast(
      (v) =>
        v.attempt?.item === item && !v.attempt.finished && !v.attempt.parked,
    )?.attempt;
    if (current && !current.assisted) {
      current.assisted = true;
      current.help++;
    }
  }
  const toggle = (arr: string[], name: string) =>
    arr.includes(name) ? arr.filter((x) => x !== name) : [...arr, name];
  switch (act.type) {
    case "lesson": {
      for (const a of lessonAttempts(s, act.item)) if (!a.finished) a.openBook = true;
      p.reading = act.item;
      // 同节多道题共用正文批注。阅读和划线不产生作答轮次。
      const topic = question(act.item).topic;
      const margin = s.sheets.find((x) => x.margin && question(x.margin).topic === topic);
      if (margin) return { id: margin.id };
      const note: Sheet = { id: randomUUID(), margin: act.item, draft: empty(), revision: 0, copies: [] };
      note.draft.main.height = 1040;
      s.sheets.push(note);
      return { id: note.id };
    }
    case "open":
      return { id: start(s, act, now).id };
    case "book":
      book(s, act.title);
      return {};
    case "page":
      return page(s, act, now);
    case "excerpt": {
      const x = lookup(s, act.id);
      if (x.attempt?.finished && !receipt)
        throw new Problem("请重新打开这份作答", 409);
      return page(s, act, now, x);
    }
    case "goal":
      if (!p.goals.includes(act.name)) p.goals.push(act.name);
      return {};
    case "minutes":
      p.minutes = act.value;
      return {};
    case "ai":
      p.ai = act.enabled;
      return {};
    case "plan":
      question(act.item);
      if (p.plan.includes(act.item) !== act.include)
        p.plan = toggle(p.plan, act.item);
      return {};
    case "dismiss":
      question(act.item);
      p.dismissed = [...new Set([...(p.dismissed ?? []), act.item])];
      return {};
    case "flag":
      question(act.item);
      p.flags[act.item] = toggle(p.flags[act.item] || [], act.flag);
      return {};
    case "late": {
      const seen = s.sheets.find((x) => x.id === act.id)?.attempt;
      if (!seen?.finished && !seen?.parked)
        throw new Problem("没有这份历史作答", 403);
      const item = seen.item;
      const review = active(s, item)?.attempt;
      if (review) {
        review.seenBeforeSubmission = true;
        schedule(item);
        return { revised: review.id };
      }
      const last = lastReview(s, item);
      // 认定交卷后的查看需要服务端的原稿打开记录，不使用设备自报的时间。
      if (
        last?.finished &&
        last.round > seen.round &&
        last.id !== receipt?.afterReview
      ) {
        last.uncertain = true;
        schedule(item, Math.max(now, last.finished));
        return { revised: last.id };
      }
      if (p.due[item]) schedule(item);
      const current = s.sheets.findLast(
        (x) => x.attempt?.item === item,
      )?.attempt;
      if (current && !current.finished && !current.assisted) {
        current.assisted = true;
        current.help++;
      }
      return {};
    }
  }
  const selected = s.sheets.find((v) => v.id === act.id);
  if (
    act.type === "save" &&
    selected?.source &&
    "draft" in selected &&
    active(s, selected.source.item)
  ) {
    storeCopy(selected, act.draft);
    return { conflict: true };
  }
  if (act.type === "save" && selected?.attempt && "draft" in selected) {
    const review = active(s, selected.attempt.item);
    if ((review && review !== selected) || selected.attempt.parked) {
      storeCopy(selected, act.draft);
      return { conflict: true };
    }
  }
  const x = lookup(s, act.id),
    a = x.attempt,
    id = x.id;
  if (a?.parked && act.type !== "history")
    throw new Problem("本次练习已保存在记录中", 409);
  if (act.type === "save" || act.type === "submit") {
    const old =
      act.revision !== x.revision ||
      (["main", "annotation", "scratch"] as const).some(
        (k) => act.draft[k].generation < x.draft[k].generation,
      );
    if (old || (act.type === "submit" && a?.finished)) {
      storeCopy(x, act.draft);
      return a?.finished ? { conflict: true } : { id, conflict: true };
    }
    if (act.type === "save") {
      if (x.book) x.updated = now;
      if (a?.finished && x.draft.answer !== act.draft.answer)
        throw new Problem("交卷后请在原稿上订正", 409);
      x.draft = act.draft;
      x.revision++;
      return { id };
    }
  }
  if (act.type === "note") {
    if (!x.book) throw new Problem("找不到这页笔记", 403);
    if (x.source && !receipt) {
      const origin = s.sheets.find((y) => y.id === x.source!.attempt)?.attempt;
      if (origin?.finished || origin?.parked) viewed(x.source.item);
    }
    return { id };
  }
  if (!a) throw new Problem("请先打开练习");
  const q = question(a.item);
  if (act.type === "history") {
    if (!a.finished && !a.parked) throw new Problem("尚未交卷");
    viewed(a.item);
    return { id };
  }
  if (act.type === "withdraw") {
    const f = a.feedback.find((f) => f.id === act.feedback);
    if (!f) throw new Problem("未找到这条核对记录");
    f.withdrawn = true;
    summarize(a);
    return { id };
  }
  if (act.type === "mistake") {
    if (!a.finished || q.kind !== "written") throw new Problem("请先完成解答");
    if (!a.selfMistake) {
      a.selfMistake = now;
      schedule(a.item);
    }
    return { id };
  }
  if (act.type === "resume") {
    if (a.mode !== "review" || a.finished)
      throw new Problem("本次复测已结束", 409);
    a.mode = "practice";
    a.help++;
    return { id };
  }
  if (act.revision !== x.revision || act.help !== a.help)
    throw new Problem("另一台设备已更新，请重新打开本题", 409);
  if (a.mode === "review" && !a.finished && act.type !== "submit")
    throw new Problem("独立复测中暂时不能查看提示", 409);
  if (act.type === "feedback") {
    if (q.kind !== "written") throw new Problem("请在解答题中核对步骤");
    diagnose(x, act, now);
    return { id };
  }
  if (a.finished) throw new Problem("本轮已交卷", 409);
  if (act.type === "hint") {
    const hint = q.steps[a.hints.length];
    if (!hint) throw new Problem("提示已看完");
    a.hints.push({
      ...hint,
      received: now,
    });
    a.assisted = true;
    a.help++;
  } else {
    if (act.skip && a.mode === "review")
      throw new Problem("请先转为普通练习", 409);
    a.correct = act.skip ? null : grade(q, act.draft);
    a.finished = now;
    a.completedDay = studyDay(now, s.zone);
    summarize(a);
    a.submittedRevision = x.revision;
    a.skipped = act.skip;
    x.draft = act.draft;
    x.snapshot = structuredClone(x.draft);
    // 交卷后直接回到书写状态，不让上一次圈选遮住原来的笔色。
    for (const area of [x.draft.main, x.draft.annotation, x.draft.scratch]) area.selection = [];
    x.revision++;
    if (act.skip || a.assisted || a.correct === false || a.seenBeforeSubmission)
      schedule(a.item);
    else if (a.mode === "review" && !a.checked && p.due[a.item] <= now)
      delete p.due[a.item];
    else if (a.mode === "review") a.uncertain = true;
  }
  return { id };
}
