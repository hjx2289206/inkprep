import type { Item, Draft, Hint } from "@inkprep/contracts";
export type Question = Item & {
  key?: string;
  steps: (Hint & { formula: string })[];
  solution: string;
};
const tex = String.raw;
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
  {
    id: "near.v1",
    course,
    chapter,
    topic: "函数在一点的极限",
    title: "当 x 趋近于 2 时，求函数的极限",
    formula: tex`f(x)=\begin{cases}3x-1,&x\ne 2,\\0,&x=2.\end{cases}`,
    kind: "integer",
    key: "5",
    steps: [{ text: "沿着两侧靠近时，用的是哪一行？", formula: tex`0<|x-2|\implies x\ne 2` }],
    solution: tex`去掉 $x=2$ 这一点，附近的值都在直线上。左右极限相同。
$$\lim_{x\to 2}f(x)=3\times2-1=5$$`,
  },
  {
    id: "rational.v1",
    course,
    chapter,
    topic: "函数在一点的极限",
    title: "求极限",
    formula: tex`\lim_{x\to 0}\frac{\sqrt{4+3x}-2}{x}`,
    kind: "fraction",
    key: "3/4",
    steps: [{ text: "先确定乘上共轭式后分子剩下多少。", formula: tex`(\sqrt{4+3x}-2)(\sqrt{4+3x}+2)=3x` }],
    solution: tex`分子、分母同乘共轭式并约去 $x$。分子中的系数 $3$ 要保留。
$$\lim_{x\to0}\frac{3}{\sqrt{4+3x}+2}=\frac34$$`,
  },
  {
    id: "reverse.v1",
    course,
    chapter,
    topic: "代数式的极限",
    title: "求极限，注意分母的符号",
    formula: tex`\lim_{x\to4}\frac{x^2-16}{4-x}`,
    kind: "integer",
    key: "-8",
    steps: [{ text: "把分母改写成和分子里的因子相同的顺序。", formula: tex`4-x=-(x-4)` }],
    solution: tex`当 $x\ne4$ 时，分子可以拆成两个一次因式。
$$\frac{(x-4)(x+4)}{-(x-4)}=-(x+4)\to -8$$`,
  },
  {
    id: "delta.v1",
    course,
    chapter,
    topic: "极限的定义",
    title: "若要求函数值的误差小于 0.12，求最大允许的 δ",
    formula: tex`0<|x-2|<\delta\implies|4x-8|<0.12`,
    kind: "fraction",
    key: "3/100",
    steps: [{ text: "误差是自变量距离的几倍？请用分数作答。", formula: tex`|4x-8|=4|x-2|` }],
    solution: tex`将误差上界除以 $4$。若再增大范围，取 $|x-2|=0.03$ 就会违反要求。
$$\delta_{\max}=\frac{0.12}{4}=\frac{3}{100}$$`,
  },
  {
    id: "join.v1",
    course,
    chapter,
    topic: "分段函数的连续性",
    title: "若函数在 x = 1 处连续，求 a",
    formula: tex`f(x)=\begin{cases}2x+3,&x<1,\\ax-2,&x\ge1.\end{cases}`,
    kind: "integer",
    key: "7",
    steps: [{ text: "左侧靠近时，函数值趋向多少？", formula: tex`\lim_{x\to1^-}f(x)=2+3` }],
    solution: tex`右极限与函数值均为 $a-2$。连续要求两侧极限等于该值。
$$a-2=5\implies a=7$$`,
  },
  {
    id: "hole.v1",
    course,
    chapter,
    topic: "分段函数的连续性",
    title: "在 x = 3 处补什么值才能让函数连续？",
    formula: tex`f(x)=\frac{x^2+x-12}{x-3}\quad(x\ne3)`,
    kind: "integer",
    key: "7",
    steps: [{ text: "把分子分解为两个一次因式。", formula: tex`x^2+x-12=(x-3)(x+4)` }],
    solution: tex`在 $3$ 附近除去 $3$ 后，函数与直线 $y=x+4$ 一致。
$$f(3)=\lim_{x\to3}(x+4)=7$$`,
  },
  {
    id: "highest.v1",
    course,
    chapter,
    topic: "数列的收敛",
    title: "求数列极限",
    formula: tex`\lim_{n\to\infty}\frac{5n^2+n-2}{3n^2+4}`,
    kind: "fraction",
    key: "5/3",
    steps: [{ text: "分子分母同除以分母的最高次幂。", formula: tex`\frac{5+1/n-2/n^2}{3+4/n^2}` }],
    solution: tex`含 $1/n$ 或 $1/n^2$ 的项均趋于零。
$$\lim_{n\to\infty}\frac{5+1/n-2/n^2}{3+4/n^2}=\frac53$$`,
  },
  {
    id: "bound.v1",
    course,
    chapter,
    topic: "数列的收敛",
    title: "求极限，考虑奇偶项的取值范围",
    formula: tex`\lim_{n\to\infty}\frac{2n+(-1)^n}{n}`,
    kind: "integer",
    key: "2",
    steps: [{ text: "将上下界都除以正数 n。", formula: tex`-1\le(-1)^n\le1` }],
    solution: tex`上下界的极限相同，由夹逼准则可得原极限为 $2$。
$$2-\frac1n\le 2+\frac{(-1)^n}{n}\le2+\frac1n$$`,
  },
  {
    id: "combine.v1",
    course,
    chapter,
    topic: "章末综合",
    title: "求极限",
    formula: tex`\lim_{x\to 0}\frac{\sin(2x)}{\sqrt{1+3x}-1}`,
    kind: "fraction",
    key: "4/3",
    steps: [{ text: "先有理化分母，保留正弦与角的比值。", formula: tex`(\sqrt{1+3x}-1)(\sqrt{1+3x}+1)=3x` }],
    solution: tex`分母有理化后拆成两部分。第一部分由重要极限可知趋于 $1$。
$$\frac{\sin(2x)}{2x}\cdot\frac{2(\sqrt{1+3x}+1)}{3}\to\frac43$$`,
  },
  {
    id: "patch.v1",
    course,
    chapter,
    topic: "章末综合",
    title: "使函数在原点连续，求 b",
    formula: tex`f(x)=\begin{cases}\frac{\sin(6x)}{3x},&x\ne0,\\b+3,&x=0.\end{cases}`,
    kind: "integer",
    key: "-1",
    steps: [{ text: "先求非零点趋近原点时的极限。", formula: tex`\frac{\sin(6x)}{3x}=2\frac{\sin(6x)}{6x}` }],
    solution: tex`两侧极限都为 $2$，令原点的函数值等于这个极限。
$$b+3=2\implies b=-1$$`,
  },
  {
    id: "floor.right.v1",
    course,
    chapter,
    topic: "夹逼准则与取整",
    title: "求右极限",
    formula: tex`\lim_{x\to 0^+} x\left\lfloor \frac{3}{2x}\right\rfloor`,
    kind: "fraction",
    key: "3/2",
    steps: [{ text: "把取整放回两个相距一个单位的数之间。", formula: tex`u-1<\lfloor u\rfloor\le u` }],
    solution: tex`当 $x>0$ 时，不等式各项同乘 $x$，方向不变。
$$\frac32-x<x\left\lfloor\frac{3}{2x}\right\rfloor\le\frac32$$
上下界都趋于 $3/2$，由夹逼准则得到极限 $3/2$。`,
  },
  {
    id: "floor.left.v1",
    course,
    chapter,
    topic: "夹逼准则与取整",
    title: "求左极限",
    formula: tex`\lim_{x\to 0^-} x\left\lfloor \frac{2}{x}\right\rfloor`,
    kind: "integer",
    key: "2",
    steps: [
      {
        text: "乘负数时，不等号方向会怎样变？",
        formula: tex`x<0,\quad \frac2x-1<\left\lfloor\frac2x\right\rfloor\le\frac2x`,
      },
    ],
    solution: tex`从左侧趋近，乘以负数 $x$ 交换上下界。
$$2\le x\left\lfloor\frac2x\right\rfloor<2-x$$
两端都趋于 $2$，所求极限为 $2$。`,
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
