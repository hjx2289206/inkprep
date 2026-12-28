import { test, expect, login, newDevice, button, click, write, lasso, clock, monday } from "./study";

test("独立笔记，负坐标平移、缩放及跨端恢复", { tag: "@cdp" }, async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "资料库");
  await p.getByPlaceholder("选择或填写笔记本名称").fill("数学");
  await p.getByPlaceholder("页标题").fill("极限小结");
  await click(p, "新建画布");
  await click(p, "移动");
  const b = (await p.locator(".surface").boundingBox())!;
  await p.mouse.move(b.x + 30, b.y + 20);
  await p.mouse.down();
  await p.mouse.move(b.x + 220, b.y + 200);
  await p.mouse.up();
  await click(p, "笔");
  await write(p, "画布");
  const d = await p.locator(".surface path").getAttribute("d");
  expect(d).toMatch(/^M-/);
  await click(p, "放大");
  await click(p, "返回");
  const phone = await newDevice(browser, true);
  await login(phone, email, false);
  await click(phone, "学习");
  await click(phone, "资料库与笔记");
  await click(phone, "极限小结");
  const stroke = phone.locator(".surface path");
  await expect(stroke).toHaveAttribute("d", d!);
  await expect(stroke).toBeInViewport();
  await expect(button(phone, "清空")).toHaveCount(0);
  const box = (await phone.locator(".surface").boundingBox())!;
  const touch = await phone.context().newCDPSession(phone);
  const points = (d: number) => [0, 1].map((i) => ({ id: i, x: box.x + 120 + (i ? d : -d), y: box.y + 120 }));
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(40) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(80) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(phone.locator(".tools")).toContainText("200%");
  await click(phone, "回到原点");
  await expect(stroke).not.toBeInViewport();
  await click(phone, "显示全部");
  await expect(stroke).toBeInViewport();
  await expect(stroke).toHaveAttribute("d", d!);
  await phone.close();
});

test("断网扩展与公式在清空冲突后单独保留", async ({ page: p, browser }) => {
  const email = await login(p);
  await p.setViewportSize({ width: 820, height: 1180 });
  await click(p, "开始练习");
  await write(p);
  await expect(p.getByText("已保存")).toBeVisible();
  const other = await newDevice(browser);
  await login(other, email, false);
  await click(other, "继续练习");
  await expect(other.locator(".surface path")).toHaveCount(1);
  await p.context().setOffline(true);
  await click(p, "增加空白");
  await write(p, "草稿纸", 750);
  await click(p, "插入公式");
  await p.getByLabel("LaTeX 公式").fill("x^2");
  await click(p, "放到画布");
  const formula = p.locator(".block .katex");
  await formula.scrollIntoViewIfNeeded();
  const b = (await formula.boundingBox())!;
  await p.mouse.move(b.x + 5, b.y + 6);
  await p.mouse.down();
  await p.mouse.move(b.x + 108, b.y + 135, { steps: 10 });
  await p.mouse.up();
  expect((await formula.boundingBox())!.x).toBeGreaterThan(b.x + 98);
  const transform = await p.locator(".block").evaluate((el) => el.style.transform);
  await expect(p.getByText("草稿已暂存本机")).toBeVisible();
  await click(other, "清空");
  await expect(other.getByText("已保存")).toBeVisible();
  await p.context().setOffline(false);
  await click(p, "冲突副本 1");
  await expect(p.locator("svg[aria-label=草稿纸]")).toHaveAttribute("viewBox", "0 0 720 900");
  await expect(p.locator(".surface path")).toHaveCount(2);
  await expect(p.locator(".block .katex")).toHaveCount(1);
  await expect.poll(() => p.locator(".block").evaluate((el) => el.style.transform)).toBe(transform);
  await click(p, "当前稿");
  await expect(p.locator(".surface path")).toHaveCount(0);
  await expect(p.locator(".block")).toHaveCount(0);
  await other.close();
});

