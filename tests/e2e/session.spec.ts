import { test, expect, login, newDevice, button, click, write } from "./study";
import { randomUUID } from "node:crypto";

test("局域网 HTTP 环境下游客能书写，切课保留，刷新后清空", async ({ page: p }) => {
  await p.addInitScript(() => Object.defineProperty(crypto, "randomUUID", { value: undefined }));
  await p.goto("/");
  await click(p, "体验样课");
  await click(p, "开始练习");
  await write(p);
  await click(p, "辅导");
  await click(p, "看提示");
  await expect(p.getByText("已获帮助")).toBeVisible();
  await click(p, "课程");
  await p.getByRole("region", { name: "数学基础" }).getByText("第 1 题", { exact: false }).click();
  await click(p, "课程");
  await p.getByRole("region", { name: "高等数学" }).getByText("第 1 题", { exact: false }).click();
  await expect(p.locator(".surface path")).toHaveCount(1);
  await p.reload();
  await click(p, "体验样课");
  await click(p, "开始练习");
  await expect(p.locator(".surface path")).toHaveCount(0);
  await expect(p.getByText("已获帮助")).toHaveCount(0);
});

test("提交响应丢失只查询结果", async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  let count = 0;
  await p.route("**/api/study", async (route) => {
    if (route.request().postDataJSON().action.type === "submit") {
      count++;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await click(p, "提交本题");
  await expect(p.getByText("暂时无法连接", { exact: false })).toBeVisible();
  await click(p, "查询结果");
  await expect(p.getByText("答对了 · 看解析")).toBeVisible();
  expect(count).toBe(1);
});

test("切换账号隔离离线草稿，原账号登录自动续传", async ({ page: p }) => {
  const email = await login(p);
  await click(p, "开始练习");
  await expect(p.locator(".paper").last()).toBeVisible();
  await p.context().setOffline(true);
  await write(p);
  await expect(p.getByText("草稿已暂存本机")).toBeVisible();
  await click(p, "我的");
  await click(p, "暂存本机并切换");
  await expect(button(p, "登录")).toBeVisible();
  await p.context().setOffline(false);
  await login(p);
  await expect(button(p, "开始练习")).toBeVisible();
  await click(p, "我的");
  await click(p, "退出登录");
  await expect(button(p, "登录")).toBeVisible();
  await login(p, email, false);
  await click(p, "继续练习");
  await expect(p.locator(".surface path")).toHaveCount(1);
});

test("游客登录失败能回到笔迹，注册和登录都不合并体验记录", async ({ page: p }) => {
  const email = randomUUID() + "@example.test";
  await p.goto("/");
  const experience = async () => {
    await click(p, "体验样课");
    await click(p, "开始练习");
    await write(p);
    await click(p, "辅导");
    await click(p, "看提示");
    await expect(p.getByText("已获帮助")).toBeVisible();
    await click(p, "我的");
    await click(p, "登录或注册");
  };
  const fill = async () => {
    await p.locator("input[type=email]").fill(email);
    await p.locator("input[type=password]").fill("Test-only-8401");
  };
  await experience();
  await fill();
  await click(p, "登录");
  await expect(p.getByText("邮箱或密码不正确")).toBeVisible();
  await click(p, "返回体验");
  await click(p, "今日");
  await click(p, "继续练习");
  await expect(p.locator(".surface path")).toHaveCount(1);
  await expect(p.getByText("已获帮助")).toBeVisible();
  await click(p, "我的");
  await click(p, "登录或注册");
  await click(p, "注册账号");
  await fill();
  await click(p, "注册");
  await expect(button(p, "开始练习")).toBeVisible();
  await click(p, "进展");
  await expect(p.getByText("首次练习", { exact: false })).toHaveCount(0);
  await click(p, "我的");
  await click(p, "退出登录");
  await expect(p.locator("input[type=email]")).toHaveValue("");
  await experience();
  await fill();
  await click(p, "登录");
  await click(p, "开始练习");
  await expect(p.locator(".surface path")).toHaveCount(0);
  await expect(p.getByText("已获帮助")).toHaveCount(0);
});

test("公用设备不暂存，取消保留修改，重试成功后换账号", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "注册账号");
  await p.locator("input[type=email]").fill(randomUUID() + "@example.test");
  await p.locator("input[type=password]").fill("Test-only-8401");
  await p.getByLabel("这是公用设备").check();
  await click(p, "注册");
  await click(p, "开始练习");
  const cookie = (await p.context().cookies()).find((x) => x.name === "session");
  expect(cookie?.expires).toBe(-1);
  await p.reload();
  await click(p, "继续练习");
  await expect(p.locator("svg[aria-label=草稿纸]")).toBeVisible();
  await p.context().setOffline(true);
  await write(p);
  await click(p, "我的");
  await expect(button(p, "暂存本机并切换")).toHaveCount(0);
  await expect(p.getByText("公用设备不会保留草稿。", { exact: false })).toBeVisible();
  expect(await p.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  await click(p, "取消");
  await expect(p.locator(".surface path")).toHaveCount(1);
  await click(p, "我的");
  await p.context().setOffline(false);
  await click(p, "重试同步");
  await click(p, "退出登录");
  await login(p);
  await click(p, "开始练习");
  await expect(p.locator(".surface path")).toHaveCount(0);
});

test("暂存失败不能切换，登录失效隐藏原稿且不展示上一账号", async ({ page: p }) => {
  await p.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("模拟本机写入失败", "QuotaExceededError");
    };
  });
  await login(p);
  await click(p, "开始练习");
  await expect(p.locator("svg[aria-label=草稿纸]")).toBeVisible();
  await p.context().setOffline(true);
  await write(p);
  await expect(p.getByText("暂存失败，请保留此页")).toBeVisible();
  await click(p, "我的");
  await expect(button(p, "暂存本机并切换")).toHaveCount(0);
  await click(p, "取消");
  await p.context().setOffline(false);
  await expect(p.getByText("已保存")).toBeVisible();
  await p.context().clearCookies();
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(button(p, "登录")).toBeVisible();
  await expect(p.locator(".surface")).toHaveCount(0);
  await expect(p.locator("input[type=email]")).toHaveValue("");
});

