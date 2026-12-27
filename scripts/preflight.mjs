import { readFileSync, readdirSync, existsSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
const root = resolve(process.argv[2] || "../cet");
const sources = join(root, "data/sources");
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const report = {
  新增: [],
  已存在: [],
  冲突: [],
  缺失: [],
  待复核: [],
  通用: 0,
  独立: 0,
  音轨: 0,
  阅读题: 0,
  摘要匹配: 0,
};
for (const dir of readdirSync(sources, { withFileTypes: true })) {
  const id = dir.name;
  if (!dir.isDirectory() || !/^CET4-\d{4}-\d\d-\d+$/.test(id)) continue;
  const folder = join(sources, id);
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => f.name);
  for (const name of [
    "original-paper.pdf",
    "original-answers.pdf",
    "full-track.m4a",
  ]) {
    if (!files.includes(name)) report.缺失.push(id + "/" + name);
    else if (name.endsWith("m4a")) report.音轨++;
  }
  const found = ["corpus.json", "verified-transcript.json"].filter((f) =>
    files.includes(f),
  );
  if (!found.length) {
    report.缺失.push(id + "/结构化资料");
    continue;
  }
  try {
    if (found.length > 1) throw Error();
    const data = json(join(folder, found[0]));
    if (data.paperId !== id) throw Error();
    for (const ref of data.sources) {
      if (!ref.localPath || !ref.sha256) continue;
      const path = resolve(root, ref.localPath);
      if (
        !path.startsWith(folder + "/") ||
        !files.includes(path.slice(folder.length + 1)) ||
        !/\.(pdf|m4a|json)$/.test(path) ||
        createHash("sha256").update(readFileSync(path)).digest("hex") !==
          ref.sha256
      )
        throw Error();
      report.摘要匹配++;
    }
    const questions = data.reading.carefulReading.flatMap((p) => p.items);
    if (
      questions.length !== 10 ||
      new Set(questions.map((q) => q.printedNo)).size !== 10
    )
      throw Error();
    report.阅读题 += questions.length;
    report[found[0] === "corpus.json" ? "通用" : "独立"]++;
    report.新增.push(id);
    report.待复核.push(id);
  } catch {
    report.冲突.push(id);
  }
}
for (const name of [
  "cet4-dictionary",
  "wordbooks/cet4-wordbooks",
  "wordbooks/cet4-paper-index",
]) {
  const path = join(root, "shared", name + ".json");
  if (!existsSync(path) || !lstatSync(path).isFile()) {
    report.缺失.push(name);
    continue;
  }
  const data = json(path);
  report.新增.push(name);
  report.待复核.push(name);
  report[name] = Object.keys(data.entries ?? data.words).length;
}
console.log(JSON.stringify(report, null, 2));
if (report.冲突.length) process.exitCode = 1;
