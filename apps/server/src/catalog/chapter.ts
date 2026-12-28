import { z } from "zod";

// 只有经过核验的一章可以进入练习。拒绝额外字段，避免把导入备注当成讲义展示。
const id = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,47}$/);
const text = z.string().min(1).regex(/\S/);
const named = z.strictObject({ id, title: text.max(80) });
const lesson = z.strictObject({
  title: text,
  idea: text,
  figure: z.literal("limit").optional(),
  rule: text,
  example: text,
  steps: z.array(text).min(1),
  check: text,
  answer: text,
});
const question = z
  .strictObject({
    id,
    section: id,
    page: z.int().positive().max(2147483647).optional(),
    title: text,
    formula: text,
    kind: z.enum(["choice", "integer", "fraction", "written"]),
    options: z.array(text).length(4).optional(),
    key: text.optional(),
    steps: z.array(z.strictObject({ text, formula: text.optional() })).min(1),
    solution: text,
  })
  .refine((q) => {
    if (q.kind === "choice") return !!q.options && /^[A-D]$/.test(q.key ?? "");
    if (q.options) return false;
    if (q.kind === "written") return !q.key;
    if (!q.key || !/^[+-]?\d{1,30}(\/[+-]?\d{1,30})?$/.test(q.key)) return false;
    const denominator = q.key.split("/")[1];
    return !denominator || (q.kind === "fraction" && BigInt(denominator) !== 0n);
  }, "请核对题型、选项和答案");

export const chapterSchema = z
  .strictObject({
    subject: named,
    source: named,
    course: named,
    chapter: named.extend({ number: z.int().positive().max(2147483647), heading: text.optional() }),
    revision: z.int().positive().max(2147483647),
    verified: z.literal(true),
    sections: z.array(named.extend({ lesson, page: z.int().positive().max(2147483647).optional() })).min(1),
    questions: z.array(question).min(1),
  })
  .superRefine(({ sections, questions }, ctx) => {
    const ids = new Set(sections.map((s) => s.id));
    const used = new Set(questions.map((q) => q.section));
    if (ids.size !== sections.length || new Set(questions.map((q) => q.id)).size !== questions.length)
      ctx.addIssue({ code: "custom", message: "章内节标识与题目标识分别不得重复" });
    if (questions.some((q) => !ids.has(q.section)) || sections.some((s) => !used.has(s.id)))
      ctx.addIssue({ code: "custom", message: "每道题须指向本章小节，每节须有练习" });
  });
export type Chapter = z.infer<typeof chapterSchema>;