test("连续书写按题保存，三种扩展保持原坐标与下题批注", async ({ page: p }) => {
  await p.setViewportSize({ width: 820, height: 1180 });
  await login(p);
  await click(p, "开始练习");
  await click(p, "连续书写");
  const next = p.getByRole("article", { name: "第 2 题" });
  await expect(next.getByText("选择极限值")).toBeVisible();
  await next.getByText("在这里写").click();
  await write(p, "题面批注", 56);
  const mark = next.locator(".surface path");
  const path = await mark.getAttribute("d");
  const y = () => next.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const baseline = await y();
  const first = p.locator("article").first();
  const paper = first.locator("svg[aria-label=草稿纸]");
  const H = async () => Number((await paper.getAttribute("viewBox"))?.split(" ").at(-1));
  const grip = first.getByLabel("调整留白");
  await expect(first.locator(".extend")).toHaveCSS("border-top-style", "none");
  await expect(grip).toBeEmpty();
  const bottom = async () => {
    await grip.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const b = (await paper.boundingBox())!;
    await p.mouse.move(b.x + 60, b.y + b.height - 15);
    await p.mouse.down();
    await p.mouse.move(b.x + 108, b.y + b.height + 80, { steps: 12 });
    await p.mouse.up();
  };
  await bottom();
  await expect.poll(H).toBe(900);
  const firstPath = await paper.locator("path").first().getAttribute("d");
  expect(await y()).toBeGreaterThan(baseline + 275);
  await first.getByLabel("自动扩展").uncheck();
  await bottom();
  expect(await H()).toBe(900);
  expect(await paper.locator("path").last().getAttribute("d")).toContain("915");
  await expect(next.locator('svg[aria-label="第 2 题演算区"] path')).toHaveCount(0);
  await first.getByText("增加空白").click();
  await expect.poll(H).toBe(1200);
  await grip.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const b = (await grip.boundingBox())!;
  await p.mouse.move(b.x + 40, b.y + 14);
  await p.mouse.down();
  await p.mouse.move(b.x + 40, b.y + 164, { steps: 9 });
  await p.mouse.up();
  expect(await H()).toBeGreaterThan(1330);
  expect(await y()).toBeGreaterThan(baseline + 700);
  await expect(mark).toHaveAttribute("d", path!);
  await click(p, "撤销");
  await expect.poll(H).toBe(1200);
  await p.setViewportSize({ width: 1180, height: 820 });
  await expect(paper.locator("path").first()).toHaveAttribute("d", firstPath!);
  await expect(mark).toHaveAttribute("d", path!);
  const [sx, sy] = await paper.evaluate((svg) => {
    const t = (svg as SVGSVGElement).getScreenCTM()!;
    return [t.a, t.d];
  });
  expect(sx).toBeCloseTo(sy, 4);
  await next.getByText("进入本题").click();
  await expect(p.locator("svg[aria-label=题面] path")).toHaveAttribute("d", path!);
  await expect(p.locator("svg[aria-label=草稿纸] path")).toHaveCount(0);
  await click(p, "上一题");
  await expect.poll(H).toBe(1200);
  await expect(mark).toHaveAttribute("d", path!);
  await expect(paper.locator("path")).toHaveCount(2);
});

