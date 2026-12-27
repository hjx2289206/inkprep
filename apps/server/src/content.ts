import type { Item, Draft, Hint } from "@inkprep/contracts";
export type Question = Item & {
  key?: string;
  steps: (Hint | string)[];
  solutionFormula?: string;
  solution: string;
};
const course = "高等数学",
  chapter = "函数极限";
export const questions: Question[] = [
  {
    id: "root.v1",
    course,
    chapter,
    title: "求下列极限",
    formula: String.raw`\lim_{x\to0}\frac{\sqrt{1+x}-1}{x}`,
    kind: "fraction",
    key: "1/2",
    solutionFormula: String.raw`\frac{1}{\sqrt{1+x}+1}\;\longrightarrow\;\frac{1}{2}`,
    steps: [
      {
        text: "直接代入得到 0/0 型。先想办法消去分子里的根号。",
        formula: String.raw`\sqrt{1+x}-1\;\longrightarrow\; 0`,
      },
      {
        text: "用平方差公式。分子和分母同乘根号项与 1 的和。",
        formula: String.raw`(a-b)(a+b)=a^2-b^2`,
      },
      {
        text: "约去公因子 x，再看分母趋向哪个数。",
        formula: String.raw`\frac{x}{x(\sqrt{1+x}+1)}`,
      },
    ],
    solution:
      "分子分母同乘 √(1+x)+1。分子变成 x，约去 x 后得到 1/(√(1+x)+1)，极限是 1/2。",
  },
  {
    id: "factor.v1",
    course,
    chapter,
    title: "选择极限值",
    formula: String.raw`\lim_{x\to2}\frac{x^2-4}{x-2}`,
    kind: "choice",
    options: ["0", "2", "4", "不存在"],
    key: "C",
    solutionFormula: "(x-2)(x+2) / (x-2) = x+2",
    steps: ["先分解分子，再观察能约去的因子。", "当 x ≠ 2 时，可以约去 x−2。"],
    solution:
      "分子等于 (x−2)(x+2)。在 2 附近且 x ≠ 2 时，原式等于 x+2，极限为 4。",
  },
  {
    id: "sine.v1",
    course,
    chapter,
    title: "求极限并写出推导过程",
    formula: String.raw`\lim_{x\to0}\frac{\sin(3x)}{x}`,
    kind: "written",
    steps: [
      {
        text: "把正弦的自变量和分母写成相同的形式。",
        formula: String.raw`\lim_{t\to0}\frac{\sin t}{t}=1`,
      },
      {
        text: "把分母换成 3x 后，记得补偿这个倍数。",
        formula: String.raw`\frac{\sin(3x)}{x} = \square\cdot\frac{\sin(3x)}{3x}`,
      },
    ],
    solution:
      "令 t=3x，则原式为 3·sin(t)/t。由基本极限 sin(t)/t → 1，得到极限 3。也可用 sin(3x) 与 3x 的等价关系。",
  },
  {
    id: "variant.v1",
    course,
    chapter,
    title: "求下列极限",
    formula: String.raw`\lim_{x\to0}\frac{\sin(5x)}{x}`,
    kind: "integer",
    key: "5",
    steps: ["设 t=5x，把分子分母都写成 t 的式子。"],
    solution: "写成 5·sin(5x)/(5x)，由基本极限可得 5。",
  },
  {
    id: "proof.v1",
    course,
    chapter,
    title: "用极限的定义证明",
    formula: String.raw`\lim_{x\to1}(2x+1)=3`,
    kind: "written",
    steps: [
      "从 |2x+1−3| 开始整理。",
      {
        text: "把允许的误差与 |x−1| 联系起来。",
        formula: "2|x-1|<\\varepsilon",
      },
    ],
    solution:
      "任取 ε>0，令 δ=ε/2。当 0<|x−1|<δ 时，|2x+1−3|=2|x−1|<ε，故极限成立。",
  },
  {
    id: "seq.v1",
    course: "数学基础",
    chapter: "数列极限",
    title: "求数列的极限",
    formula: String.raw`\lim_{n\to\infty}\frac{2n+1}{n+2}`,
    kind: "integer",
    key: "2",
    steps: ["分子分母同时除以 n。"],
    solution: "化成 (2+1/n)/(1+2/n)，分子趋于 2，分母趋于 1，故极限为 2。",
  },
];
export const items: Item[] = questions.map(
  ({ id, course, chapter, title, formula, kind, options, steps }) => ({
    id,
    course,
    chapter,
    title,
    formula,
    kind,
    options,
    hintCount: steps.length,
  }),
);
export class Problem extends Error {
  constructor(
    message: string,
    public statusCode = 422,
  ) {
    super(message);
  }
}
export function question(id: string) {
  const q = questions.find((q) => q.id === id);
  if (!q) throw new Problem("找不到这道题", 404);
  return q;
}
export function grade(q: Question, d: Draft) {
  const value = d.answer.trim();
  if (q.kind === "written") {
    const readable = (s: string) => /[^\s\p{Cf}]/u.test(s);
    const onPage = ([x, y]: number[]) =>
      x >= 0 && x <= 720 && y >= 0 && y <= d.main.height + 15;
    const ink = d.main.strokes.some((line) => line.points.some(onPage));
    const blocks = d.main.objects.some(
      (b) => onPage([b.x, b.y]) && readable(b.value),
    );
    if (!readable(value) && !ink && !blocks)
      throw new Problem("请在作答区写下解答");
    return null;
  }
  if (q.kind === "choice") {
    if (!["A", "B", "C", "D"].includes(value))
      throw new Problem("请先选择答案");
    return value === q.key;
  }
  if (
    !/^[+-]?\d{1,30}(?:\/[+-]?\d{1,30})?$/.test(value) ||
    (q.kind === "integer" && value.includes("/"))
  )
    throw new Problem(
      q.kind === "integer" ? "请填写整数" : "请填写整数或分数，如 2/3",
    );
  const [a, b = 1n] = value.split("/").map(BigInt);
  if (!b) throw new Problem("分母不能为零");
  const [n, m = 1n] = q.key!.split("/").map(BigInt);
  return a * m === b * n;
}
