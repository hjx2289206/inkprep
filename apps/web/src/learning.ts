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

export function sections(chapter: Item[]) {
  const seen = new Set<string>();
  const topics = chapter.filter((q) => !seen.has(q.topic) && seen.add(q.topic));
  return topics.sort((a, b) => Number(a.topic === "章末综合") - Number(b.topic === "章末综合"));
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
  const courses = computed(() => [...new Set(o.value.items.map((i) => i.course))]);
  const lessons = (course: string, chapter?: string) =>
    o.value.items.filter((x) => x.course === course && (!chapter || chapter === x.chapter));
  const chapters = (course: string) => [...new Set(lessons(course).map((x) => x.chapter))];
  function index(id: string) {
    const q = item(id);
    return lessons(q.course, q.chapter).findIndex((x) => x.id === id) + 1;
  }
  const label = (id: string) => item(id).chapter + " · 第 " + index(id) + " 题";
  const minutes = (id: string) => (item(id).kind === "written" ? 10 : 5);
  const due = computed(() => Object.keys(o.value.due).sort((a, b) => o.value.due[a] - o.value.due[b]));
  const ready = computed(() => due.value.filter((id) => active(id) || o.value.due[id] <= o.value.now));
  const focus = computed(() => {
    const last = o.value.last;
    if (underway(last)) return last;
    const planned = o.value.plan.find((id) => !todayDone(id) && !active(id));
    const inCourse = lessons(item(last).course).find((q) => !done(q.id));
    return planned ?? inCourse?.id ?? o.value.items.find((q) => !done(q.id))?.id ?? last;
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
    chapters,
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
