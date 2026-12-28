import { test, expect, login, newDevice, button, click, write, lasso } from "./study";

test("直接交手写原稿，回看保留形状和墨色，全程不请求模型", async ({ page: p }) => {
  const calls: string[] = [];
  p.on("request", (r) => {
    if (/\/api\/(grants|model)/.test(r.url())) calls.push(r.url());
  });
  await login(p);
  await click(p, "课程");
  await p.getByText("第 3 题", { exact: false }).click();
  await write(p, "解答");
  const line = p.locator("svg[aria-label=解答] path");
  const original = await line.evaluate((el) =>
    ["d", "stroke", "stroke-width"].map((k) => el.getAttribute(k)),
  );
  await lasso(p, "解答");
  await expect(button(p, "转换")).toHaveCount(0);
  await click(p, "检查这一步");
  await expect(p.getByLabel("选区预览")).toBeVisible();
  await expect(button(p, "识别这一步")).toHaveCount(0);
  await click(p, "取消核对");
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "已交卷" })).toBeVisible();
  await click(p, "交卷原稿");
  await expect(p.getByText("圈选原稿上的步骤进行复核")).toBeVisible();
  await expect(line).toHaveCount(1);
  expect(await line.evaluate((el) => ["d", "stroke", "stroke-width"].map((k) => el.getAttribute(k)))).toEqual(
    original,
  );
  await expect(p.locator(".block")).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("提交前只给分步提示，交卷后才可向文字导师发问（模拟）", async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await click(p, "辅导");
  await expect(button(p, "提问")).toHaveCount(0);
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await p.getByPlaceholder("继续问这一步…").fill("为什么可以约去 x？");
  await click(p, "提问");
  await click(p, "确认发送");
  await expect(p.getByText("这是测试用的讲解。")).toBeVisible();
});

test("仅授权手动输入的文字核对，核对后继续本轮练习（模拟）", async ({ page: p }) => {
  await login(p);
  await click(p, "课程");
  await p.getByText("第 3 题", { exact: false }).click();
  await write(p, "解答");
  await lasso(p, "解答");
  await click(p, "检查这一步");
  await expect(button(p, "识别这一步")).toHaveCount(0);
  const text = p.getByPlaceholder("输入推导步骤");
  await expect(text).toHaveValue("");
  await text.fill("sin(3x)/(3x) → 1");
  await click(p, "确认并请 AI 核对");
  const d = p.getByRole("dialog");
  await expect(d.getByText("sin(3x)/(3x) → 1")).toBeVisible();
  await expect(d.locator(".preview")).toHaveCount(0);
  await d.getByText("本轮练习", { exact: true }).click();
  await click(p, "确认发送");
  await expect(p.getByText("核对过步骤", { exact: true })).toBeVisible();
  await click(p, "检查这一步");
  await text.fill("sin(3x)~3x");
  await click(p, "确认并请 AI 核对");
  await expect(p.getByText("提交前 · AI 核对意见")).toHaveCount(2);
  await expect(d).toHaveCount(0);
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "已交卷" })).toBeVisible();
  await expect(button(p, "撤回授权")).toHaveCount(0);
});

test("首屏、前端包和提示响应都不包含未领取提示或参考解法", async ({ page: p }) => {
  const responses: string[] = [];
  p.on("response", async (response) => {
    if (
      response.status() === 200 &&
      ["script", "fetch", "document"].includes(response.request().resourceType())
    )
      responses.push(await response.text());
  });
  await login(p);
  await click(p, "开始练习");
  await click(p, "辅导");
  const text = () => responses.join("\n");
  expect(text()).not.toContain("先想办法消去分子里的根号");
  expect(text()).not.toContain("用平方差公式");
  expect(text()).not.toContain("分母不能为零");
  expect(text()).not.toContain("分母趋近于");
  await click(p, "看提示");
  await expect(p.getByText("提示 1 / 3")).toBeVisible();
  await expect(p.locator("aside .equation .katex")).toHaveCount(1);
  expect(text()).not.toContain("用平方差公式");
  expect(text()).not.toContain("分母趋近于");
  await click(p, "再提示一步");
  await expect(p.getByText("提示 2 / 3")).toBeVisible();
  expect(text()).not.toContain("再看分母趋向哪个数");
  await click(p, "再提示一步");
  await expect(p.getByText("本题提示已看完")).toBeVisible();
  expect(text()).not.toContain("分母趋近于");
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await expect(p.getByText("因此极限是", { exact: false })).toBeVisible();
});

