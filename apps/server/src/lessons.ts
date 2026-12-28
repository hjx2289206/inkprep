import type { Lesson } from "@inkprep/contracts";

const tex = String.raw;
export const lessons: Record<string, Lesson> = {
  函数在一点的极限: {
    title: "靠近一个点时，函数值往哪走？",
    idea: tex`沿着直线 $y=x+1$ 从两边靠近 $x=1$。在 $0.9$ 和 $1.1$ 处，函数值分别是 $1.9$ 和 $2.1$。再靠近一点，它们变成 $1.99$ 和 $2.01$。两边都在靠近 $2$。`,
    figure: "limit",
    rule: tex`极限看的是附近的变化。就算把 $f(1)$ 改成 $4$，只要其余的点不动，极限就不会变。如果左右两边趋向不同的数，双侧极限就不存在。`,
    example: tex`求 $\displaystyle\lim_{x\to0}\frac{\sqrt{9+x}-3}{x}$。`,
    steps: [
      tex`直接代入，分子、分母都变成 $0$。这还不能决定极限。我们需要找出分子里藏着的因子 $x$。`,
      tex`把减号变成加号，得到配对的因式。利用平方差，根号就消掉了。
$$(\sqrt{9+x}-3)(\sqrt{9+x}+3)=x$$`,
      tex`分母也要乘同一个因式。因为只看零附近的非零点，可以约去 $x$。
$$\frac{x}{x(\sqrt{9+x}+3)}=\frac{1}{\sqrt{9+x}+3}$$
现在分母趋近于 $6$，所以极限是 $\frac{1}{6}$。`,
    ],
    check: "能直接把零代进约分前的式子吗？",
    answer: tex`不能。原式在零处分母为零。约分后的式子在零附近与它相等，而且可以直接代入求极限。`,
  },
  代数式的极限: {
    title: "分母趋近于零时，先找共同因子",
    idea: tex`比较两个式子，先看能不能把分母中趋于零的因子完整地约去。加减号两边的单独一项不能直接约掉。`,
    rule: tex`平方差把两个平方的差变成乘积。
$$a^2-b^2=(a-b)(a+b)$$
在极限点以外，两式只要在附近相等，极限就相同。`,
    example: tex`求 $\displaystyle\lim_{x\to3}\frac{x^2-9}{x-3}$。`,
    steps: [
      tex`先把 $9$ 写成 $3^2$，再分解分子。
$$x^2-9=(x-3)(x+3)$$`,
      tex`当 $x\ne3$ 时，分子和分母可以同时除以 $x-3$。
$$\frac{(x-3)(x+3)}{x-3}=x+3$$`,
      tex`右边是连续函数。让 $x$ 趋近于 $3$，得到 $3+3=6$。`,
    ],
    check: "原式在 3 处没有定义，为什么还有极限？",
    answer: tex`只需考察 $3$ 附近的点。去掉 $x=3$ 这一点，图像就在直线 $y=x+3$ 上。`,
  },
  三角函数的极限: {
    title: "让正弦里的角和分母一致",
    idea: tex`用弧度量角。取 $t=0.1$，$\sin t$ 约为 $0.09983$。取 $t=0.01$，$\sin t$ 约为 $0.0099998$。小角度时，两者的比值越来越接近 $1$。`,
    rule: tex`第一个重要极限
$$\lim_{t\to0}\frac{\sin t}{t}=1$$
这里的 $t$ 可以是一整个式子，但它要趋于零，而且分母必须和正弦里的角相同。`,
    example: tex`求 $\displaystyle\lim_{x\to0}\frac{\sin(4x)}{2x}$。`,
    steps: [
      tex`把 $4x$ 看成一个整体，记作 $t$。原来的分母 $2x$ 就是 $t/2$。`,
      tex`除以 $t/2$ 相当于乘 $2/t$，于是
$$\frac{\sin t}{t/2}=2\cdot\frac{\sin t}{t}.$$`,
      tex`当 $t\to0$ 时，分式趋近于 $1$，所以极限是 $2$。`,
    ],
    check: "如果分母再乘 2，结果怎样变化？",
    answer: tex`结果减半。分母变成 $4x$，刚好与正弦里的角相同，极限为 $1$。`,
  },
  极限的定义: {
    title: "把“足够近”写成一个不等式",
    idea: tex`先指定函数值能偏离目标多远，记作 $\varepsilon$。再找一个输入范围 $\delta$，保证这整个范围里的函数值都满足要求。`,
    rule: tex`任意给定 $\varepsilon>0$，若都能找到 $\delta>0$，使得
$$0<|x-a|<\delta\implies |f(x)-L|<\varepsilon,$$
那么 $x$ 趋近于 $a$ 时，函数的极限就是 $L$。`,
    example: tex`用定义证明 $\displaystyle\lim_{x\to2}(3x-1)=5$。`,
    steps: [
      tex`把目标误差写成输入距离的倍数。
$$|(3x-1)-5|=3|x-2|$$`,
      tex`要让三倍的距离小于 $\varepsilon$，只需距离小于 $\varepsilon/3$。取 $\delta=\varepsilon/3$。`,
      tex`若 $0<|x-2|<\delta$，就有
$$3|x-2|<3\delta=\varepsilon.$$
对任意正的误差要求都能这样做，证明完成。`,
    ],
    check: tex`改取 $\delta=\varepsilon/6$ 还成立吗？`,
    answer: tex`成立。范围更小，误差小于 $\varepsilon/2$，自然也小于 $\varepsilon$。`,
  },
  分段函数的连续性: {
    title: "接缝在哪里？",
    idea: tex`函数的定义域决定了哪些输入有意义。分段函数在不同区间使用不同的表达式。要在分界点 $a$ 连续，先看 $f(a)$ 是否有定义，再比较两侧靠近时的值。`,
    rule: tex`在定义域的内点，连续等价于三个量相等。
$$\lim_{x\to a^-} f(x)=\lim_{x\to a^+} f(x)=f(a)$$
若两侧极限相等且有限，只差点上的取值，重新定义这个值就能补上缺口。`,
    example: tex`设 $x<2$ 时 $f(x)=x+1$，$x\ge2$ 时 $f(x)=kx-1$。求使函数连续的 $k$。`,
    steps: [
      tex`从左侧接近，使用第一段，得到左极限 $2+1=3$。`,
      tex`从右侧接近，使用第二段。右极限和函数值都等于 $2k-1$。`,
      tex`接上两段直线，只需让两个高度相等。
$$2k-1=3\implies k=2$$`,
    ],
    check: "两侧极限不同时，只改分界点的取值有用吗？",
    answer: "没有。单点的取值不会改变左右极限。",
  },
  数列的收敛: {
    title: "把越来越小的误差分离出来",
    idea: tex`数列的下标只取正整数。只要对每个正的容许误差，后面的项都能落在目标值附近且不再跑出去，数列就收敛到这个值。`,
    rule: tex`若 $b_n\le a_n\le c_n$ 从某项起成立，并且两边都趋于 $L$，夹在中间的数列也趋于 $L$。遇到振荡项，可以先找它的上下界。`,
    example: tex`求 $\displaystyle\lim_{n\to\infty}\frac{3n+\sin n}{2n+1}$。`,
    steps: [
      tex`同除以 $n$，将增长项与振荡项分离。
$$\frac{3n+\sin n}{2n+1}=\frac{3+\sin n/n}{2+1/n}$$`,
      tex`因为 $|\sin n|\le1$，所以 $|\sin n/n|\le1/n$。误差被压到零。`,
      tex`分母趋近 $2$，可以分别取极限，得到 $3/2$。`,
    ],
    check: "分子中有振荡项，数列就一定发散吗？",
    answer: "不一定。振荡的幅度趋近零时，这一项也趋近零。",
  },
  夹逼准则与取整: {
    title: "取整究竟丢掉了多少？",
    idea: tex`向下取整 $\lfloor u\rfloor$ 表示不超过 $u$ 的最大整数。比如 $\lfloor 3.8\rfloor=3$，$\lfloor-1.2\rfloor=-2$。取整会丢掉不足一个单位的量。`,
    rule: tex`先用两条简单的曲线夹住阶梯形的函数。
$$u-1<\lfloor u\rfloor\le u$$
若上下界趋向同一个数，中间的量也只能趋向这个数。这就是夹逼准则。`,
    example: tex`求 $\displaystyle\lim_{x\to0^+} x\left\lfloor\frac1x\right\rfloor$。`,
    steps: [
      tex`当 $x$ 从右边趋近零时，$1/x$ 越来越大。先保留取整造成的误差。
$$\frac1x-1<\left\lfloor\frac1x\right\rfloor\le\frac1x$$`,
      tex`因为 $x>0$，同乘 $x$ 后不等号方向不变。
$$1-x<x\left\lfloor\frac1x\right\rfloor\le1$$`,
      tex`上界始终为 $1$，下界也趋于 $1$。两边的差只有 $x$，所以原极限为 $1$。`,
    ],
    check: "从左侧靠近时会怎样？",
    answer: tex`此时 $x<0$，乘以 $x$ 要把不等号反向。两端仍然趋于 $1$。`,
  },
  章末综合: {
    title: "先辨认形式，再选择方法",
    idea: tex`先检查定义域与趋近方向。分母的极限非零时可直接用商的极限法则。遇到 $0/0$ 型，找出决定分子、分母变化快慢的因子。`,
    rule: tex`多项式优先分解，根式差尝试有理化，正弦项配出角与分母相同的比值。如果涉及分段或绝对值，分别核对左右极限。`,
    example: tex`求 $\displaystyle\lim_{x\to0}\frac{\sqrt{1+2x}-1}{\sin(3x)}$。`,
    steps: [
      tex`分子有理化后，原式变为
$$\frac{2x}{(\sqrt{1+2x}+1)\sin(3x)}$$`,
      tex`给正弦配出对应的角。把常数放在另一因式中。
$$\frac{3x}{\sin(3x)}\cdot\frac{2}{3(\sqrt{1+2x}+1)}$$`,
      tex`两个因式分别趋于 $1$ 和 $1/3$，所以极限为 $1/3$。`,
    ],
    check: "什么时候可以直接对分式上下分别取极限？",
    answer: "分子和分母各自有有限极限，且分母的极限不为零时。",
  },
  数列的极限: {
    title: "项数越来越大，数值趋向哪里？",
    idea: tex`数列 $1,\frac12,\frac13,\ldots$ 没有一项等于零，却能从某一项开始一直小于你指定的任何正数。这就是趋于零。`,
    rule: tex`遇到分子、分母都随 $n$ 增大的分式，可以同时除以分母的最高次幂，分清哪些项会消失。`,
    example: tex`求 $\displaystyle\lim_{n\to\infty}\frac{3n-2}{2n+1}$。`,
    steps: [
      tex`分母最高次为一次，分子、分母同除以 $n$。
$$\frac{3n-2}{2n+1}=\frac{3-2/n}{2+1/n}$$`,
      tex`当 $n$ 越来越大时，$2/n$ 和 $1/n$ 都趋近于零。`,
      tex`分母趋于非零常数 $2$，可以分别取极限，结果是 $\frac32$。`,
    ],
    check: tex`把分子的 $-2$ 改成 $+100$，极限会变吗？`,
    answer: tex`不会。$100/n$ 仍趋于零，改变的是前面若干项的大小。`,
  },
};