test("先建空本、加页和摘录，清空原题保留副本，独立复测隐藏关联页", async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "资料库");
  await click(p, "新建笔记本");
  await p.getByPlaceholder("笔记本名称", { exact: true }).fill("函数笔记");
  await click(p, "创建笔记本");
  await expect(p.getByText("还没有笔记页。")).toBeVisible();
  await p.getByPlaceholder("页标题").fill("第一周");
  await click(p, "新建画布");
  await write(p, "画布");
  await click(p, "加一页");
  await p.getByPlaceholder("页标题").fill("第二周");
  await click(p, "新建画布");
  await expect(p.locator(".surface path")).toHaveCount(0);
  await p.getByLabel("切换笔记页").selectOption({ index: 0 });
  await expect(p.locator(".surface path")).toHaveCount(1);
  await click(p, "今日");
  await click(p, "开始练习");
  await write(p);
  await write(p, "草稿纸", 220);
  await lasso(p, "草稿纸");
  const original = await p.locator(".surface path").first().getAttribute("d");
  await click(p, "摘录到笔记");
  await p.getByLabel("笔记本", { exact: true }).fill("函数笔记");
  await p.getByLabel("页标题", { exact: true }).fill("我的演算");
  await click(p, "保存摘录");
  await expect(button(p, "回到原题")).toBeVisible();
  await expect(p.locator(".surface path")).toHaveCount(1);
  await expect(p.locator(".surface path")).toHaveAttribute("d", original!);
  await click(p, "回到原题");
  await expect(p.locator(".surface path")).toHaveCount(2);
  await click(p, "清空");
  await click(p, "结束本题，看解法");
  await expect(p.getByText("一起看解法", { exact: true })).toBeVisible();
  const other = await newDevice(browser);
  await login(other, email, false);
  await click(other, "资料库");
  other.once("dialog", (d) => d.accept());
  await other.getByText("我的演算", { exact: false }).click();
  await expect(other.locator(".surface path")).toHaveAttribute("d", original!);
  await clock(p, monday + 86400000);
  await click(p, "返回");
  await click(p, "开始复测");
  await expect(p.locator(".crumb")).toContainText("独立复测");
  await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(other.getByText("我的演算", { exact: false })).toHaveCount(0);
  await click(other, "第一周");
  await expect(other.locator(".surface path")).toHaveCount(1);
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "答对了" })).toBeVisible();
  await click(other, "返回");
  await other.getByText("我的演算", { exact: false }).click();
  await expect(other.locator(".surface path")).toHaveAttribute("d", original!);
  await other.close();
});

test("异端清空会结束旧撤销链，正在写的一笔仍按原版本另存", async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "开始练习");
  await write(p);
  await expect(p.getByText("已保存")).toBeVisible();
  await expect(button(p, "撤销")).toBeEnabled();
  const other = await newDevice(browser);
  await login(other, email, false);
  await click(other, "继续练习");
  async function clearAndSync() {
    await click(other, "清空");
    await expect(other.getByText("已保存")).toBeVisible();
    const tick = p.waitForResponse("**/api/today");
    await p.evaluate(() => window.dispatchEvent(new Event("online")));
    await tick;
  }
  await clearAndSync();
  await expect(p.locator(".surface path")).toHaveCount(0);
  await expect(button(p, "撤销")).toBeDisabled();
  const ink = p.locator("svg[aria-label=草稿纸]");
  await ink.scrollIntoViewIfNeeded();
  const { x, y } = (await ink.boundingBox())!;
  await p.mouse.move(x + 75, y + 130);
  await p.mouse.down();
  await p.mouse.move(x + 110, y + 180, { steps: 4 });
  await expect(ink.locator("path")).toHaveCount(1);
  await clearAndSync();
  await p.mouse.move(x + 160, y + 130, { steps: 4 });
  await p.mouse.up();
  await expect(button(p, "冲突副本 1")).toBeVisible();
  await expect(button(p, "撤销")).toBeDisabled();
  await expect(ink.locator("path")).toHaveCount(0);
  await click(p, "冲突副本 1");
  await expect(ink.locator("path")).toHaveCount(1);
  await expect(ink.locator("path")).toHaveAttribute("d", /L.*L.*L.*L.*L.*L/);
  await click(p, "当前稿");
  await write(p);
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "答对了" })).toBeVisible();
  await expect(button(p, "撤销")).toBeDisabled();
  await other.close();
});