test("同一浏览器换账号后，挂起的旧标签恢复时不显示私人内容", { tag: "@cdp" }, async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await write(p);
  await expect(p.getByText("已保存")).toBeVisible();
  const old = await p.context().newCDPSession(p);
  const other = await p.context().newPage();
  await other.goto("/");
  await expect(button(other, "继续练习")).toBeVisible();
  await old.send("Page.setWebLifecycleState", { state: "frozen" });
  await click(other, "我的");
  await click(other, "退出登录");
  await expect(button(other, "登录")).toBeVisible();
  await login(other);
  await old.send("Page.setWebLifecycleState", { state: "active" });
  await p.bringToFront();
  await expect(p.locator(".surface")).toHaveCount(0);
  await expect(button(p, "登录")).toBeVisible();
  await expect(p.locator("input[type=email]")).toHaveValue("");
  await other.close();
});

test("一份草稿撤权时只移除对应队列，另一题原样续传", async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await click(p, "连续书写");
  await p.getByRole("article", { name: "第 2 题" }).getByText("在这里写").click();
  await expect(p.locator('svg[aria-label="题面批注"]')).toBeVisible();
  let denied = 0,
    kept = 0,
    reconnect = false;
  await p.route("**/api/study", async (route) => {
    const act = route.request().postDataJSON().action;
    if (act.type === "save") {
      if (!reconnect) return route.abort();
      if (act.draft.main.strokes.length) {
        denied++;
        await route.fulfill({ status: 403, json: { error: "原稿不可访问" } });
        return;
      }
      kept++;
    }
    await route.continue();
  });
  await p.context().setOffline(true);
  await write(p, "草稿纸", 240);
  await write(p, "题面批注", 90);
  await expect(p.getByText("草稿已暂存本机")).toBeVisible();
  reconnect = true;
  await p.context().setOffline(false);
  await expect(p.locator(".work")).toHaveCount(0);
  await click(p, "课程");
  await p.getByText("第 2 题", { exact: false }).click();
  await expect(p.locator("svg[aria-label=题面] path")).toHaveCount(1);
  expect(denied).toBe(1);
  expect(kept).toBe(1);
});

