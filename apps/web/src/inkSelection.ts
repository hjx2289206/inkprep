import { uid } from "./store";
import { computed, ref, type ComputedRef } from "vue";
import type { Paper, Point, Stroke } from "@inkprep/contracts";
import { bounds, copyPaper } from "./inkGeometry";

// 拖动时只平移预览，抬笔时一次性写入新坐标。
export function useInkSelection(shown: ComputedRef<Paper>, ratio: ComputedRef<number>, infinite: boolean) {
  const ids = computed(() => new Set(shown.value.selection));
  const selected = computed(() => shown.value.strokes.filter((line) => ids.value.has(line.id)));
  const extent = computed(() => bounds(selected.value));
  const frame = computed(() => {
    const box = extent.value;
    if (!box) return;
    const pad = 9 / ratio.value;
    return { x: box.left - pad, y: box.top - pad, width: box.width + 2 * pad, height: box.height + 2 * pad };
  });
  const offset = ref<Point>();
  const preview = computed(() => (offset.value ? "translate(" + offset.value.join(" ") + ")" : undefined));
  let start: Point = [0, 0];
  function begin([x, y]: Point) {
    const f = frame.value;
    if (!f || x < f.x || x > f.x + f.width || y < f.y || y > f.y + f.height) return false;
    start = [x, y];
    offset.value = [0, 0];
    return true;
  }
  function move([x, y]: Point) {
    const dx = x - start[0],
      dy = y - start[1];
    if (infinite) {
      offset.value = [dx, dy];
      return;
    }
    const b = extent.value!;
    offset.value = [
      Math.max(-b.left, Math.min(720 - b.right, dx)),
      Math.max(-b.top, Math.min(shown.value.height - b.bottom, dy)),
    ];
  }
  function shift(line: Stroke, [dx, dy]: Point): Stroke {
    return { ...line, points: line.points.map(([x, y]) => [x + dx, y + dy]) };
  }
  function finish(p: Paper) {
    const delta = offset.value!;
    offset.value = undefined;
    if (!delta[0] && !delta[1]) return false;
    p.strokes = p.strokes.map((line) => (ids.value.has(line.id) ? shift(line, delta) : line));
    return true;
  }
  function duplicate() {
    const p = copyPaper(shown.value);
    const box = extent.value!;
    let dy = box.height + 18 / ratio.value;
    if (!infinite && dy > p.height - box.bottom) {
      dy = box.top > p.height - box.bottom ? -Math.min(box.top, dy) : p.height - box.bottom;
    }
    const copies = selected.value.map((line) => ({ ...shift(line, [0, dy]), id: uid() }));
    p.strokes.push(...copies);
    p.selection = copies.map((line) => line.id);
    return p;
  }
  function remove() {
    const p = copyPaper(shown.value);
    p.strokes = p.strokes.filter((line) => !ids.value.has(line.id));
    p.selection = [];
    return p;
  }
  return {
    ids,
    selected,
    frame,
    preview,
    begin,
    move,
    finish,
    duplicate,
    remove,
    cancel: () => (offset.value = undefined),
  };
}