test("修改步骤文字后丢弃迟到意见，重开也不计核对（模拟）", async ({ page: p }) => {
  await login(p);
  await click(p, "课程");
  await p.getByText("第 3 题", { exact: false }).click();
  await write(p, "解答");
  await lasso(p, "解答");
  await click(p, "检查这一步");
  const field = p.getByPlaceholder("输入推导步骤");
  await field.fill("sin(3x)/(3x) → 1");
  let release!: () => void, ready!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  const returned = new Promise<void>((r) => (ready = r));
  let calls = 0,
    applied = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/model/confirm")) applied++;
  });
  await p.route("**/api/model", async (route) => {
    calls++;
    const response = await route.fetch();
    ready();
    await wait;
    await route.fulfill({ response });
  });
  await click(p, "确认并请 AI 核对");
  await click(p, "确认发送");
  await returned;
  const cancelled = p.waitForResponse(
    (r) => r.url().includes("/api/grants/") && r.request().method() === "DELETE",
  );
  await field.fill("sin(3x) ~ 3x");
  await cancelled;
  const completed = p.waitForResponse("**/api/model");
  release();
  await completed;
  await expect(field).toHaveValue("sin(3x) ~ 3x");
  await click(p, "返回");
  await p.getByText("第 3 题", { exact: false }).click();
  await click(p, "辅导");
  await expect(p.getByText("核对过步骤", { exact: true })).toHaveCount(0);
  await expect(p.getByText("提交前 · AI 核对意见")).toHaveCount(0);
  expect([calls, applied]).toEqual([1, 0]);
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "已交卷" })).toBeVisible();
});

test("直接插入中英文和公式，跨端保留换行与次序", async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "开始练习");
  await write(p);
  await write(p, "草稿纸", 240);
  await lasso(p, "草稿纸");
  const strokes = p.locator("svg[aria-label=草稿纸] path");
  const original = await strokes.evaluateAll((lines) => lines.map((l) => l.getAttribute("d")));
  await expect(button(p, "转换")).toHaveCount(0);
  await click(p, "插入文字");
  const first = "先化简\nSimplify first";
  const field = p.getByLabel("文字", { exact: true });
  await field.fill(first);
  await expect(field).toHaveValue(first);
  await click(p, "放到画布");
  await click(p, "插入公式");
  await p.getByLabel("LaTeX 公式").fill("a^2-b^2");
  await click(p, "放到画布");
  await click(p, "编辑内容");
  await field.fill(first + ".");
  await click(p, "放到画布");
  await click(p, "返回");
  const phone = await newDevice(browser, true);
  await login(phone, email, false);
  await click(phone, "继续练习");
  const blocks = phone.locator(".block");
  expect(await blocks.first().locator(":scope > span").textContent()).toBe(first + ".");
  await expect(blocks.nth(1).locator("annotation")).toHaveText("a^2-b^2");
  expect(
    await phone
      .locator("svg[aria-label=草稿纸] path")
      .evaluateAll((lines) => lines.map((l) => l.getAttribute("d"))),
  ).toEqual(original);
  await phone.close();
});

test("整章与数学基础样题的每步提示与交卷解法都有排版公式", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "体验样课");
  for (const [i, count] of [3, 2, 2, 1, 2, ...Array(11).fill(1)].entries()) {
    await click(p, "课程");
    const course = p.getByRole("region", { name: i === 15 ? "数学基础" : "高等数学" });
    await course.getByText("第 " + (i === 15 ? 1 : i + 1) + " 题", { exact: false }).click();
    await click(p, "辅导");
    for (let n = 1; n <= count; n++) {
      await click(p, n === 1 ? "看提示" : "再提示一步");
      await expect(p.getByText("提示 " + n + " / " + count)).toBeVisible();
      await expect(p.locator("aside > .equation .katex")).toBeVisible();
      await expect(p.locator("aside .katex-error")).toHaveCount(0);
    }
    await click(p, "关闭辅导");
    await click(p, "结束本题，看解法");
    await expect(p.getByRole("heading", { name: "一起看解法" })).toBeVisible();
    await expect(p.locator("aside > .equation .katex").first()).toBeVisible();
    await expect(p.locator("aside .katex-error")).toHaveCount(0);
    await expect(p.getByText("已记录不会做")).toHaveCount(0);
  }
});
