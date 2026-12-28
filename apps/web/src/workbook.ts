import { computed, reactive, ref, shallowRef } from "vue";
import type { Draft, Item, Paper, Sheet, Stroke } from "@inkprep/contracts";
import { bookDraft } from "@inkprep/contracts/paper";
import { useStudy } from "./store";
import { paginate, row, translate, type Piece } from "./bookPages";

type Area = "main" | "annotation";
type Edit = { item?: Item; area: Area; paper: Paper };

export function useWorkbook(items: Item[], marginId: string) {
  const s = useStudy();
  const pending = reactive(new Map<string, Draft>());
  const opening = new Map<string, Promise<Sheet | undefined>>();
  const acting = ref(false);
  const previous = shallowRef<Edit[][]>([]);
  const auto = ref(true);
  const feedback = ref<Item>();
  const fresh = reactive<Record<string, Draft>>({});
  for (const q of items) fresh[q.id] = bookDraft(q.kind);
  const margin = computed(() => s.neighbors[marginId]);
  const record = (q: Item) => s.overview!.history.findLast((a) => a.item === q.id && !a.parked);
  // 已交稿的访问范围只限本次提交或主动回看。沿用同步队列更新过的版本和查看凭据。
  const opened = reactive(new Set<string>());
  const frozen = reactive(new Set<string>());
  function sheet(q: Item) {
    const a = record(q);
    if (!a || (a.finished && !opened.has(a.id))) return;
    return s.sheet?.id === a.id ? s.sheet : s.neighbors[a.id];
  }
  function disclose(x: Sheet, original = false) {
    s.neighbors[x.id] = x;
    opened.add(x.id);
    if (original) frozen.add(x.id);
  }
  const isOriginal = (q: Item) => frozen.has(record(q)?.id ?? "");
  const writable = (q: Item) => !record(q)?.finished || (!!sheet(q) && !isOriginal(q));
  const draft = (q: Item) => {
    const x = sheet(q);
    if (isOriginal(q) && x?.snapshot) return x.snapshot;
    return pending.get(q.id) ?? x?.draft ?? fresh[q.id];
  };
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
  function apply(edits: Edit[], remember = true) {
    if (!edits.length || edits.some((e) => e.item && !writable(e.item))) return;
    const before: Edit[] = [];
    const dirty = new Set<Item | undefined>();
    for (const { item, area, paper } of edits) {
      const d = item ? draft(item) : margin.value.draft;
      before.push({ item, area, paper: d[area] });
      d[area] = paper;
      dirty.add(item);
    }
    if (remember) previous.value = [...previous.value.slice(-34), before];
    dirty.forEach(save);
  }
  const undoIndex = (practice: boolean) =>
    previous.value.findLastIndex(
      (group) => !!group[0].item === practice && group.every((e) => !e.item || writable(e.item)),
    );
  function undo(practice: boolean) {
    const i = undoIndex(practice);
    if (i < 0) return;
    const last = previous.value[i];
    previous.value = previous.value.toSpliced(i, 1);
    apply(last, false);
  }
  function expand(item: Item) {
    const p = draft(item).main;
    apply([{ item, area: "main", paper: { ...p, height: p.height + row } }]);
  }
  function write(parts: Piece[], line: Stroke) {
    const y = line.points[0][1];
    const part = parts.findLast((p) => p.top <= y) ?? parts[0];
    const { item, top, start, offset } = part;
    if (!writable(item)) return;
    // 一笔跨过题干和下方空白时，整笔按演算区原点保存，允许负坐标。
    const area = !offset && line.points.every(([, v]) => v < start) ? "annotation" : "main";
    const stroke = translate(line, area === "annotation" ? -top : offset - start);
    const p = draft(item)[area];
    let height = p.height;
    if (area === "main" && part.last && auto.value && y <= start + part.height + row) {
      const bottom = stroke.points.reduce((m, [, v]) => Math.max(m, v), 0);
      if (bottom > height - 20) height = Math.max(height + row, Math.ceil(bottom) + 24);
    }
    apply([{ item, area, paper: { ...p, height, selection: [], strokes: [...p.strokes, stroke] } }]);
    return item;
  }
  function erase(parts: Piece[], removed: Set<string>) {
    const edits: Edit[] = [];
    for (const { item } of parts) {
      if (!writable(item)) continue;
      for (const area of ["annotation", "main"] as const) {
        const p = draft(item)[area];
        const strokes = p.strokes.filter((l) => !removed.has(l.id));
        if (strokes.length !== p.strokes.length)
          edits.push({
            item,
            area,
            paper: { ...p, strokes, selection: p.selection.filter((id) => !removed.has(id)) },
          });
      }
    }
    apply(edits);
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
      if (type === "submit") {
        disclose(v.sheet);
        fresh[q.id] = bookDraft(q.kind);
        previous.value = previous.value
          .map((group) => group.filter((e) => e.item?.id !== q.id))
          .filter((group) => group.length);
      }
      feedback.value = q;
    } finally {
      acting.value = false;
    }
  }
  async function viewSubmitted(q: Item, original: boolean) {
    const a = record(q);
    if (!a?.finished) return;
    if (sheet(q)) {
      if (original) frozen.add(a.id);
      else frozen.delete(a.id);
      return;
    }
    if (!(await saved())) return;
    const v = await s.history(a.id, false);
    if (v?.sheet?.id === a.id && s.reading?.margin === marginId) disclose(v.sheet, original);
  }
  return {
    viewSubmitted,
    isOriginal,
    acting,
    draft,
    sheet,
    margin,
    record,
    pages,
    canUndo: (practice: boolean) => undoIndex(practice) >= 0,
    pending,
    auto,
    feedback,
    current,
    apply,
    expand,
    write,
    erase,
    undo,
    answer,
    act,
    saved,
  };
}
