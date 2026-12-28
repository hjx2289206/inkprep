import { randomUUID } from "node:crypto";
import type { Action, Feedback, Sheet, Attempt } from "@inkprep/contracts";
import { Problem } from "./content";

type Note = Pick<
  Feedback,
  "message" | "kind" | "demonstrated" | "focus" | "practice"
>;

function normalize(text: string) {
  return text
    .replace(/\s|\\left|\\right|\\,/g, "")
    .replace(/\\(sin|cos|lim)/g, "$1")
    .replace(/\\to|\\rightarrow|->/g, "→")
    .replace(/\\sim|∼/g, "~")
    .replace(/\\varepsilon|\\epsilon/g, "ε")
    .replaceAll("\\delta", "δ")
    .replace(/\\cdot|·|×/g, "*")
    .replaceAll("−", "-")
    .replaceAll("＝", "=")
    .replace(
      /\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g,
      (_, a, b) => a + "/" + (b === "3x" ? "(3x)" : b),
    )
    .replace(/^lim(?:_\{x→0\}|\(x→0\)|x→0)?(sin\(3x\)\/\(3x\))=/, "$1→")
    .replace(/[。.]$/, "");
}

// 只判断有完整依据的局部等式。没有匹配到的解法交给学生补充，不能推断整题对错。
export function checkStep(
  item: string,
  transcript: string,
  detail: boolean,
): Note {
  const t = normalize(transcript);
  const ok = (...demonstrated: string[]): Note => ({
    kind: "check",
    message: "这一步正确。",
    demonstrated,
  });
  const mistake = (
    message: string,
    focus: string,
    demonstrated: string[] = [],
    practice?: string,
  ): Note =>
    detail
      ? { kind: "help", message, focus, demonstrated, practice }
      : { kind: "check", message: "这段推导有误。" };
  if (item === "sine.v1") {
    const ratio =
      /^(?:lim(?:_\{x→0\}|\(x→0\)|x→0)?)?sin\(3x\)\/\(3x\)→([013])(?:[,，;；。]*(?:所以|故|因此)?(?:原式|答案|结果|极限)(?:为|是|=|→)([013]))?$/.exec(
        t,
      );
    if (ratio) {
      if (ratio[1] !== "1")
        return mistake(
          "先令 t = 3x，检查 t 趋近 0 时 sin(t)/t 的极限。",
          "前置知识 · 正弦基本极限",
        );
      if (!ratio[2]) return ok("正弦基本极限");
      if (ratio[2] === "1")
        return mistake(
          "你已经认出了基本极限。分母从 x 换成 3x 后，分式也随之缩小了。要保持原式不变，外面还应乘多少？",
          "变形思路 · 补回系数",
          ["正弦基本极限"],
          "variant.v1",
        );
      if (ratio[2] === "3")
        return {
          kind: "check",
          message: "基本极限和结果正确，中间的变形还没有写出。",
          demonstrated: ["正弦基本极限"],
        };
    }
    if (/^sin\(3x\)~3x$/.test(t)) return ok("等价无穷小");
    if (/^(?:sin\(3x\)\/x|原式)=3\*?sin\(3x\)\/\(3x\)(?:→3)?$/.test(t))
      return ok("等式变形 · 补回系数");
    if (
      /^(?:令|设)?t=3x[,，;；](?:原式|sin\(3x\)\/x)=3\*?sin(?:t|\(t\))\/t(?:→3)?$/.test(
        t,
      )
    )
      return ok("换元与系数");
    if (/^(?:由|用)?洛必达(?:法则)?[,，:：]?3\*?cos\(3x\)(?:\/1)?→3$/.test(t))
      return ok("洛必达法则下的求导");
  }
  if (item === "proof.v1") {
    if (/^\|2x\+1-3\|=2\|x-1\|$/.test(t)) return ok("整理绝对值");
    const delta = /^(?:任取ε>0[,，])?(?:取|令)?δ=ε(?:\/([1-9]\d*))?$/.exec(t);
    if (delta)
      return Number(delta[1] ?? 1) >= 2
        ? ok("选取合适的 δ")
        : mistake(
            "检查 |2x+1−3| 和 |x−1| 相差几倍，再缩小 δ。",
            "变形思路 · 控制误差",
          );
  }
  return {
    kind: "unclear",
    message: "这段还不能确定。请核对符号，或把前后两步一起圈进来。",
  };
}

export function summarize(a: Attempt) {
  if (!a.finished) return;
  const notes = a.feedback.filter((f) => !f.withdrawn && f.origin === "rule");
  if (!notes.length) {
    delete a.stepSummary;
    return;
  }
  const skills = notes
    .filter((f) => f.independent)
    .flatMap((f) => f.demonstrated ?? []);
  a.stepSummary = {
    independent: new Set(skills).size,
    practice: notes.findLast((f) => f.practice)?.practice,
  };
}

export function recordStep(
  sheet: Sheet,
  time: number,
  source: string[],
  transcript: string,
  note: Note,
  origin: "rule" | "model",
  original = false,
) {
  const a = sheet.attempt!;
  const paper = (original ? sheet.snapshot : sheet.draft)?.main;
  if (!paper || !source.length) throw new Problem("请重新圈选作答区的步骤");
  const ids = new Set(source);
  const excerpt = paper.strokes.filter((l) => ids.has(l.id));
  if (ids.size !== source.length || excerpt.length !== ids.size)
    throw new Problem("请重新圈选作答区的步骤");
  const stage = original ? "复核原稿" : a.finished ? "订正" : "提交前";
  a.feedback.push({
    id: randomUUID(),
    source,
    transcript,
    excerpt,
    time,
    origin,
    stage,
    revision: original
      ? (a.submittedRevision ?? sheet.revision)
      : sheet.revision,
    independent: !a.openBook && !a.assisted && !a.checked && !a.finished,
    ...note,
  });
  summarize(a);
  if (!a.finished && note.kind !== "unclear") {
    a.checked = true;
    a.help++;
    if (note.kind === "help") a.assisted = true;
  }
}

export function diagnose(
  sheet: Sheet,
  act: Extract<Action, { type: "feedback" }>,
  time: number,
) {
  const { source, transcript, detail, original } = act;
  if (original && !sheet.attempt?.finished) throw new Problem("请先交卷");
  const note = checkStep(sheet.attempt!.item, transcript, detail);
  recordStep(sheet, time, source, transcript, note, "rule", original);
}
