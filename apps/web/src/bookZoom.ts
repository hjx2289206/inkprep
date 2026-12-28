import { computed, nextTick, type Ref } from "vue";
import type { Point } from "@inkprep/contracts";

export function useBookZoom(scroll: Ref<HTMLElement | undefined>, practice: Ref<boolean>, levels: number[]) {
  const percent = computed(() => levels[Number(practice.value)]);
  async function zoomTo(value: number, from?: Point, to = from) {
    const el = scroll.value!;
    const box = el.getBoundingClientRect();
    const [x, y] = from ?? [box.left + el.clientWidth / 2, box.top + el.clientHeight / 2];
    // 以手指中点（按钮缩放时为视口中心）所在的纸页为基准，页间距不随纸放大。
    const frames = Array.from(el.querySelectorAll<HTMLElement>(".frame"));
    const page =
      frames.find((f) => {
        const r = f.getBoundingClientRect();
        return r.bottom >= y && (!f.nextElementSibling || r.right >= x);
      }) ?? frames.at(-1)!;
    const before = page.getBoundingClientRect();
    const u = (x - before.left) / before.width;
    const v = (y - before.top) / before.height;
    levels[Number(practice.value)] = Math.max(60, Math.min(250, value));
    await nextTick();
    const after = page.getBoundingClientRect();
    el.scrollBy(after.left + u * after.width - (to?.[0] ?? x), after.top + v * after.height - (to?.[1] ?? y));
  }
  function pinch(factor: number, from: Point, to: Point) {
    return zoomTo(percent.value * factor, from, to);
  }
  return { percent, zoomTo, pinch };
}
