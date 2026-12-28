import type { Item, Draft, Hint, Lesson } from "@inkprep/contracts";
import { chapterSchema, type Chapter } from "./catalog/chapter";
import limits from "./catalog/math/limits.json" with { type: "json" };
import sequence from "./catalog/math/sequence.json" with { type: "json" };

export class Problem extends Error {
  constructor(
    message: string,
    public statusCode = 422,
  ) {
    super(message);
  }
}

export type Question = Item & { key?: string; steps: Hint[]; solution: string };
const builtin = [limits, sequence].map((data) => chapterSchema.parse(data));
export function courseKey(c: Chapter) {
  return [c.subject.id, c.source.id, c.course.id].join(":");
}
export function catalog(chapters: Chapter[] = [], hideSamples = false) {
  const questions = new Map<string, Question>();
  const lessons = new Map<string, Lesson>();
  const items: Item[] = [];
  const latest = new Map<string, number>();
  for (const c of chapters) {
    const key = courseKey(c) + ":" + c.chapter.id;
    latest.set(key, Math.max(latest.get(key) ?? 0, c.revision));
  }
  function add(c: Chapter, personal: boolean) {
    const courseId = (personal ? "personal:" : "sample:") + courseKey(c);
    const chapterId = courseId + ":" + c.chapter.id + ":" + c.revision;
    const archived = personal ? latest.get(courseKey(c) + ":" + c.chapter.id) !== c.revision : hideSamples;
    const sections = new Map(
      c.sections.map((s, i) => {
        const sectionId = chapterId + ":" + s.id;
        lessons.set(sectionId, s.lesson);
        return [s.id, { sectionId, sectionNumber: i + 1, topic: s.title }];
      }),
    );
    for (const q of c.questions) {
      // 旧稿、离线操作与复测都使用原样课标识。私有包不能声明此别名。
      const id = personal ? chapterId + ":" + q.id : q.id;
      if (questions.has(id)) throw new Error("重复的题目标识");
      const item: Item = {
        id,
        subjectId: c.subject.id,
        subject: c.subject.title,
        sourceId: c.source.id,
        source: c.source.title,
        courseId,
        course: c.course.title,
        chapterId,
        chapter: c.chapter.title,
        heading: c.chapter.heading ?? c.chapter.title,
        chapterNumber: c.chapter.number,
        revision: c.revision,
        ...sections.get(q.section)!,
        private: personal,
        archived,
        title: q.title,
        formula: q.formula,
        kind: q.kind,
        options: q.options,
        hintCount: q.steps.length,
      };
      items.push(item);
      questions.set(id, { ...item, key: q.key, steps: q.steps, solution: q.solution });
    }
  }
  for (const c of builtin) add(c, false);
  for (const c of chapters) add(c, true);
  return { items, questions, lessons };
}
export type Catalog = ReturnType<typeof catalog>;
export const samples = catalog();
export function question(s: { catalog?: Catalog }, id: string) {
  const q = (s.catalog ?? samples).questions.get(id);
  if (!q) throw new Problem("找不到这道题", 404);
  return q;
}
export function grade(q: Question, d: Draft) {
  const value = d.answer.trim();
  if (q.kind === "written") {
    const readable = (s: string) => /[^\s\p{Cf}]/u.test(s);
    const onPage = ([x, y]: number[]) => x >= 0 && x <= 720 && y >= 0 && y <= d.main.height + 15;
    const ink = d.main.strokes.some((line) => line.points.some(onPage));
    const blocks = d.main.objects.some((b) => onPage([b.x, b.y]) && readable(b.value));
    if (!readable(value) && !ink && !blocks) throw new Problem("请在作答区写下解答");
    return null;
  }
  if (q.kind === "choice") {
    if (!["A", "B", "C", "D"].includes(value)) throw new Problem("请先选择答案");
    return value === q.key;
  }
  if (!/^[+-]?\d{1,30}(?:\/[+-]?\d{1,30})?$/.test(value) || (q.kind === "integer" && value.includes("/")))
    throw new Problem(q.kind === "integer" ? "请填写整数" : "请填写整数或分数，如 2/3");
  const [a, b = 1n] = value.split("/").map(BigInt);
  if (!b) throw new Problem("分母不能为零");
  const [n, m = 1n] = q.key!.split("/").map(BigInt);
  return a * m === b * n;
}
