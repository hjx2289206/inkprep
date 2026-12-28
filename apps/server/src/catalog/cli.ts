import { readFile } from "node:fs/promises";
import { z } from "zod";
import { connect, migrate } from "../db";
import { Problem } from "../content";
import { chapterSchema } from "./chapter";
import { importChapter, hideSamples } from "./import";

async function run() {
  const [action, file] = process.argv.slice(2);
  if (!["check", "import", "hide-samples", "show-samples"].includes(action))
    throw new Problem("用法见 docs/product/chapter-import.md");
  let data;
  if (action === "check" || action === "import") {
    if (!file) throw new Problem("请指定一份章节 JSON 文件");
    data = chapterSchema.parse(JSON.parse(await readFile(file, "utf8")));
    console.log("结构校验通过，共 %d 节、%d 题", data.sections.length, data.questions.length);
    if (action === "check") return;
  }
  const { INKPREP_DB: database, INKPREP_IMPORT_EMAIL: email } = process.env;
  if (!database || !email || (process.env.PGHOST && database !== process.env.PGDATABASE))
    throw new Problem("请明确指定 INKPREP_DB 与 INKPREP_IMPORT_EMAIL，远程库名须与 PGDATABASE 一致");
  const sql = connect(database);
  try {
    await migrate(sql);
    console.log(
      data ? await importChapter(sql, email, data) : await hideSamples(sql, email, action === "hide-samples"),
    );
  } finally {
    await sql.end();
  }
}
run().catch((e) => {
  if (e instanceof z.ZodError) {
    for (const issue of e.issues) console.error(issue.path.join("."), issue.message);
  } else console.error(e instanceof Problem ? e.message : "操作失败，请检查 JSON、文件路径和数据库连接");
  process.exitCode = 1;
});
