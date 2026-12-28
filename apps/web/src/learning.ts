import { computed } from "vue";
import type { Overview, Item } from "@inkprep/contracts";
import { useStudy } from "./store";

type RecordItem = Overview["history"][number];
export const independent = (a: RecordItem) =>
  !a.openBook && !a.assisted && !a.checked && !a.uncertain && !a.seenBeforeSubmission && !a.skipped;
export function resultLabel(a: RecordItem) {
  if (a.parked) return "查看草稿";
  if (!a.finished) return a.mode === "review" ? "继续复测" : "继续";
  if (a.skipped) return "先看了解法";
  if (a.correct === null) return a.mode === "review" && independent(a) ? "已完成复练" : "已交卷";
  return a.correct ? "答对" : "答错";
}
export function support(a: RecordItem) {
  if (a.seenBeforeSubmission) return "交卷前查看旧稿";
  if (a.uncertain) return "待再练";
  if (a.assisted) return "看过讲解";
  if (a.checked) return "核对过步骤";
  if (a.openBook) return "随堂练习";
  if (a.finished && a.correct !== null) return "独立作答";
  return "";
}

export function courseLabel(q: Item) {
  return q.private ? [q.course, q.subject, q.source].join(" · ") : q.course;
}
export function versionLabel(q: Item) {
  return q.private && (q.archived || q.revision > 1) ? " · 第 " + q.revision + " 版" : "";
}
export function sections(chapter: Item[]) {
  const seen = new Set<string>();
  return chapter
    .filter((q) => !seen.has(q.sectionId) && seen.add(q.sectionId))
    .sort((a, b) => a.sectionNumber - b.sectionNumber);
}

export function useLearning() {
  const s = useStudy(),
    o = computed(() => s.overview!);
  const item = (id: string) => o.value.items.find((x) => x.id === id)!;
  const records = (id: string) => o.value.history.filter((x) => x.item === id);
  const done = (id: string) => o.value.completed.includes(id);
  const todayDone = (id: string) => o.value.todayDone.includes(id);
  const active = (id: string) => records(id).some((a) => a.mode === "review" && !a.finished);
  const underway = (id: string) => records(id).some((a) => !a.finished && !a.parked);
  const current = computed(() => o.value.items.filter((q) => !q.archived));
  const courses = computed(() => [...new Map(o.value.items.map((q) => [q.courseId, courseLabel(q)]))]);
  const lessons = (chapterId: string) => o.value.items.filter((q) => q.chapterId === chapterId);
  function index(id: string) {
    return lessons(item(id).chapterId).findIndex((x) => x.id === id) + 1;
  }
  function label(id: string) {
    const q = item(id);
    const prefix = q.private ? courseLabel(q) + " · 第 " + q.chapterNumber + " 章 · " : "";
    return prefix + q.chapter + versionLabel(q) + " · 第 " + index(id) + " 题";
  }
  const minutes = (id: string) => (item(id).kind === "written" ? 10 : 5);
  const due = computed(() => Object.keys(o.value.due).sort((a, b) => o.value.due[a] - o.value.due[b]));
  const ready = computed(() => due.value.filter((id) => active(id) || o.value.due[id] <= o.value.now));
  const focus = computed(() => {
    const last = o.value.last;
    if (active(last) || (!item(last).archived && underway(last))) return last;
    const planned = o.value.plan.find((id) => !todayDone(id) && !active(id));
    const inCourse = current.value.find((q) => q.courseId === item(last).courseId && !done(q.id));
    return (
      planned ??
      inCourse?.id ??
      current.value.find((q) => !done(q.id))?.id ??
      (item(last).archived ? current.value[0].id : last)
    );
  });
  const fmt = (t: number) =>
    new Date(t).toLocaleString("zh-CN", {
      timeZone: o.value.zone,
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  function tags(id: string) {
    const r = records(id);
    const list = [...(o.value.flags[id] || [])];
    if (r.some((a) => a.correct === false)) list.push("答错");
    if (r.some((a) => a.assisted)) list.push("看过讲解");
    if (r.some((a) => a.skipped)) list.push("先看了解法");
    if (r.some((a) => a.selfMistake)) list.push("订正过");
    return list;
  }
  return {
    s,
    o,
    item,
    records,
    done,
    todayDone,
    active,
    underway,
    courses,
    current,
    lessons,
    index,
    label,
    minutes,
    due,
    ready,
    focus,
    fmt,
    tags,
  };
}