test("网关出错后刷新也先核实交卷，不重复判分", async ({ page: p }) => {
  await login(p);
  await click(p, "开始练习");
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  let submissions = 0,
    checks = 0;
  p.on("request", (r) => {
    if (r.url().includes("/api/status/")) checks++;
  });
  await p.route("**/api/study", async (route) => {
    if (route.request().postDataJSON().action.type !== "submit") return route.continue();
    submissions++;
    await route.fetch();
    await route.fulfill({ status: 502, json: { error: "未收到服务端回执" } });
  });
  await click(p, "提交本题");
  await expect(button(p, "查询结果")).toBeVisible();
  await p.reload();
  await expect(p.getByText("答对了 · 看解析")).toBeVisible();
  expect([submissions, checks]).toEqual([1, 1]);
});

test("草稿已保存但回执丢失，异端更新后不替旧页面提交", async ({ page: p, browser }) => {
  const email = await login(p);
  await click(p, "开始练习");
  let saves = 0,
    submits = 0;
  p.on("request", (r) => {
    if (!r.url().endsWith("/api/study")) return;
    const type = r.postDataJSON().action.type;
    if (type === "submit") submits++;
    if (type === "save") saves++;
  });
  const other = await newDevice(browser);
  await login(other, email, false);
  let release!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  await p.route("**/api/study", async (route) => {
    if (route.request().postDataJSON().action.type !== "save") return route.continue();
    if (saves === 1) {
      await route.fetch();
      return route.abort();
    }
    await wait;
    await route.continue();
  });
  const input = p.getByPlaceholder("填写整数或分数");
  await input.fill("1/3");
  await expect(p.getByText("草稿已暂存本机")).toBeVisible();
  await click(other, "继续练习");
  await expect(other.getByPlaceholder("填写整数或分数")).toHaveValue("1/3");
  await other.getByPlaceholder("填写整数或分数").fill("1/2");
  await expect(other.getByText("已保存")).toBeVisible();
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => saves).toBe(2);
  await click(p, "提交本题");
  release();
  await expect(input).toHaveValue("1/2");
  await expect(p.getByRole("status")).toContainText("上次保存已确认");
  expect(submits).toBe(0);
  await click(p, "提交本题");
  await expect(p.getByRole("heading", { name: "答对了" })).toBeVisible();
  expect(submits).toBe(1);
  await other.close();
});

test("游客离线后没有新修改，网络恢复能继续做题", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "体验样课");
  await click(p, "开始练习");
  await write(p);
  await click(p, "辅导");
  await click(p, "看提示");
  await expect(p.getByText("已获帮助")).toBeVisible();
  await p.context().setOffline(true);
  await expect(button(p, "再提示一步")).toBeDisabled();
  await click(p, "重新连接");
  await expect(button(p, "提交本题")).toBeDisabled();
  await p.context().setOffline(false);
  await expect(button(p, "再提示一步")).toBeEnabled();
  await expect(p.locator(".surface path")).toHaveCount(1);
  await expect(p.getByText("提示 1 /", { exact: false })).toBeVisible();
  await p.getByPlaceholder("填写整数或分数").fill("1/2");
  await click(p, "提交本题");
  await expect(p.getByText("答对了", { exact: true })).toBeVisible();
  await expect(p.getByText("这次的复习安排只在体验期间保留。")).toBeVisible();
  await click(p, "查看复习时间");
  await expect(p.getByText("想隔天复测", { exact: false })).toBeVisible();
  await click(p, "登录或注册");
  await click(p, "返回体验");
  await expect(button(p, "提前再练")).toBeVisible();
});
