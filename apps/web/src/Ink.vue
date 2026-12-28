<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, watchEffect, nextTick } from "vue";
import { PenLine, Copy, Trash2, Plus, Minus, Maximize, Check, X, LocateFixed } from "lucide-vue-next";
import type { Paper, Point, Stroke, Block } from "@inkprep/contracts";
import { blank } from "@inkprep/contracts/paper";
import { uid, clone, useStudy } from "./store";
import { useInkSelection } from "./inkSelection";
import InkToolbar from "./InkToolbar.vue";
import NewPage from "./NewPage.vue";
import { math, validFormula } from "./math";
import { bounds, clamp, touchesStroke, copyPaper } from "./inkGeometry";
const props = defineProps<{
  paper: Paper;
  area?: "annotation" | "main" | "scratch";
  infinite?: boolean;
  fixed?: boolean;
  locked?: boolean;
  label: string;
  diagnostic?: boolean;
  related?: boolean;
  book?: {
    tool: number;
    zoom: (factor: number, from: Point, to: Point) => void;
    tap?: (e: PointerEvent) => boolean;
  };
}>();
const emit = defineEmits<{ change: [paper: Paper]; diagnose: [] }>();
const s = useStudy();
const paper = computed(() => props.paper);
const inspect = computed(() => props.locked && props.diagnostic);
const tool = ref(inspect.value || props.paper.selection.length ? 3 : 0),
  color = ref(props.book ? "#244c9a" : "#272525"),
  width = ref(2.8);
watch(
  () => props.book?.tool,
  (n) => {
    if (n !== undefined) tool.value = n;
  },
  { immediate: true },
);
const svg = ref<SVGSVGElement>(),
  frame = ref<HTMLElement>(),
  w = ref(720),
  h = ref(600);
const menu = ref<HTMLElement>();
function clear() {
  editing.value = undefined;
  const p = paper.value;
  change({ ...blank(p.height), auto: p.auto, generation: p.generation + 1 });
}
const origin = ref<Point>([0, 0]),
  zoom = ref(1),
  ratio = computed(() => (props.infinite ? zoom.value : props.book ? 1 : w.value / 720));
const mobile = ref(matchMedia("(max-width: 600px)").matches);
const read = computed(() => props.locked || (props.infinite && mobile.value));
const view = computed(() =>
  props.infinite
    ? [...origin.value, w.value / ratio.value, h.value / ratio.value]
    : props.book
      ? [-60, -86, 840, 1210]
      : [0, 0, 720, shown.value.height],
);
const current = ref<Paper>(),
  shown = computed(() => current.value || paper.value);
const snapshot = () => copyPaper(paper.value);
const history: Paper[] = [],
  future: Paper[] = [];
const past = ref(0),
  ahead = ref(0);
const setPaper = (p: Paper) => {
  past.value = history.length;
  ahead.value = future.length;
  emit("change", p);
};
function change(p: Paper) {
  if (props.book) return emit("change", p);
  history.push(snapshot());
  if (history.length > 35) history.shift();
  future.length = 0;
  setPaper(p);
}
function undo(reverse = false) {
  const prev = (reverse ? future : history).pop();
  if (!prev) return;
  (reverse ? history : future).push(snapshot());
  prev.generation = Math.max(prev.generation, paper.value.generation);
  setPaper(prev);
}
const line = ref<Stroke>(),
  loop = ref<Point[]>([]);
