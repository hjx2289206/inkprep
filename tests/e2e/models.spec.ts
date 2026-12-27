import { test, expect, login, newDevice, button, click, write, lasso } from "./study";

test("手写转文字与公式，逐次或同页授权、撤销与重开（模拟）", async ({ page: p }) => {
  let count = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/model")) count++;
  });
  await login(p);
  await click(p, "开始练习");
  await write(p);
  await lasso(p, "草稿纸");
  await click(p, "转换");
  await click(p, "转换中英文");
  await expect(p.getByRole("dialog").getByLabel("选区预览")).toBeVisible();
  expect(count).toBe(0);
  await click(p, "确认发送");
  await expect(p.getByLabel("文字", { exact: true })).toHaveValue("极限 limit");
  await click(p, "放到画布");
  await click(p, "转换公式");
  await p.getByRole("dialog").getByText("本页有效", { exact: true }).click();
  await click(p, "确认发送");
  await expect(p.getByLabel("LaTeX 公式")).toHaveValue("x^2");
  await p.getByLabel("LaTeX 公式").fill("x^3");
  await click(p, "放到画布");
  await expect(p.locator(".block")).toHaveCount(2);
  await click(p, "撤销");
  await expect(p.locator(".block")).toHaveCount(1);
  await click(p, "转换公式");
  await expect(p.getByLabel("LaTeX 公式")).toHaveValue("x^2");
  expect(count).toBe(3);
  await click(p, "放到画布");
  await click(p, "撤回授权");
  await click(p, "转换公式");
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.getByRole("dialog").getByText("取消", { exact: true }).click();
  await click(p, "返回");
  await click(p, "继续练习");
  await expect(p.locator(".surface path")).toHaveCount(1);
  await expect(p.locator(".block")).toHaveCount(2);
  await click(p, "转换");
  await click(p, "转换公式");
  await expect(p.getByRole("dialog")).toBeVisible();
  expect(count).toBe(3);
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

test("分开授权步骤转写和文字核对，核对后继续本轮练习（模拟）", async ({ page: p }) => {
  await login(p);
  await click(p, "课程");
  await p.getByText("第 3 题", { exact: false }).click();
  await write(p, "解答");
  await lasso(p, "解答");
  await click(p, "检查这一步");
  await click(p, "识别这一步");
  await p.getByRole("dialog").getByText("本轮练习", { exact: true }).click();
  await click(p, "确认发送");
  const text = p.getByPlaceholder("输入推导步骤");
  await expect(text).toHaveValue("极限 limit");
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
  expect(text()).not.toContain("极限是 1/2");
  await click(p, "看提示");
  await expect(p.getByText("提示 1 / 3")).toBeVisible();
  await expect(p.locator("aside .equation .katex")).toHaveCount(1);
  expect(text()).not.toContain("用平方差公式");
  expect(text()).not.toContain("极限是 1/2");
  await click(p, "再提示一步");
  await expect(p.getByText("提示 2 / 3")).toBeVisible();
  expect(text()).not.toContain("再看分母趋向哪个数");
  await click(p, "再提示一步");
  await expect(p.getByText("本题提示已看完")).toBeVisible();
  expect(text()).not.toContain("极限是 1/2");
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await expect(p.getByText("极限是 1/2", { exact: false })).toBeVisible();
});

test("改写转写后丢弃迟到意见，重开也不计核对（模拟）", async ({ page: p }) => {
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

test("模拟识别失败后手动整理中英文和公式，跨端保留换行与次序", async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "开始练习");
  await write(p);
  await write(p, "草稿纸", 240);
  await lasso(p, "草稿纸");
  const strokes = p.locator("svg[aria-label=草稿纸] path");
  const original = await strokes.evaluateAll((lines) => lines.map((l) => l.getAttribute("d")));
  let calls = 0;
  await p.route("**/api/model", async (route) => {
    calls++;
    await route.fulfill({ status: 503, json: { error: "这次没有收到结果，原稿已保留" } });
  });
  await click(p, "转换");
  await click(p, "转换中英文");
  await click(p, "确认发送");
  await expect(p.getByText("这次没有收到结果，原稿已保留")).toBeVisible();
  await expect(p.getByText("已圈选 1 笔")).toBeVisible();
  await click(p, "录入文字");
  const first = "先化简\nSimplify first";
  const field = p.getByLabel("文字", { exact: true });
  await field.fill(first);
  await expect(field).toHaveValue(first);
  await click(p, "放到画布");
  await click(p, "录入 LaTeX");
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
  expect(calls).toBe(1);
  await phone.close();
});