test("触控笔优先于手掌，画圆扩展旋转后保持比例，移动工具滚纸", { tag: "@cdp" }, async ({ page: p }) => {
  await p.setViewportSize({ width: 820, height: 1180 });
  await login(p);
  await click(p, "开始练习");
  const svg = p.locator("svg[aria-label=草稿纸]");
  await svg.scrollIntoViewIfNeeded();
  const { x, y } = (await svg.boundingBox())!;
  const input = await p.context().newCDPSession(p);
  const finger = (type: "touchStart" | "touchMove" | "touchEnd", dy = 0) =>
    input.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: x + 300, y: y + 340 + dy, id: 2 }],
    });
  const pen = (type: "mousePressed" | "mouseMoved" | "mouseReleased", t: number) =>
    input.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      force: 0.45,
      x: x + 195 + 65 * Math.cos(t),
      y: y + 202 + 65 * Math.sin(t),
    });
  await finger("touchStart");
  await finger("touchEnd");
  await expect(svg.locator("path")).toHaveCount(0);
  await finger("touchStart");
  await pen("mousePressed", 0);
  for (let i = 1; i <= 32; i++) {
    if (i === 4) await finger("touchMove", 23);
    if (i === 8) await finger("touchEnd");
    await pen("mouseMoved", (2 * Math.PI * i) / 32);
  }
  await pen("mouseReleased", 0);
  const circle = svg.locator("path");
  await expect(circle).toHaveCount(1);
  const d = await circle.getAttribute("d");
  const diameter = await circle.evaluate((node) => {
    const path = node as SVGPathElement,
      box = path.getBBox(),
      m = path.getScreenCTM()!;
    return [box.width * m.a, box.height * m.d];
  });
  for (const size of diameter) expect(size).toBeCloseTo(130, 0);
  await finger("touchStart");
  await finger("touchEnd");
  await expect(circle).toHaveCount(1);
  await click(p, "增加空白");
  await click(p, "增加空白");
  await expect(svg).toHaveAttribute("viewBox", "0 0 720 1200");
  await p.setViewportSize({ width: 1180, height: 820 });
  await expect(circle).toHaveAttribute("d", d!);
  await expect
    .poll(async () => {
      const box = (await circle.boundingBox())!;
      return box.width / box.height;
    })
    .toBeCloseTo(1, 3);
  await click(p, "移动");
  await svg.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const before = await p.evaluate(() => scrollY);
  const b = (await svg.boundingBox())!;
  await p.mouse.move(b.x + 180, 350);
  await p.mouse.down();
  await p.mouse.move(b.x + 180, 200, { steps: 4 });
  await p.mouse.up();
  expect(await p.evaluate(() => scrollY)).toBeGreaterThan(before + 140);
  await click(p, "题面批注");
  await expect(p.getByLabel("仅用笔")).toHaveCount(0);
  await click(p, "返回");
  await click(p, "继续练习");
  await expect(circle).toHaveAttribute("d", d!);
});