const selection = useInkSelection(shown, ratio, !!props.infinite);
const { ids, selected, frame: outline, preview } = selection;
function inside([x, y]: Point, path: Point[]) {
  let yes = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [a, b] = path[i],
      [c, d] = path[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
}
const draw = (l: Stroke) => "M" + l.points.join(" L") + " l0.01 0.01";
// 同一笔使用落笔时的坐标系，移动过程中不反复读取正在变化的布局。
let at: (event: PointerEvent) => Point;
function startPoint(e: PointerEvent) {
  const { left, top, width } = svg.value!.getBoundingClientRect();
  const [x, y] = view.value;
  const scale = props.book ? width / view.value[2] : ratio.value;
  at = (ev) => [x + (ev.clientX - left) / scale, y + (ev.clientY - top) / scale];
  return at(e);
}
let tapStart: Point | undefined;
let pointer = -1,
  pan = false,
  last: Point = [0, 0],
  input = "";
const touches = new Map<number, Point>();
function pinch() {
  const [a, b] = [...touches.values()];
  const box = props.book ? { left: 0, top: 0 } : svg.value!.getBoundingClientRect();
  return {
    x: (a[0] + b[0]) / 2 - box.left,
    y: (a[1] + b[1]) / 2 - box.top,
    length: Math.hypot(a[0] - b[0], a[1] - b[1]),
  };
}
function down(e: PointerEvent) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (!props.infinite && read.value && !inspect.value) return;
  if (e.cancelable) e.preventDefault();
  // 笔尖落下时，舍弃手掌先触纸留下的临时点。笔未抬起前忽略其他触点。
  if (e.pointerType === "pen") {
    if (input === "touch" || touches.size) {
      selection.cancel();
      line.value = undefined;
      current.value = undefined;
      loop.value = [];
      touches.clear();
      pointer = -1;
    }
  } else if (pointer !== -1 && input === "pen") return;
  if (e.pointerType === "touch" && (props.infinite || props.book)) {
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    svg.value!.setPointerCapture(e.pointerId);
    if (touches.size > 1) {
      selection.cancel();
      line.value = undefined;
      current.value = undefined;
      loop.value = [];
      pointer = -1;
      return;
    }
  }
  if (pointer !== -1) return;
  input = e.pointerType;
  pan = tool.value === 4 || !!(props.infinite && read.value) || input === "touch";
  if (!touches.has(e.pointerId)) svg.value!.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  last = [e.clientX, e.clientY];
  tapStart = props.book?.tap && tool.value === 0 ? last : undefined;
  if (pan) return;
  const p = startPoint(e);
  current.value = snapshot();
  if (
    !props.infinite &&
    !props.fixed &&
    paper.value.auto &&
    tool.value <= 1 &&
    p[1] > paper.value.height - 36
  )
    current.value.height += 300;
  if (tool.value <= 1)
    line.value = {
      id: uid(),
      color: tool.value ? "#efbd29" : color.value,
      width: tool.value ? 16 : width.value,
      points: [p],
    };
  if (tool.value === 3 && (read.value || !selection.begin(p))) loop.value = [p];
  if (tool.value === 2) move(e);
}
function move(e: PointerEvent) {
  if (touches.size === 2 && touches.has(e.pointerId)) {
    const old = pinch();
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const next = pinch();
    const factor = next.length / Math.max(1, old.length);
    if (props.book) props.book.zoom(factor, [old.x, old.y], [next.x, next.y]);
    else scale(factor, old.x, old.y, next.x, next.y);
    return;
  }
  if (e.pointerId !== pointer) return;
  if (tapStart && Math.hypot(e.clientX - tapStart[0], e.clientY - tapStart[1]) > 5) tapStart = undefined;
  if (touches.has(pointer)) touches.set(pointer, [e.clientX, e.clientY]);
  if (pan) {
    const dx = last[0] - e.clientX,
      dy = last[1] - e.clientY;
    if (props.infinite)
      origin.value = [origin.value[0] + dx / ratio.value, origin.value[1] + dy / ratio.value];
    else (frame.value!.closest(".book-scroll, .full") ?? window).scrollBy(props.book ? dx : 0, dy);
    last = [e.clientX, e.clientY];
    return;
  }
  if (preview.value) return selection.move(at(e));
  const draft = current.value!;
  const events = e.getCoalescedEvents?.() || [];
  for (const sample of events.length ? events : [e]) {
    const p = at(sample);
    if (props.book) {
      p[0] = Math.max(-60, Math.min(780, p[0]));
      p[1] = Math.max(-86, Math.min(1124, p[1]));
    } else if (!props.infinite) {
      p[0] = clamp(p[0], 720);
      if (!props.fixed && draft.auto && line.value && p[1] > draft.height - 36) draft.height += 300;
      p[1] = clamp(p[1], draft.height + (props.fixed ? 0 : 15));
    }
    if (line.value) line.value.points.push(p);
    else if (tool.value === 3) loop.value.push(p);
    else if (tool.value === 2)
      draft.strokes = draft.strokes.filter((l) => !touchesStroke(p, l, 12 / ratio.value));
  }
}
function end(e: PointerEvent) {
  touches.delete(e.pointerId);
  if (pointer !== e.pointerId) return;
  pointer = -1;
  if (tapStart && e.type === "pointerup" && props.book?.tap?.(e)) {
    current.value = undefined;
    line.value = undefined;
    return;
  }
  if (pan) return;
  const p = current.value!;
  if (line.value) {
    p.strokes.push(line.value);
    p.selection = [];
  }
  if (preview.value) {
    if (!selection.finish(p)) {
      current.value = undefined;
      return;
    }
  } else if (tool.value === 3)
    p.selection = p.strokes.filter((l) => l.points.some((pt) => inside(pt, loop.value))).map((l) => l.id);
  if (tool.value === 2) p.selection = p.selection.filter((id) => p.strokes.some((l) => l.id === id));
  current.value = undefined;
  line.value = undefined;
  loop.value = [];
  if (inspect.value) emit("change", p);
  else change(p);
}
function scale(factor: number, cx = w.value / 2, cy = h.value / 2, tx = cx, ty = cy) {
  const [x, y] = origin.value,
    z = zoom.value;
  zoom.value = Math.min(6, Math.max(Math.min(0.1, z), z * factor));
  origin.value = [x + cx / z - tx / zoom.value, y + cy / z - ty / zoom.value];
}
function sizes() {
  return Array.from(frame.value!.querySelectorAll<HTMLElement>(".block"));
}
function fit() {
  const b = bounds(paper.value.strokes, paper.value.objects, sizes());
  if (!b) {
    zoom.value = 1;
    origin.value = [0, 0];
    return;
  }
  zoom.value = Math.min(1, (w.value - 48) / (b.width || 1), (h.value - 48) / (b.height || 1));
  origin.value = [
    (b.left + b.right - w.value / zoom.value) / 2,
    (b.top + b.bottom - h.value / zoom.value) / 2,
  ];
}
let resizeY = 0,
  startHeight = 0,
  minHeight = 200;
