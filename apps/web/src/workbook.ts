import { computed, reactive, ref, shallowRef } from "vue";
import type { Draft, Item, Paper, Sheet } from "@inkprep/contracts";
import { empty } from "@inkprep/contracts/paper";
import { useStudy } from "./store";
import { paginate } from "./bookPages";

type Area = "main" | "annotation";
type Edit = { item?: Item; area: Area; paper: Paper };

export function useWorkbook(items: Item[], marginId: string) {
  const s = useStudy();
  const pending = reactive(new Map<string, Draft>());
  const opening = new Map<string, Promise<Sheet | undefined>>();
  const acting = ref(false);
  const previous = shallowRef<Edit[]>([]);
  const auto = ref(true);
  const feedback = ref<Item>();
  const fresh = reactive<Record<string, Draft>>({});
  for (const q of items) {
    const draft = empty(q.kind);
    draft.main.height = 160;
    fresh[q.id] = draft;
  }
  const margin = computed(() => s.neighbors[marginId]);
  const record = (q: Item) => s.overview!.history.findLast((a) => a.item === q.id && !a.parked);
  function sheet(q: Item) {
    const a = record(q);
    return a && (s.sheet?.id === a.id ? s.sheet : s.neighbors[a.id]);
  }
  const draft = (q: Item) => pending.get(q.id) ?? sheet(q)?.draft ?? fresh[q.id];
  const pages = computed(() => paginate(items, draft));
  const current = computed(() => feedback.value && sheet(feedback.value));

  // 首次落笔前只有题面。等待开题回执时先留住这一题的所有新笔画。
  async function begin(q: Item) {
    const v = await s.run({ type: "open", item: q.id, mode: "book" });
    if (!v?.sheet || s.reading?.margin !== marginId) return;
    const x = v.sheet;
    s.neighbors[x.id] = x;
    const buffered = pending.get(q.id);
    if (buffered) {
      x.draft = buffered;
      // 另一端抢先写入时交给已有冲突机制保留两份稿。
      x.revision = 0;
      s.stage(x);
      pending.delete(q.id);
    }
    return x;
  }
  function ensure(q: Item) {
    const existing = sheet(q);
    if (existing) return Promise.resolve(existing);
    if (!opening.has(q.id)) {
      // 同时在两题落笔时串行开题，笔迹仍立即显示。
      const ready = Promise.all(opening.values()).then(() => begin(q));
      opening.set(
        q.id,
        ready.finally(() => opening.delete(q.id)),
      );
    }
    return opening.get(q.id)!;
  }
  function save(q: Item | undefined) {
    const x = q ? sheet(q) : margin.value;
    if (x) s.stage(x);
    else if (q) {
      pending.set(q.id, fresh[q.id]);
      void ensure(q);
    }
  }
  async function saved() {
    await Promise.all(opening.values());
    for (const q of items) if (pending.has(q.id) && !(await ensure(q))) return false;
    return s.flush();
  }
  function change(q: Item | undefined, area: Area, paper: Paper, remember = true) {
    const d = q ? draft(q) : margin.value.draft;
    if (remember) previous.value = [...previous.value.slice(-34), { item: q, area, paper: d[area] }];
    d[area] = paper;
    save(q);
  }
  function undo() {
    const last = previous.value.at(-1);
    if (!last) return;
    previous.value = previous.value.slice(0, -1);
    change(last.item, last.area, last.paper, false);
  }
  function answer(q: Item, value: string) {
    draft(q).answer = value;
    save(q);
  }
  async function act(q: Item, type: "hint" | "submit", skip = false) {
    if (acting.value || !(await saved())) return;
    acting.value = true;
    try {
      const x = await ensure(q);
      if (!x?.attempt || x.attempt.finished) return;
      const key = { id: x.id, help: x.attempt.help, revision: x.revision };
      const v = await s.run(type === "hint" ? { type, ...key } : { type, ...key, draft: x.draft, skip });
      if (!v?.sheet || v.conflict || s.reading?.margin !== marginId) return;
      if (type === "submit") previous.value = previous.value.filter((e) => e.item?.id !== q.id);
      feedback.value = q;
    } finally {
      acting.value = false;
    }
  }
  return {
    acting,
    draft,
    sheet,
    margin,
    record,
    pages,
    previous,
    pending,
    auto,
    feedback,
    current,
    change,
    undo,
    answer,
    act,
    saved,
  };
}
