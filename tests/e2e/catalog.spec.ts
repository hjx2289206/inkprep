import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fixtureChapter } from "../chapter";
import { click, expect, login, test, write } from "./study";

test("从本机导入同名课程，换版后还能从旧目录找回批注和成绩", async ({ page: p }, info) => {
  await p.setViewportSize({ width: 900, height: 1250 });
  const email = await login(p);
  const file = info.outputPath("chapter.json");
  function load(data?: ReturnType<typeof fixtureChapter>) {
    if (data) writeFileSync(file, JSON.stringify(data));
    execFileSync(
      process.execPath,
      ["--import", "tsx", "apps/server/src/catalog/cli.ts", ...(data ? ["import", file] : ["hide-samples"])],
      {
        env: { ...process.env, INKPREP_DB: "inkprep_e2e_test", INKPREP_IMPORT_EMAIL: email },
      },
    );
  }
  const first = fixtureChapter();
  first.course.title = "基础课同步练习与历年真题讲解（修订版）";
  const mathLabel = first.course.title + " · 数学 · 练习册";
  first.questions[0].options[2] = "$2^3$";
  first.questions[0].title = "求 $4+4$ 的值";
  load(first);
  const computing = fixtureChapter("计算机", "cs");
  computing.course.title = first.course.title;
  computing.source.title = "计算机基础与算法练习讲义（修订版）";
  load(computing);
  load({ ...first, chapter: { ...first.chapter, id: "second", number: 2 } });
  load();
  await p.reload();
  await click(p, "课程");
  const math = p.getByRole("region", { name: mathLabel, exact: true });
  const csLabel = computing.course.title + " · 计算机 · " + computing.source.title;
  const cs = p.getByRole("region", { name: csLabel, exact: true });
  await expect(p.locator(".volume")).toHaveCount(2);
  await expect(math.locator(".topic")).toHaveCount(2);
  await math.locator(".entry").last().click();
  await expect(p.locator(".lesson .chapter")).toContainText("2.1");
  await write(p, "讲义批注");
  const marks = p.locator('svg[aria-label="讲义批注"] path');
  const line = await marks.getAttribute("d");
  await click(p, "练习");
  await expect(p.locator(".practice .problem")).toHaveCount(1);
  const option = p.locator(".practice .choices button").nth(2);
  await expect(option.locator(".katex")).toHaveCount(1);
  await expect(p.locator(".problem h2 .katex")).toHaveCount(1);
  const box = (await option.boundingBox())!;
  await p.mouse.click(box.x + 10, box.y + 10);
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await click(p, "核对");
  await expect(p.getByRole("heading", { name: "答对了" })).toBeVisible();
  await click(p, "关闭讲解");
  await click(p, "合上讲义");
  await expect(math.locator("progress").last()).toHaveAttribute("value", "1");
  await expect(math.locator("progress").first()).toHaveAttribute("value", "0");
  await expect(cs.locator("progress")).toHaveAttribute("value", "0");
  await p.setViewportSize({ width: 1024, height: 800 });
  await cs.locator(".entry").click();
  const zoom = await p.locator(".zoom").boundingBox();
  const modes = await p.locator(".modes").boundingBox();
  expect(zoom!.x + zoom!.width).toBeLessThanOrEqual(modes!.x);
  await expect(p.locator(".lesson h2")).toHaveText("计算机中的倍数");
  await expect(marks).toHaveCount(0);
  await click(p, "合上讲义");
  load({ ...first, chapter: { ...first.chapter, id: "second", number: 2 }, revision: 2 });
  await p.reload();
  await click(p, "课程");
  await expect(math.locator("progress").last()).toHaveAttribute("value", "0");
  await click(p, "旧版与样课");
  await expect(math.locator("progress")).toHaveAttribute("value", "1");
  await math.locator(".entry").click();
  await expect(marks).toHaveAttribute("d", line!);
  await click(p, "合上讲义");
  await click(p, "进展");
  const select = p.getByLabel("选择课程");
  await p.setViewportSize({ width: 390, height: 844 });
  await select.selectOption({ label: csLabel });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(p.getByText("完成练习后，可在这里回看笔迹和步骤。")).toBeVisible();
  await select.selectOption({ label: mathLabel });
  await expect(p.getByText(/第 2 章 · 函数极限 · 第 1 版/)).toBeVisible();
});
