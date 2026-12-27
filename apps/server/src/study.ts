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
  "goals" | "last" | "due" | "flags" | "minutes" | "plan" | "ai"
> & { planDay: string };
// 概览不携带原稿、转换稿、提示和诊断原文。
type SheetHeader = Pick<Sheet, "id" | "revision" | "book" | "title"> & {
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
  const a = x.attempt;
  if (a && active(s, a.item) && active(s, a.item) !== x)
    throw new Problem("正在独立复测，请先继续复测或转为练习", 409);
  return x;
}
export function view(s: State, time: number, id?: string): View {
  const { user, email, zone, profile: p } = s;
  const history = s.sheets.flatMap((x) => {
    if (!x.attempt) return [];
    if (!("hints" in x.attempt)) return [x.attempt];
    const { hints, feedback, ...a } = x.attempt;
    return [a];
  });
  const pages = s.sheets
    .filter((x) => x.book)
    .map((x) => ({ id: x.id, book: x.book!, title: x.title! }));
  const overview = {
    ...p,
    user,
    email,
    zone,
    items,
    now: time,
    history,
    pages,
  };
  const sheet = id ? lookup(s, id) : undefined;
  if (sheet?.attempt?.finished)
    return {
      overview,
      sheet: { ...sheet, solution: question(sheet.attempt.item).solution },
    };
  return { overview, sheet };
}
function start(s: State, act: Extract<Action, { type: "open" }>, now: number) {
  const { item, mode } = act,
    p = s.profile;
  question(item);
  p.last = item;
  const rounds = s.sheets.filter((x) => x.attempt?.item === item);
  const review = active(s, item);
  if (review) return review;
  if (mode === "review") {
    if (!p.due[item] || now < p.due[item])
      throw new Problem("还没到复测时间", 409);
  } else {
    const prev = rounds.at(-1);
    if (prev && !prev.attempt?.finished) return prev;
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
  const sheet = { id, revision: 0, draft: empty(), copies: [], attempt };
  s.sheets.push(sheet);
  return sheet;
}
function diagnose(
  sheet: Sheet,
  act: Extract<Action, { type: "feedback" }>,
  time: number,
) {
  const a = sheet.attempt!;
  const { source, transcript, detail } = act;
  const strokes = sheet.draft.main.strokes;
  if (!source.every((id) => strokes.some((l) => l.id === id)))
    throw new Problem("请重新圈选作答区的步骤");
  const text = transcript
    .replace(/\s|\\left|\\right|\\,/g, "")
    .replaceAll("\\sin", "sin")
    .replaceAll("\\to", "→")
    .replaceAll("->", "→");
  const base =
    /^(?:lim(?:x→0)?)?(?:sin\(3x\)\/\(3x\)|\\frac\{sin\(3x\)\}\{3x\})(?:→|=)1/.exec(
      text,
    );
  let message = "还不能判断。请补充一步变形，或对照原稿检查符号。";
  let kind: "unclear" | "help" | "check" = "unclear";
  if (a.item === "sine.v1" && base) {
    const rest = text.slice(base[0].length);
    if (
      !rest ||
      /^[,，;；。]*(?:所以|故)?(?:原式|答案|结果)(?:为|是|=|→)3$/.test(rest)
    ) {
      kind = "check";
      message = "基本极限这一步正确。";
    } else if (
      /^[,，;；。]*(?:所以|故)?(?:原式|答案|结果)(?:为|是|=|→)1$/.test(rest)
    ) {
      kind = detail ? "help" : "check";
      message = detail
        ? "你已经认出了基本极限。把分母从 x 换成 3x 时漏了相应的倍数。试着写出变形前后的等式，再做一道换系数的题。"
        : "基本极限这一步正确，最后一步需要再检查。";
    }
  } else if (
    a.item === "sine.v1" &&
    /^(?:sin\(3x\)(?:~|∼)3x|sin\(3x\)\/x=3(?:·|\*)?sin\(3x\)\/\(3x\))$/.test(
      text,
    )
  ) {
    kind = "check";
    message = "这一步正确。";
  }
  a.feedback.push({
    source,
    transcript,
    message,
    kind,
    time,
    revision: sheet.revision,
    stage: a.finished ? "订正" : "提交前",
  });
  if (!a.finished && kind !== "unclear") {
    a.checked = true;
    a.help++;
    if (kind === "help") a.assisted = true;
  }
}
export type Outcome = { id?: string; conflict?: boolean };
export function apply(s: State, act: Action, now: number): Outcome {
  const p = s.profile;
  const schedule = (item: string, base = now) =>
    (p.due[item] = Math.max(p.due[item] || 0, base + day));
  const toggle = (arr: string[], name: string) =>
    arr.includes(name) ? arr.filter((x) => x !== name) : [...arr, name];
  switch (act.type) {
    case "open":
      return { id: start(s, act, now).id };
    case "page": {
      if (!s.email) throw new Problem("登录后可以建笔记", 403);
      const id = randomUUID();
      s.sheets.push({
        id,
        book: act.book,
        title: act.title,
        draft: empty(),
        copies: [],
        revision: 0,
      });
      return { id };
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
      p.plan = toggle(p.plan, act.item);
      return {};
    case "flag":
      question(act.item);
      p.flags[act.item] = toggle(p.flags[act.item] || [], act.flag);
      return {};
    case "late": {
      const seen = s.sheets.find((x) => x.id === act.id)?.attempt;
      if (!seen?.finished) throw new Problem("没有这份历史作答", 403);
      const last = s.sheets
        .filter(
          (x) =>
            x.attempt?.item === seen.item &&
            x.attempt.mode === "review" &&
            x.attempt.finished,
        )
        .at(-1)?.attempt;
      if (last?.finished && last.round > seen.round && last.id !== act.after) {
        const target = s.sheets.find((x) => x.id === act.after)?.attempt;
        if (
          target &&
          target.item === seen.item &&
          target.round < last.round - 1
        )
          return {};
        last.uncertain = true;
        schedule(seen.item, Math.max(last.finished, now));
      } else if (p.due[seen.item]) schedule(seen.item);
      return {};
    }
  }
  const x = lookup(s, act.id),
    a = x.attempt,
    id = x.id;
  if (act.type === "save" || act.type === "submit") {
    const old =
      act.revision !== x.revision ||
      (["main", "annotation", "scratch"] as const).some(
        (k) => act.draft[k].generation < x.draft[k].generation,
      );
    if (old || (act.type === "submit" && a?.finished)) {
      if (
        !same(act.draft, x.draft) &&
        !x.copies.some((c) => same(c, act.draft))
      )
        x.copies.push(act.draft);
      return { id, conflict: true };
    }
    if (act.type === "save") {
      if (a?.finished && x.draft.answer !== act.draft.answer)
        throw new Problem("交卷后请在原稿上订正", 409);
      x.draft = act.draft;
      x.revision++;
      return { id };
    }
  }
  if (!a) throw new Problem("请先打开练习");
  const q = question(a.item);
  if (act.type === "history") {
    if (!a.finished) throw new Problem("尚未交卷");
    if (p.due[a.item]) schedule(a.item);
    const current = s.sheets.find(
      (v) => v.attempt?.item === a.item && !v.attempt.finished,
    )?.attempt;
    if (current && !current.assisted) {
      current.assisted = true;
      current.help++;
    }
    return { id };
  }
  if (act.type === "mistake") {
    if (!a.finished || q.kind !== "written") throw new Problem("请先完成解答");
    schedule(a.item);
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
    diagnose(x, act, now);
    return { id };
  }
  if (a.finished) throw new Problem("本轮已交卷", 409);
  if (act.type === "hint") {
    const hint = q.steps[a.hints.length];
    if (!hint) throw new Problem("提示已看完");
    a.hints.push(hint);
    a.assisted = true;
    a.help++;
  } else {
    if (act.skip && a.mode === "review")
      throw new Problem("请先转为普通练习", 409);
    a.correct = act.skip ? null : grade(q, act.draft);
    a.finished = now;
    a.skipped = act.skip;
    x.draft = act.draft;
    x.snapshot = structuredClone(x.draft);
    x.revision++;
    if (act.skip || a.assisted || a.correct === false) schedule(a.item);
    else if (a.mode === "review" && !a.checked && p.due[a.item] <= now)
      delete p.due[a.item];
    else if (a.mode === "review") a.uncertain = true;
  }
  return { id };
}