// 手掌碰到公式或虚线时，不接管正在书写的笔。只有开始拖动的触点可以结束它。
function beginDrag(e: PointerEvent) {
  if (read.value || pointer !== -1 || (e.pointerType === "mouse" && e.button !== 0)) return false;
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  input = e.pointerType;
  current.value = snapshot();
  return true;
}
function resize(e: PointerEvent) {
  if (pointer !== e.pointerId || !current.value) return;
  const p = current.value;
  p.height = Math.max(minHeight, startHeight + (e.clientY - resizeY) / ratio.value);
}
function beginResize(e: PointerEvent) {
  if (!beginDrag(e)) return;
  resizeY = e.clientY;
  startHeight = paper.value.height;
  const b = bounds(paper.value.strokes, paper.value.objects, sizes());
  minHeight = Math.max(200, (b?.bottom ?? 0) + 10);
}
function drop(e: PointerEvent) {
  if (pointer !== e.pointerId || !current.value) return;
  pointer = -1;
  change(current.value);
  current.value = undefined;
}
const editing = ref<Block>();
const editor = ref<HTMLElement>();
watch(editing, async (b) => {
  if (b) {
    await nextTick();
    editor.value?.focus({ preventScroll: true });
    editor.value?.scrollIntoView({ block: "nearest" });
  }
});
watchEffect(
  (cleanup) => {
    if (current.value || editing.value) cleanup(s.holdDraft());
  },
  { flush: "sync" },
);
const invalid = computed(
  () => editing.value?.kind === "latex" && !!editing.value.value.trim() && !validFormula(editing.value.value),
);
function add(kind: Block["kind"]) {
  const [x, y, a, b] = view.value;
  const selection = bounds(selected.value);
  const box = frame.value!.getBoundingClientRect();
  const topEdge = Math.max(0, menu.value!.getBoundingClientRect().bottom - box.top);
  const visible = Math.max(0, Math.min(box.height, innerHeight - box.top - 80) - topEdge);
  const start = props.infinite ? y + b * 0.25 : (topEdge + visible * 0.25) / ratio.value;
  let left = selection?.left ?? x + a * 0.2,
    top = selection ? selection.bottom + 24 : start;
  if (!props.infinite) left = clamp(left, 480);
  const blocks = sizes();
  shown.value.objects.forEach((obj, i) => {
    const height = blocks[i].offsetHeight;
    if (Math.abs(left - obj.x) < 260 && top < obj.y + height && top + 50 > obj.y) top = obj.y + height + 12;
  });
  if (props.fixed) top = clamp(top, paper.value.height - 54);
  editing.value = {
    id: uid(),
    kind,
    x: left,
    y: top,
    source: [...shown.value.selection],
    value: "",
    revision: s.sheet!.revision,
  };
}
async function place() {
  const p = snapshot(),
    b = editing.value!;
  b.value = b.value.trim();
  if (!b.value || invalid.value) return;
  const block = clone(b);
  const previous = p.objects.findIndex((x) => x.id === b.id);
  const index = previous < 0 ? p.objects.length : previous;
  p.objects[index] = block;
  editing.value = undefined;
  current.value = p;
  await nextTick();
  const el = sizes()[index];
  if (!props.infinite) {
    block.x = clamp(block.x, 720 - el.offsetWidth);
    if (props.fixed) block.y = clamp(block.y, p.height - el.offsetHeight);
    else p.height = Math.max(p.height, block.y + el.offsetHeight + 12);
  }
  current.value = undefined;
  change(p);
  await nextTick();
  if (props.infinite || !el.isConnected) return;
  const box = el.getBoundingClientRect();
  if (box.top < menu.value!.getBoundingClientRect().bottom || box.bottom > innerHeight - 80)
    el.scrollIntoView({ block: "center" });
}
let offset: Point = [0, 0];
function drag(e: PointerEvent, b: Block) {
  if (!beginDrag(e)) return;
  const p = startPoint(e);
  offset = [p[0] - b.x, p[1] - b.y];
}
function shift(e: PointerEvent, b: Block) {
  if (pointer !== e.pointerId || !current.value) return;
  const [x, y] = at(e);
  const block = current.value.objects.find((a) => a.id === b.id)!;
  const el = e.currentTarget as HTMLElement;
  block.x = props.infinite ? x - offset[0] : clamp(x - offset[0], 720 - el.offsetWidth);
  block.y = props.infinite ? y - offset[1] : clamp(y - offset[1], current.value.height - el.offsetHeight);
}
let initial = true;
function measure({ width, height }: { width: number; height: number }) {
  if (width < 48 || height < 48) return;
  if (!initial && props.infinite)
    origin.value = [
      origin.value[0] + (w.value - width) / zoom.value / 2,
      origin.value[1] + (h.value - height) / zoom.value / 2,
    ];
  w.value = width;
  h.value = height;
  mobile.value = matchMedia("(max-width: 600px)").matches;
  if (initial && props.infinite) fit();
  initial = false;
}
const observer = new ResizeObserver(([entry]) => measure(entry.contentRect));
onMounted(() => {
  measure({ width: frame.value!.clientWidth, height: frame.value!.clientHeight });
  observer.observe(frame.value!);
});
onUnmounted(() => observer.disconnect());
const excerpt = ref(false);
const canExcerpt = computed(() => {
  const attempt = s.sheet?.attempt;
  return (
    !props.related &&
    !read.value &&
    !s.guest &&
    props.area &&
    attempt &&
    (attempt.mode !== "review" || attempt.finished)
  );
});
watch(
  () => paper.value.selection.join(),
  () => {
    excerpt.value = false;
  },
);
</script>
<template>
  <div class="ink" :class="{ questionInk: fixed, slack: !fixed && !infinite && !shown.auto }">
    <div v-if="!book" class="inkMenu" ref="menu">
      <InkToolbar
        :label="label"
        :infinite="infinite"
        :inspect="inspect"
        :read="read"
        :space="w"
        :past="past"
        :ahead="ahead"
        v-model:tool="tool"
        v-model:color="color"
        v-model:width="width"
        @undo="undo()"
        @redo="undo(true)"
        @clear="clear"
        @insert="add"
      >
        <div class="zoomTools" v-if="infinite">
          <button aria-label="缩小" @click="scale(0.8)"><Minus /></button>
          {{ Math.round(zoom * 100) }}%
          <button aria-label="放大" @click="scale(1.25)"><Plus /></button>
          <button aria-label="显示全部" title="显示全部" @click="fit"><Maximize /></button>
          <button
            aria-label="回到原点"
            @click="
              zoom = 1;
              origin = [0, 0];
            "
          >
            <LocateFixed />
          </button>
        </div>
      </InkToolbar>
      <div class="inkDetails">
        <div class="row wrap selectActions" v-if="(!read || inspect) && selected.length">
          <span>已圈选 {{ selected.length }} 笔</span>
          <template v-if="!read">
            <button
              title="复制一份"
              aria-label="复制选区"
              @click="
                change(selection.duplicate());
                tool = 3;
              "
            >
              <Copy />
            </button>
            <button title="移除选区" aria-label="移除选区" @click="change(selection.remove())">
              <Trash2 />
            </button>
          </template>
          <button v-if="canExcerpt" @click="excerpt = !excerpt">
            {{ excerpt ? "取消摘录" : "摘录到笔记" }}
          </button>
          <button v-if="diagnostic" @click="emit('diagnose')">检查这一步</button>
          <button
            @click="
              inspect ? emit('change', { ...paper, selection: [] }) : change({ ...paper, selection: [] })
            "
          >
            取消圈选
          </button>
        </div>
        <NewPage v-if="canExcerpt && excerpt" class="note" :area="area" />
        <div v-if="editing" class="note">
          <label>
            {{ editing.kind === "latex" ? "LaTeX 公式" : "文字" }}
            <textarea
              v-if="editing.kind === 'text'"
              ref="editor"
              v-model="editing.value"
              rows="2"
              maxlength="2500"
            />
            <input
              v-else
              ref="editor"
              v-model="editing.value"
              maxlength="2500"
              @keydown.enter="!$event.isComposing && place()"
            />
          </label>
          <div v-if="editing.kind === 'latex'" v-html="math(editing.value)"></div>
          <p v-if="invalid">公式还没写完整，请检查括号或命令。</p>
          <button :disabled="invalid || !editing.value.trim()" @click="place">
            <Check />
            放到画布
          </button>
          <button @click="editing = undefined">
            <X />
            取消
          </button>
          <button
            v-if="paper.objects.some((b) => b.id === editing?.id)"
            @click="
              change({ ...paper, objects: paper.objects.filter((b) => b.id !== editing?.id) });
              editing = undefined;
            "
          >
            移除
          </button>
        </div>
      </div>
    </div>
    <div
      class="paper"
      ref="frame"
      :class="{ infinite, fixed }"
      :style="infinite ? { height: 'max(440px, 68dvh)' } : { aspectRatio: view[2] + ' / ' + view[3] }"
    >
      <slot :scale="ratio" />
      <svg
        class="surface"
        :aria-label="label"
        ref="svg"
        :viewBox="view.join(' ')"
        :style="{
          pointerEvents: fixed && read ? 'none' : undefined,
          touchAction: infinite || inspect || !read ? 'none' : 'pan-y',
          cursor: tool === 4 || (infinite && read) ? 'grab' : undefined,
        }"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @lostpointercapture="end"
        @contextmenu.prevent
      >
        <g fill="none" stroke-linejoin="round" stroke-linecap="round">
          <path
            v-for="l in shown.strokes"
            :key="l.id"
            v-memo="[l, ids.has(l.id), ids.has(l.id) && preview]"
            :transform="ids.has(l.id) ? preview : undefined"
            :d="draw(l)"
            :stroke="ids.has(l.id) ? '#7663ed' : l.color"
            :stroke-opacity="l.width === 16 ? 0.42 : 1"
            :stroke-width="l.width"
          />
          <path
            v-if="line"
            :d="draw(line)"
            :stroke="line.color"
            :stroke-width="line.width"
            :opacity="line.width === 16 ? 0.42 : 1"
          />
          <rect
            v-if="outline && tool === 3 && !read"
            v-bind="outline"
            :transform="preview"
            rx="10"
            stroke="#7663ed"
            stroke-dasharray="6 5"
            stroke-width="1.35"
            vector-effect="non-scaling-stroke"
            style="cursor: move"
          />
          <polygon
            v-if="loop.length"
            :points="loop.join(' ')"
            stroke="#7067da"
            stroke-dasharray="6 4"
            stroke-width="2"
          />
        </g>
      </svg>
      <div
        class="block"
        v-for="b in shown.objects"
        :key="b.id"
        :style="{
          pointerEvents: read || book ? 'none' : undefined,
          transform:
            'translate(' +
            (b.x - view[0]) * ratio +
            'px,' +
            (b.y - view[1]) * ratio +
            'px) scale(' +
            ratio +
            ')',
        }"
        @pointerdown="drag($event, b)"
        @pointermove="shift($event, b)"
        @pointerup="drop"
        @pointercancel="drop"
        @dblclick="!read && !book && (editing = clone(b))"
      >
        <span v-if="b.kind === 'text'">{{ b.value }}</span>
        <span v-else v-html="math(b.value)"></span>
        <button
          v-if="!read && !book"
          class="plain"
          aria-label="编辑内容"
          @pointerdown.stop
          @click="editing = clone(b)"
        >
          <PenLine :size="14" />
        </button>
      </div>
    </div>
    <div v-if="!book && !infinite && !fixed && !read" class="extend">
      <button @click="change({ ...paper, height: paper.height + 300 })">
        <Plus />
        增加空白
      </button>
      <button
        class="grip"
        aria-label="调整留白"
        @pointerdown="beginResize"
        @pointermove="resize"
        @pointerup="drop"
        @pointercancel="drop"
      />
      <label>
        <input type="checkbox" :checked="paper.auto" @change="change({ ...paper, auto: !paper.auto })" />
        自动扩展
      </label>
    </div>
  </div>
</template>
