import type { Item, Draft, Hint } from "@inkprep/contracts";
export type Question = Item & {
  key?: string;
  steps: (Hint & { formula: string })[];
  solution: string;
};
const course = "高等数学",
  chapter = "函数极限";
export const questions: Question[] = [
  {
    id: "root.v1",
    topic: "函数在一点的极限",
    course,
    chapter,
    title: "求下列极限",
    formula: String.raw`\lim_{x\to0}\frac{\sqrt{1+x}-1}{x}`,
    kind: "fraction",
    key: "1/2",
    steps: [
      {
        text: "分子和分母都趋近于零。先想办法消去分子里的根号。",
        formula: String.raw`\sqrt{1+x}-1\to0,\quad x\to0`,
      },
      { text: "用平方差公式。给分子配一个只差正负号的因式。", formula: String.raw`(a-b)(a+b)=a^2-b^2` },
      {
        text: "分子和分母同乘这个因式。约去公因子，再看分母趋向哪个数。",
        formula: String.raw`\frac{x}{x(\sqrt{1+x}+1)}`,
      },
    ],
    solution: String.raw`分子是两个数的差。分子分母同乘 $\sqrt{1+x}+1$，分子的根号就能消掉。
$$(\sqrt{1+x})^2-1^2=x$$
求极限时只看零附近、$x\ne0$ 的点，所以可以约去 $x$。
$$\frac{x}{x(\sqrt{1+x}+1)}=\frac{1}{\sqrt{1+x}+1}$$
分母趋近于 $2$，因此极限是 $\frac{1}{2}$。`,
  },
  {
    id: "factor.v1",
    topic: "代数式的极限",
    course,
    chapter,
    title: "选择极限值",
    formula: String.raw`\lim_{x\to2}\frac{x^2-4}{x-2}`,
    kind: "choice",
    options: ["0", "2", "4", "不存在"],
    key: "C",
    steps: [
      { text: "分子是两个平方的差，先分解因式。", formula: String.raw`a^2-b^2=(a-b)(a+b)` },
      {
        text: "在趋近的过程中，分母不为零。看看分子、分母里相同的因子。",
        formula: String.raw`\frac{(x-2)(x+2)}{x-2}`,
      },
    ],
    solution: String.raw`把分子写成平方差，再分解。
$$x^2-4=(x-2)(x+2)$$
当 $x\ne2$ 时，可以约去 $x-2$。
$$\frac{(x-2)(x+2)}{x-2}=x+2$$
当 $x\to2$ 时，$x+2\to4$，所以选 C。`,
  },
  {
    id: "sine.v1",
    topic: "三角函数的极限",
    course,
    chapter,
    title: "求极限并写出推导过程",
    formula: String.raw`\lim_{x\to0}\frac{\sin(3x)}{x}`,
    kind: "written",
    steps: [
      { text: "基本极限要求正弦里的角与分母相同。", formula: String.raw`\lim_{t\to0}\frac{\sin t}{t}=1` },
      {
        text: "把分母变成原来的三倍，前面还要乘多少才能保持等式成立？",
        formula: String.raw`\frac{\sin(3x)}{x}=\square\cdot\frac{\sin(3x)}{3x}`,
      },
    ],
    solution: String.raw`令 $t=3x$。当 $x\to0$ 时，$t\to0$。把分母换成 $t$ 后，原分母其实是 $t/3$。
$$\frac{\sin t}{t/3}=3\cdot\frac{\sin t}{t}$$
右边的分式趋近于 $1$，外面的倍数仍然保留。
$$3\cdot1=3$$`,
  },
  {
    id: "variant.v1",
    topic: "三角函数的极限",
    course,
    chapter,
    title: "求下列极限",
    formula: String.raw`\lim_{x\to0}\frac{\sin(5x)}{x}`,
    kind: "integer",
    key: "5",
    steps: [
      {
        text: "让分母和正弦里的角一致。换元后，原来的分母是多少？",
        formula: String.raw`t=5x,\quad x=\frac{t}{5}`,
      },
    ],
    solution: String.raw`分子分母同时乘 $5$，让正弦里的角与分母一致。
$$\frac{\sin(5x)}{x}=5\cdot\frac{\sin(5x)}{5x}$$
当 $5x\to0$ 时，右侧分式趋近于 $1$，所以极限为 $5$。`,
  },
  {
    id: "proof.v1",
    topic: "极限的定义",
    course,
    chapter,
    title: "用极限的定义证明",
    formula: String.raw`\lim_{x\to1}(2x+1)=3`,
    kind: "written",
    steps: [
      { text: "先写出函数值与目标值之间的距离，提取公因子。", formula: String.raw`|(2x+1)-3|=|2x-2|` },
      {
        text: "让这个距离小于给定的误差。自变量的距离要限制在多大范围内？",
        formula: String.raw`2|x-1|<\varepsilon`,
      },
    ],
    solution: String.raw`先算出函数值的误差等于自变量距离的两倍。
$$|(2x+1)-3|=2|x-1|$$
任取 $\varepsilon>0$，令 $\delta=\varepsilon/2$。当 $0<|x-1|<\delta$ 时，
$$2|x-1|<2\delta=\varepsilon.$$
这对任意正误差都成立，故所求极限为 $3$。`,
  },
  {
    id: "seq.v1",
    topic: "数列的极限",
    course: "数学基础",
    chapter: "数列极限",
    title: "求数列的极限",
    formula: String.raw`\lim_{n\to\infty}\frac{2n+1}{n+2}`,
    kind: "integer",
    key: "2",
    steps: [
      { text: "分子分母同时除以最高次项。哪些部分会越来越小？", formula: String.raw`\frac{2+1/n}{1+2/n}` },
    ],
    solution: String.raw`分子分母都除以 $n$，把随 $n$ 增大的部分化成常数。
$$\frac{2n+1}{n+2}=\frac{2+1/n}{1+2/n}$$
当 $n\to\infty$ 时，$1/n$ 和 $2/n$ 都趋于 $0$。分母趋于 $1$，极限为 $2$。`,
  },
];
export const items: Item[] = questions.map(
  ({ id, course, chapter, topic, title, formula, kind, options, steps }) => ({
    id,
    course,
    chapter,
    topic,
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
