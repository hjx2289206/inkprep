import { isDeepStrictEqual } from "node:util";
import type { DB } from "../db";
import { courseKey, Problem } from "../content";
import { chapterSchema, type Chapter } from "./chapter";

// 和作答使用同一账户行锁。并发重导或换版时，读者只能看见完整的一版。
export async function importChapter(sql: DB, email: string, data: unknown) {
  const c = chapterSchema.parse(data);
  const course = courseKey(c);
  return sql.begin(async (tx) => {
    const [user] = await tx`select id from users where email=${email.toLowerCase()} for update`;
    if (!user) throw new Problem("未找到指定账号");
    const existing = await tx<{ body: Chapter }[]>`select body from personal_chapters
      where owner=${user.id} and course_id=${course}`;
    for (const { body: old } of existing) {
      if (old.chapter.id === c.chapter.id && old.revision === c.revision) {
        if (isDeepStrictEqual(old, c)) return "该版本已导入";
        throw new Problem("同一版本的内容已变化，请核对后递增 revision");
      }
      if (
        old.course.title !== c.course.title ||
        old.subject.title !== c.subject.title ||
        old.source.title !== c.source.title
      )
        throw new Problem("同一课程的学科、来源或课程名称不一致");
      if ((old.chapter.id === c.chapter.id) !== (old.chapter.number === c.chapter.number))
        throw new Problem("同一课程的章标识与章序冲突");
    }
    await tx`insert into personal_chapters(owner,course_id,chapter_id,revision,body)
      values(${user.id},${course},${c.chapter.id},${c.revision},${tx.json(c)})`;
    return "已导入，目录使用本章最高版本";
  });
}

export async function hideSamples(sql: DB, email: string, hide: boolean) {
  const rows = await sql`update users set hide_samples=${hide}
    where email=${email.toLowerCase()} and (not ${hide} or exists(select 1 from personal_chapters where owner=users.id))
    returning id`;
  if (!rows.length) throw new Problem("请核对账号，收起样课前需先导入个人章节");
  return hide ? "样课已移入旧版与样课" : "样课已恢复";
}
