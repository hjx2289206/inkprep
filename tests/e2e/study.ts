import { test as base, expect, type Page, type Browser } from "@playwright/test";
import { randomUUID } from "node:crypto";

export { expect };
export const test = base.extend({
  page: async ({ page }, use) => {
    await clock(page, monday);
    await use(page);
    expect((await page.pageErrors()).map((e) => e.message)).toEqual([]);
  },
});

export function newDevice(browser: Browser, mobile = false) {
  return browser.newPage({
    baseURL: "http://127.0.0.1:3428",
    timezoneId: "Asia/Shanghai",
    ...(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true } : {}),
  });
}

export const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).first();
export async function click(p: Page, name: string) {
  if (["清空", "插入公式", "插入文字"].includes(name)) {
    await p.locator(".tools").first().waitFor();
    if (!(await button(p, name).isVisible())) await button(p, "更多工具").click();
  }
  await button(p, name).click();
}
export const monday = Date.parse("2026-12-21T20:00:00+08:00");
export async function clock(p: Page, time: number) {
  expect(
    (await p.request.post("/clock", { data: String(time), headers: { "content-type": "text/plain" } })).ok(),
  ).toBeTruthy();
}
export async function login(p: Page, email = randomUUID() + "@example.test", register = true) {
  await p.goto("/");
  if (register) await click(p, "注册账号");
  await p.locator("input[type=email]").fill(email);
  await p.locator("input[type=password]").fill("Test-only-8401");
  await click(p, register ? "注册" : "登录");
  await expect(p.locator("h1")).toHaveText("今日");
  return email;
}
export async function write(p: Page, where = "草稿纸", y = 80) {
  const ink = p.locator('svg.surface[aria-label="' + where + '"]');
  await ink.scrollIntoViewIfNeeded();
  await expect(ink.locator("..")).toHaveCSS("background-image", "none");
  const b = (await ink.boundingBox())!;
  await p.mouse.move(b.x + 50, b.y + y);
  await p.mouse.down();
  await p.mouse.move(b.x + 90, b.y + y + 22, { steps: 8 });
  await p.mouse.up();
  await expect(ink.locator("path").first()).toBeVisible();
}
export async function lasso(p: Page, label: string, offset = 80) {
  await click(p, "圈选");
  const surface = p.locator('svg.surface[aria-label="' + label + '"]');
  await surface.scrollIntoViewIfNeeded();
  const { x, y } = (await surface.boundingBox())!;
  await p.mouse.move(x + 28, y + offset - 18);
  await p.mouse.down();
  for (const [dx, dy] of [
    [120, -18],
    [120, 45],
    [28, 45],
    [28, -18],
  ])
    await p.mouse.move(x + dx, y + offset + dy, { steps: 4 });
  await p.mouse.up();
  await expect(p.getByText("已圈选 1 笔")).toBeVisible();
}

export async function choose(p: Page, n: number, course = "高等数学") {
  await p.getByRole("region", { name: course }).getByRole("button", { name: "按题号练习" }).click();
  await click(p, "第 " + n + " 题");
}