test("横屏题面留出书写空间，题面批注与分母一起缩放", async ({ page: p }) => {
  await p.setViewportSize({ width: 960, height: 700 });
  await login(p);
  await click(p, "开始练习");
  await click(p, "下一题");
  await expect(p.getByRole("heading", { name: "选择极限值" })).toBeVisible();
  const ink = p.locator("svg[aria-label=草稿纸]");
  const room = async () => (await p.locator(".submit").boundingBox())!.y - (await ink.boundingBox())!.y;
  await expect.poll(room).toBeGreaterThan(200);
  await click(p, "题面批注");
  const denominator = p.locator(".prompt .katex-html .mfrac .vlist > span").first();
  const center = async () => {
    const b = (await denominator.boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2] as const;
  };
  await p.mouse.click(...(await center()));
  const dot = p.locator("svg[aria-label=题面] path");
  const distance = async () => {
    const [x, y] = await center();
    const b = (await dot.boundingBox())!;
    return Math.hypot(b.x + b.width / 2 - x, b.y + b.height / 2 - y);
  };
  await expect.poll(distance).toBeLessThan(2);
  for (const [width, height] of [
    [1440, 900],
    [820, 1180],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await expect.poll(distance).toBeLessThan(2);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("长稿底部圈选后原地录入与移动，撤销保留未选笔迹", async ({ page: p }) => {
  await p.setViewportSize({ width: 820, height: 980 });
  await login(p);
  await click(p, "开始练习");
  await write(p);
  for (let i = 0; i < 7; i++) await click(p, "增加空白");
  const surface = p.locator("svg[aria-label=草稿纸]");
  await surface.evaluate((el) => el.scrollIntoView({ block: "end" }));
  const { x } = (await surface.boundingBox())!;
  await p.mouse.move(x + 50, 475);
  await p.mouse.down();
  await p.mouse.move(x + 96, 489, { steps: 4 });
  await p.mouse.up();
  const strokes = surface.locator("path");
  await expect(strokes).toHaveCount(2);
  const first = await strokes.first().getAttribute("d");
  await click(p, "圈选");
  await p.mouse.move(x + 29, 450);
  await p.mouse.down();
  for (const [dx, y] of [
    [115, 450],
    [115, 515],
    [29, 515],
    [29, 450],
  ])
    await p.mouse.move(x + dx, y, { steps: 4 });
  await p.mouse.up();
  await expect(p.getByText("已圈选 1 笔")).toBeInViewport();
  await expect(button(p, "转换")).toHaveCount(0);
  await click(p, "插入公式");
  const field = p.getByLabel("LaTeX 公式");
  await expect(field).toBeFocused();
  await field.fill("x^{");
  await expect(button(p, "放到画布")).toBeDisabled();
  await field.fill("x^2");
  await click(p, "放到画布");
  const formula = p.locator(".block .katex");
  await expect(formula).toBeInViewport();
  const b = (await formula.boundingBox())!;
  await p.mouse.move(b.x + 4, b.y + 4);
  await p.mouse.down();
  await p.mouse.move(b.x + 104, b.y + 44, { steps: 8 });
  await p.mouse.up();
  expect((await formula.boundingBox())!.x).toBeGreaterThan(b.x + 90);
  await click(p, "撤销");
  await expect.poll(async () => (await formula.boundingBox())!.x).toBeCloseTo(b.x, 0);
  await click(p, "撤销");
  await expect(formula).toHaveCount(0);
  await expect(strokes.first()).toHaveAttribute("d", first!);
  await expect(strokes).toHaveCount(2);
});

test("连续书写时模拟在前面插入例题，重新进题后批注仍跟着原题", async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await click(p, "连续书写");
  const row = (index: number) => p.getByRole("article", { name: "第 " + index + " 题" });
  await row(2).getByText("在这里写").click();
  await write(p, "题面批注", 65);
  const before = await row(2).locator(".surface path").getAttribute("d");
  await expect(p.getByText("已保存")).toBeVisible();
  // 只模拟课表元数据变化，批注仍从真实隔离库读取，不向新题写入。
  await p.route(/\/api\/(today|study)/, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    const items = data.overview.items;
    items.splice(1, 0, { ...items[0], id: "inserted.demo", title: "新增例题" });
    await route.fulfill({ response, json: data });
  });
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(row(2)).toContainText("新增例题");
  await expect(row(2).locator(".surface path")).toHaveCount(0);
  await expect(row(3)).toContainText("选择极限值");
  await expect(row(3).locator(".surface path")).toHaveAttribute("d", before!);
  await row(3).getByText("进入本题").click();
  await expect(p.locator(".questionRow")).toContainText("第 3 题");
  await expect(p.locator("svg[aria-label=题面] path")).toHaveAttribute("d", before!);
});

test("点 B 后圈 C 不会改选，跨端对齐，复测从空白选项开始", async ({ page: p, browser }) => {
  const email = await login(p);
  await p.setViewportSize({ width: 960, height: 700 });
  await click(p, "开始练习");
  await click(p, "下一题");
  await click(p, "B 2");
  await click(p, "题面批注");
  const cell = p.locator(".choices button").nth(2);
  await expect(cell).toBeDisabled();
  const b = (await cell.boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await p.mouse.move(x + 42, y);
  await p.mouse.down();
  for (let i = 1; i <= 24; i++)
    await p.mouse.move(x + 42 * Math.cos((i * Math.PI) / 12), y + 22 * Math.sin((i * Math.PI) / 12));
  await p.mouse.up();
  const path = p.locator("svg[aria-label=题面] path");
  const d = await path.getAttribute("d");
  await click(p, "完成批注");
  await expect(p.locator(".choices .selected")).toContainText("B");
  await expect(p.getByText("已保存")).toBeVisible();
  const phone = await newDevice(browser, true);
  await login(phone, email, false);
  await click(phone, "继续练习");
  const restored = phone.locator("svg[aria-label=题面] path");
  await expect(restored).toHaveAttribute("d", d!);
  await expect(phone.locator(".choices .selected")).toContainText("B");
  const circle = (await restored.boundingBox())!;
  const target = (await phone.locator(".choices button").nth(2).boundingBox())!;
  expect(Math.abs(circle.x + circle.width / 2 - target.x - target.width / 2)).toBeLessThan(2);
  expect(Math.abs(circle.y + circle.height / 2 - target.y - target.height / 2)).toBeLessThan(2);
  await phone.screenshot({ path: "test-results/choice.png" });
  await click(phone, "提交本题");
  await expect(phone.getByRole("heading", { name: "再想一想" })).toBeVisible();
  await clock(p, monday + 86400000);
  await click(phone, "关闭辅导");
  await click(phone, "返回");
  await click(phone, "开始复测");
  await expect(phone.locator(".crumb")).toContainText("独立复测");
  await expect(phone.locator(".choices .selected")).toHaveCount(0);
  await expect(restored).toHaveCount(0);
  await click(phone, "C 4");
  await click(phone, "提交本题");
  await expect(phone.getByRole("heading", { name: "答对了" })).toBeVisible();
  await phone.close();
});

test("在纸内拖动选区、复制和移除，未选笔迹与公式保持原位", async ({ page: p, browser }) => {
  await p.setViewportSize({ width: 820, height: 1180 });
  const email = await login(p);
  await click(p, "开始练习");
  await write(p);
  await write(p, "草稿纸", 240);
  await click(p, "插入公式");
  await p.getByLabel("LaTeX 公式").fill("a+b");
  await click(p, "放到画布");
  const formula = await p.locator(".block").evaluate((el) => el.style.transform);
  await lasso(p, "草稿纸");
  const path = p.locator("svg[aria-label=草稿纸] path");
  const first = await path.first().getAttribute("d");
  const second = await path.last().getAttribute("d");
  const box = (await p.locator("svg.surface rect").boundingBox())!;
  await p.mouse.move(box.x + 15, box.y + 15);
  await p.mouse.down();
  await p.mouse.move(box.x + 165, box.y + 135, { steps: 12 });
  await p.mouse.up();
  const moved = await path.first().getAttribute("d");
  expect(moved).not.toBe(first);
  await expect(path.last()).toHaveAttribute("d", second!);
  await click(p, "复制选区");
  await expect(path).toHaveCount(3);
  const copy = await path.last().getAttribute("d");
  expect(copy).not.toBe(moved);
  await click(p, "移除选区");
  await expect(path).toHaveCount(2);
  await click(p, "撤销");
  await expect(path).toHaveCount(3);
  await expect(p.getByText("已保存")).toBeVisible();
  const other = await newDevice(browser);
  await other.setViewportSize({ width: 820, height: 1180 });
  await login(other, email, false);
  await click(other, "继续练习");
  const lines = other.locator("svg[aria-label=草稿纸] path");
  await expect(lines).toHaveCount(3);
  expect(await lines.evaluateAll((paths) => paths.map((l) => l.getAttribute("d")))).toEqual([
    moved,
    second,
    copy,
  ]);
  await expect.poll(() => other.locator(".block").evaluate((el) => el.style.transform)).toBe(formula);
  await expect(other.getByText("已圈选 1 笔")).toBeVisible();
  await other.close();
});

test("边写边碰到公式不移位，清空不留下旧编辑框", { tag: "@cdp" }, async ({ page: p }) => {
  await p.setViewportSize({ width: 820, height: 1180 });
  await login(p);
  await click(p, "开始练习");
  await click(p, "插入公式");
  await p.getByLabel("LaTeX 公式").fill("x^2");
  await click(p, "放到画布");
  const surface = p.locator("svg[aria-label=草稿纸]");
  await surface.scrollIntoViewIfNeeded();
  const { x, y } = (await surface.boundingBox())!;
  const formula = p.locator(".block .katex");
  const origin = (await formula.boundingBox())!;
  const input = await p.context().newCDPSession(p);
  const pen = (type: "mousePressed" | "mouseMoved" | "mouseReleased", shift = 0) =>
    input.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      x: x + 80 + shift,
      y: y + 65 + shift / 3,
    });
  await pen("mousePressed");
  await pen("mouseMoved", 30);
  for (const type of ["touchStart", "touchMove", "touchEnd"] as const) {
    await input.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [{ id: 2, x: origin.x + (type === "touchMove" ? 58 : 4), y: origin.y + 4 }],
    });
  }
  await pen("mouseMoved", 90);
  await pen("mouseReleased", 90);
  expect((await formula.boundingBox())!.x).toBeCloseTo(origin.x, 0);
  const stroke = surface.locator("path");
  await expect(stroke).toHaveCount(1);
  expect((await stroke.boundingBox())!.width).toBeGreaterThan(85);
  await click(p, "撤销");
  await expect(stroke).toHaveCount(0);
  await expect(formula).toBeVisible();
  await click(p, "编辑内容");
  await p.getByLabel("LaTeX 公式").fill("x^3");
  await click(p, "清空");
  await expect(p.getByLabel("LaTeX 公式")).toHaveCount(0);
  await expect(formula).toHaveCount(0);
  await click(p, "撤销");
  await expect(formula.locator("annotation")).toHaveText("x^2");
});

test("书页双指缩放锚定纸面，缩放前后落笔重合", { tag: "@cdp" }, async ({ page: p }) => {
  await p.setViewportSize({ width: 900, height: 1300 });
  await login(p);
  await click(p, "开始学习");
  await click(p, "练习");
  const paper = p.locator(".reader .frame").first();
  const paths = paper.locator("svg.surface path");
  const box = (await paper.boundingBox())!;
  expect(box.width).toBe(840);
  const x = box.x + 420,
    y = box.y + 225;
  const stroke = async () => {
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 30, y + 12);
    await p.mouse.up();
  };
  await stroke();
  await expect(paths).toHaveCount(1);
  const d = await paths.getAttribute("d");
  const touch = await p.context().newCDPSession(p);
  const points = (r: number) => [0, 1].map((id) => ({ id, x: x + (id ? r : -r), y }));
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points(50) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points(100) });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(button(p, "恢复默认缩放")).toHaveText("200%");
  await expect(paths).toHaveAttribute("d", d!);
  await expect(paper).toHaveCSS("width", "1680px");
  await stroke();
  await expect(paths).toHaveCount(2);
  await click(p, "恢复默认缩放");
  const a = (await paths.first().boundingBox())!,
    b = (await paths.last().boundingBox())!;
  expect(Math.abs(a.x - b.x)).toBeLessThan(2);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  const widths = await paths.evaluateAll((lines) =>
    lines.map((line) => (line as SVGPathElement).getBBox().width),
  );
  expect(widths[1]).toBeCloseTo(widths[0] / 2, 0);
});
