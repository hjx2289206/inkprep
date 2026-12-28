<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import {
  ArrowLeft,
  ArrowRight,
  List,
  PenLine,
  Highlighter,
  Eraser,
  Undo2,
  X,
  Lightbulb,
  Plus,
  Minus,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
} from "lucide-vue-next";
import type { Item, Paper } from "@inkprep/contracts";
import { useStudy } from "./store";
import { useBookZoom } from "./bookZoom";
import { useWorkbook } from "./workbook";
import MathText from "./MathText.vue";
import Ink from "./Ink.vue";
import { math } from "./math";
import { pagePaper, type Piece } from "./bookPages";
import { sections } from "./learning";

const s = useStudy();
const { item, lesson: book, margin: marginId } = s.reading!;
const q = s.overview!.items.find((t) => t.id === item)!;
const chapter = s.overview!.items.filter((t) => t.course === q.course && t.chapter === q.chapter);
const topics = sections(chapter);
const exercises = chapter.filter((t) => t.topic === q.topic);
const index = topics.findIndex((t) => t.topic === q.topic);
const title = q.chapter === "函数极限" ? "函数与极限" : q.chapter;
const {
  acting,
  draft,
  sheet,
  margin,
  record,
  pages,
  canUndo,
  viewSubmitted,
  isOriginal,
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
} = useWorkbook(exercises, marginId);
const dialog = ref<HTMLDialogElement>(),
  scroll = ref<HTMLElement>();
const tool = ref(0),
  menu = ref(false),
  options = ref(false);
const practice = ref(!!s.reading?.practice);
const positions = [
  { left: 0, top: 0 },
  { left: 0, top: 0 },
];
const tools = [PenLine, Highlighter, Eraser],
  labels = ["笔", "荧光笔", "橡皮擦"];
const point = ref(4),
  distance = ref(0.65);
const near = computed(() => Number(distance.value.toFixed(2)));
const pageWidth = 840,
  pageHeight = 1210;
const width = ref(innerWidth);
const single = ref(true);
const { percent, zoomTo, pinch } = useBookZoom(scroll, practice, s.reading!.zoom);
const double = computed(
  () => practice.value && pages.value.length > 1 && !single.value && width.value >= 1120,
);
const scale = computed(
  () =>
    (percent.value / 100) *
    Math.min(
      1,
      (width.value - (double.value ? 44 : width.value < 650 ? 0 : 28)) / (double.value ? 2 : 1) / pageWidth,
    ),
);
const frame = computed(() => ({
  width: pageWidth * scale.value + "px",
  height: pageHeight * scale.value + "px",
}));
const resize = new ResizeObserver(([e]) => (width.value = e.contentRect.width));
const number = (t: Item) => exercises.indexOf(t) + 1;
const finished = (t: Item) => !!record(t)?.finished;
const solution = computed(() => current.value?.attempt);
async function show(toPractice: boolean) {
  if (practice.value === toPractice || !scroll.value) return;
  positions[Number(practice.value)] = { left: scroll.value.scrollLeft, top: scroll.value.scrollTop };
  feedback.value = undefined;
  menu.value = options.value = false;
  practice.value = toPractice;
  await nextTick();
  scroll.value?.scrollTo(positions[Number(toPractice)]);
}
function pick(e: PointerEvent) {
  const choices = scroll.value?.querySelectorAll<HTMLButtonElement>(".problem .choices button:enabled") ?? [];
  for (const el of choices) {
    const r = el.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      el.click();
      return true;
    }
  }
  return false;
}
async function mark(parts: Piece[], paper: Paper) {
  if (tool.value === 2) {
    const kept = new Set(paper.strokes.map((l) => l.id));
    erase(
      parts,
      new Set(
        pagePaper(parts, draft)
          .strokes.filter((l) => !kept.has(l.id))
          .map((l) => l.id),
      ),
    );
    return;
  }
  const line = paper.strokes.at(-1);
  if (!line) return;
  const t = write(parts, line);
  if (!t) return;
  const top = () =>
    scroll.value?.querySelector('[data-question="' + number(t) + '"]')?.getBoundingClientRect().top;
  const before = top();
  await nextTick();
  if (before !== undefined) scroll.value?.scrollBy(0, (top() ?? before) - before);
}
async function leave(next?: Item) {
  if (!(await saved()) || s.busy) return;
  if (next) await s.readLesson(next.id, practice.value);
  else s.reading = undefined;
}
async function detail(t: Item) {
  if (!(await saved())) return;
  const a = record(t);
  if (a?.finished) await s.history(a.id);
  else await s.run({ type: "open", item: t.id, mode: "book" }, true);
}
function escape() {
  if (menu.value || options.value || feedback.value) {
    menu.value = options.value = false;
    feedback.value = undefined;
  } else void leave();
}
onMounted(() => {
  dialog.value!.showModal();
  resize.observe(scroll.value!);
});
onUnmounted(() => resize.disconnect());
</script>
<template>
  <dialog ref="dialog" class="reader" aria-label="知识讲解与例题" @cancel.prevent="escape">
    <div class="barline row">
      <button class="plain" :aria-label="s.sheet ? '回到练习' : '合上讲义'" @click="leave()">
        <ArrowLeft />
      </button>
      <button
        class="plain contents"
        aria-label="本章目录"
        @click="
          menu = !menu;
          options = false;
        "
      >
        <List />
        <span>{{ q.course }}</span>
      </button>
      <div class="zoom row">
        <button
          class="plain"
          aria-label="缩小书页"
          :disabled="percent <= 60"
          @click="zoomTo(Math.round(percent) - 10)"
        >
          <Minus />
        </button>
        <button class="plain" aria-label="恢复默认缩放" title="恢复默认缩放" @click="zoomTo(100)">
          {{ Math.round(percent) }}%
        </button>
        <button
          class="plain"
          aria-label="放大书页"
          :disabled="percent >= 250"
          @click="zoomTo(Math.round(percent) + 10)"
        >
          <Plus />
        </button>
      </div>
      <div class="modes row" aria-label="学习方式">
        <button class="plain" :aria-pressed="!practice" @click="show(false)">讲解</button>
        <button class="plain" :aria-pressed="practice" @click="show(true)">练习</button>
      </div>
      <div class="pens row">
        <button
          v-for="(icon, i) in tools"
          :key="i"
          :aria-label="labels[i]"
          :aria-pressed="tool === i"
          class="plain"
          @click="tool = i"
        >
          <component :is="icon" />
        </button>
        <button
          class="plain"
          :disabled="acting || !!s.pendingSubmit || !canUndo(practice)"
          aria-label="撤销"
          @click="undo(practice)"
        >
          <Undo2 />
        </button>
      </div>
      <button
        class="plain"
        aria-label="书页设置"
        @click="
          options = !options;
          menu = false;
        "
      >
        <MoreHorizontal />
      </button>
    </div>
    <div v-if="menu || options" class="shade" @click="menu = options = false" />
    <div v-if="menu" class="fly directory">
      <small>第一章</small>
      <h2>{{ title }}</h2>
      <button
        v-for="(t, n) in topics"
        :key="t.id"
        class="line"
        :aria-current="n === index ? 'page' : undefined"
        @click="
          menu = false;
          n === index ? scroll?.scrollTo(0, 0) : leave(t);
        "
      >
        <em>1.{{ n + 1 }}</em>
        {{ t.topic }}
        <ChevronRight class="right" />
      </button>
    </div>
    <div v-if="options" class="fly settings">
      <label>
        <input type="checkbox" v-model="auto" />
        自动扩展书写空间
      </label>
      <label v-if="width >= 1120 && practice && pages.length > 1">
        <input type="checkbox" :checked="!single" @change="single = !single" />
        双页并排
      </label>
      <div>
        <div class="row">
          书页缩放 {{ Math.round(percent) }}%
          <button class="plain right" @click="zoomTo(100)">还原</button>
        </div>
        <input
          type="range"
          min="60"
          max="250"
          step="1"
          aria-label="书页缩放"
          :value="Math.round(percent)"
          @input="zoomTo(($event.target as HTMLInputElement).valueAsNumber)"
        />
      </div>
      <small>{{ pending.size ? "书写内容等待保存" : s.status }}</small>
    </div>
    <div class="book-scroll" ref="scroll">
      <div
        class="spread"
        :inert="acting || !!s.pendingSubmit"
        :class="{ double }"
        :style="{ '--scale': scale, '--width': frame.width }"
      >
        <section v-if="!practice" class="frame" :style="frame">
          <div class="leaf">
            <div class="running">
              <span>第一章　{{ title }}</span>
              <span>{{ q.course }}</span>
            </div>
            <Ink
              class="sheet-ink"
              fixed
              :paper="margin.draft.main"
              :book="{ tool, zoom: pinch }"
              label="讲义批注"
              @change="apply([{ area: 'main', paper: $event }])"
            >
              <div
                class="lesson"
                :class="{ illustrated: book.figure, compact: margin.draft.print === 'compact' }"
              >
                <div class="chapter">1.{{ index + 1 }}　{{ q.topic }}</div>
                <h2>{{ book.title }}</h2>
                <MathText :text="book.idea" />
                <figure v-if="book.figure === 'limit'">
                  <svg
                    viewBox="0 0 328 205"
                    role="img"
                    aria-label="函数图像，空心点在一和二，实心点表示一处的函数值"
                  >
                    <path
                      d="M15 172H312l-6 -3m6 3 -6 3M100 193V9l-3 6m3 -6 3 6"
                      stroke="currentColor"
                      fill="none"
                    />
                    <path d="M44 172L268 28" stroke="currentColor" fill="none" stroke-width="1.8" />
                    <path
                      d="M100 100H156V172"
                      fill="none"
                      stroke="currentColor"
                      stroke-dasharray="4 4"
                      opacity=".55"
                    />
                    <path
                      :d="'M156 100V' + (172 - point * 36)"
                      stroke="var(--purple)"
                      stroke-dasharray="3 3"
                    />
                    <text x="315" y="185">x</text>
                    <text x="83" y="14">y</text>
                    <text x="84" y="187">0</text>
                    <text x="152" y="187">1</text>
                    <text x="83" y="105">2</text>
                    <text x="220" y="80">y = x + 1</text>
                    <circle
                      cx="156"
                      cy="100"
                      r="5"
                      stroke="currentColor"
                      fill="var(--paper)"
                      stroke-width="1.8"
                    />
                    <circle
                      v-for="k in [-1, 1]"
                      :key="k"
                      :cx="156 + k * near * 56"
                      :cy="100 - k * near * 36"
                      r="3.6"
                      fill="#bb772a"
                    />
                    <circle cx="156" :cy="172 - point * 36" r="5" fill="var(--purple)" />
                    <text x="168" :y="175 - point * 36" fill="var(--purple)">f(1) = {{ point }}</text>
                  </svg>
                  <figcaption>
                    <b>试一试</b>
                    <label>
                      让两边的 x 靠近 1
                      <input
                        type="range"
                        min="0.01"
                        max="0.95"
                        step="0.01"
                        dir="rtl"
                        v-model.number="distance"
                      />
                    </label>
                    <small>左侧函数值 {{ (2 - near).toFixed(2) }}　右侧 {{ (2 + near).toFixed(2) }}</small>
                    <button @click="point = point === 4 ? 1 : 4">
                      把实心点移到 {{ point === 4 ? 1 : 4 }}
                    </button>
                  </figcaption>
                </figure>
                <div class="rule"><MathText :text="book.rule" /></div>
                <div class="example">
                  <b>例 {{ index + 1 }}</b>
                  <MathText :text="book.example" />
                </div>
                <div class="step" v-for="(step, i) in book.steps" :key="i">
                  <span>{{ i + 1 }}</span>
                  <div><MathText :text="step" /></div>
                </div>
              </div>
            </Ink>
            <div class="folio">1.{{ index + 1 }}　 /　01</div>
          </div>
        </section>
        <template v-else>
          <section class="frame practice" v-for="(parts, n) in pages" :key="n" :style="frame">
            <div class="leaf">
              <div class="running practicing">
                <span>1.{{ index + 1 }}　{{ q.topic }}</span>
                <span>{{ q.topic === "章末综合" ? "章末练习" : "课后练习" }}</span>
              </div>
              <div
                class="problem"
                :data-question="number(t)"
                v-for="{ item: t, offset, height, last, top, start } in parts"
                :style="{ height: start - top + height + (last ? 54 : 0) + 'px' }"
                :key="t.id + '-' + offset"
                :aria-label="'第 ' + number(t) + ' 题'"
              >
                <div class="qhead">
                  <b>{{ String(number(t)).padStart(2, "0") }}{{ offset ? "　续" : "" }}</b>
                  <button
                    class="plain right"
                    v-if="!finished(t)"
                    :disabled="s.busy || s.offline"
                    @click="sheet(t)?.attempt?.hints.length ? (feedback = t) : act(t, 'hint')"
                  >
                    <Lightbulb />
                    提示
                  </button>
                  <button v-else-if="!sheet(t)" class="plain right" @click="viewSubmitted(t, true)">
                    回看原稿
                  </button>
                  <button
                    v-else
                    class="plain right"
                    :class="{ resume: isOriginal(t) }"
                    @click="viewSubmitted(t, !isOriginal(t))"
                  >
                    {{ isOriginal(t) ? "继续批注" : "交卷原稿" }}
                  </button>
                </div>
                <div
                  v-if="!offset"
                  class="typeset"
                  :class="{
                    short: draft(t).annotation.height === 160,
                    compact: draft(t).print === 'compact',
                  }"
                >
                  <h2>{{ t.title }}</h2>
                  <div v-html="math(t.formula)" />
                  <div v-if="t.options" class="choices">
                    <button
                      v-for="(opt, i) in t.options"
                      :key="i"
                      :disabled="finished(t)"
                      :aria-pressed="draft(t).answer === 'ABCD'[i]"
                      @click="answer(t, 'ABCD'[i])"
                    >
                      <span>{{ "ABCD"[i] }}　{{ opt }}</span>
                    </button>
                  </div>
                </div>
                <div class="footline row" v-if="last">
                  <button
                    v-if="!finished(t) || (sheet(t) && !isOriginal(t))"
                    class="plain"
                    :aria-label="'第 ' + number(t) + ' 题增加空白'"
                    @click="expand(t)"
                  >
                    <Plus />
                  </button>
                  <template v-if="!finished(t)">
                    <span v-if="t.options" class="picked right">
                      {{ draft(t).answer ? "已选 " + draft(t).answer : "轻点选项作答" }}
                    </span>
                    <button v-else-if="t.kind === 'written'" class="plain right" @click="detail(t)">
                      检查步骤
                    </button>
                    <input
                      class="right"
                      v-else
                      :value="draft(t).answer"
                      :aria-label="'第 ' + number(t) + ' 题答案'"
                      :placeholder="t.kind === 'integer' ? '填写整数' : '填写整数或分数'"
                      @input="answer(t, ($event.target as HTMLInputElement).value)"
                      @keyup.enter="act(t, 'submit')"
                    />
                    <button class="verify" :disabled="s.busy || s.offline" @click="act(t, 'submit')">
                      {{ t.kind === "written" ? "交卷" : "核对" }}
                    </button>
                  </template>
                  <template v-else-if="sheet(t)?.solution">
                    <span v-if="draft(t).answer && t.kind !== 'written'" class="picked">
                      我的答案　{{ draft(t).answer }}
                    </span>
                    <span v-if="isOriginal(t)" class="right picked">原稿只读</span>
                    <button v-else class="plain right" @click="detail(t)">单题订正</button>
                    <button class="plain" @click="feedback = t">
                      查看解法
                      <ChevronRight />
                    </button>
                  </template>
                  <button v-else class="plain right" @click="viewSubmitted(t, false)">
                    查看作答与批注
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div class="folio">—　{{ n + 1 }}　—</div>
              <Ink
                class="sheet-ink"
                fixed
                :book="{ tool, tap: pick, zoom: pinch }"
                :label="'练习纸 ' + (n + 1)"
                :paper="pagePaper(parts, draft)"
                @change="mark(parts, $event)"
              />
            </div>
          </section>
        </template>
      </div>
      <div class="next row">
        <button v-if="index > 0" class="plain" @click="leave(topics[index - 1])">
          <ChevronLeft />
          上一节
        </button>
        <button class="right" v-if="topics[index + 1]" aria-label="下一节" @click="leave(topics[index + 1])">
          下一节　{{ topics[index + 1].topic }}
          <ArrowRight />
        </button>
        <button class="right" v-else @click="leave()">
          读完本章
          <ArrowRight />
        </button>
      </div>
    </div>
    <div v-if="feedback" class="shade" @click="feedback = undefined" />
    <div v-if="feedback" class="fly help">
      <button aria-label="关闭讲解" class="plain right" @click="feedback = undefined">
        <X />
      </button>
      <template v-if="solution">
        <small>第 {{ number(feedback) }} 题</small>
        <template v-if="solution.finished">
          <h2>
            {{
              solution.skipped
                ? "一起看解法"
                : solution.correct === null
                  ? "已交卷"
                  : solution.correct
                    ? "答对了"
                    : "再看一下这一步"
            }}
          </h2>
          <MathText v-if="current?.solution" :text="current.solution" />
          <p v-if="s.overview!.due[feedback.id]">
            {{ s.guest ? "体验结束后，复习安排会清除。" : "已安排隔天复习。" }}
          </p>
        </template>
        <template v-else>
          <h3>提示 {{ solution.hints.length }} / {{ feedback.hintCount }}</h3>
          <div v-for="(hint, i) in solution.hints" :key="i">
            <p>{{ typeof hint === "string" ? hint : hint.text }}</p>
            <MathText v-if="typeof hint !== 'string' && hint.formula" :text="'$$' + hint.formula + '$$'" />
          </div>
          <div class="row wrap">
            <button
              v-if="solution.hints.length < (feedback.hintCount ?? 0)"
              :disabled="s.busy"
              @click="act(feedback, 'hint')"
            >
              再提示一步
            </button>
            <button class="plain" :disabled="s.busy" @click="act(feedback, 'submit', true)">
              结束本题，看解法
            </button>
          </div>
        </template>
      </template>
    </div>
    <button class="toast" v-if="s.notice" @click="s.notice = ''">
      {{ s.notice }}
      <X />
    </button>
  </dialog>
</template>
<style scoped>
.reader {
  --accent: #11635c;
  --gold: #896431;
  background: #eaeae4;
  color: var(--ink);
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  border: 0;
  padding: 0;
  overflow: hidden;
}
.dark .reader {
  --accent: #8ad6c8;
  --gold: #dcb87b;
  background: var(--bg);
}
.reader[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.barline {
  padding: 6px 20px;
  gap: 10px;
  background: var(--paper);
  border-bottom: 1px solid var(--line);
}
.barline button {
  min-width: 40px;
  height: 42px;
}
.barline .contents {
  font: 600 18px var(--serif);
}
.barline svg {
  width: 21px;
  height: 21px;
}
.zoom {
  gap: 0;
  border-left: 1px solid var(--line);
  padding-left: 8px;
  color: var(--muted);
}
.zoom button {
  padding-inline: 4px;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.zoom button:nth-child(2) {
  width: 54px;
}
.zoom svg {
  width: 18px;
}
.settings input[type="range"] {
  width: 100%;
  accent-color: var(--accent);
  padding-inline: 0;
}
.pens {
  margin-left: auto;
  gap: 5px;
}
.pens button[aria-pressed="true"] {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 10%, var(--paper));
}
.modes {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  gap: 14px;
}
.modes button {
  font: 600 19px var(--serif);
  color: var(--muted);
  border-radius: 0;
}
.modes button[aria-pressed="true"] {
  color: var(--accent);
  box-shadow: 0 3px var(--accent);
}
.book-scroll {
  overflow: auto;
  overscroll-behavior: contain;
  overflow-anchor: none;
}
.spread {
  display: grid;
  grid-template-columns: var(--width);
  justify-content: center;
  width: max-content;
  margin-inline: auto;
  gap: 16px;
  margin-top: 14px;
}
.spread.double {
  grid-template-columns: repeat(2, var(--width));
}
.frame {
  overflow: clip;
  position: relative;
  box-shadow: 0 2px 7px #1c1c120d;
  contain: layout paint;
}
.leaf {
  width: 840px;
  height: 1210px;
  position: relative;
  padding: 0 60px;
  background: var(--paper);
  transform-origin: 0 0;
  transform: scale(var(--scale));
  font-family: var(--serif);
}
.running {
  height: 62px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 24px;
  display: flex;
  align-items: end;
  justify-content: space-between;
  padding-bottom: 10px;
  font-size: 18px;
  font-weight: 600;
  color: var(--muted);
}
.running.practicing {
  font: 600 21px var(--serif);
  color: var(--ink);
  border-color: color-mix(in srgb, var(--gold) 50%, transparent);
}
.running.practicing span:last-child {
  font-size: 17px;
  color: var(--gold);
}
.running span:last-child {
  color: var(--accent);
}
.folio {
  position: absolute;
  bottom: 24px;
  left: 0;
  right: 0;
  text-align: center;
  font: italic 17px Georgia;
  color: var(--muted);
}
.leaf :deep(.questionInk),
.leaf :deep(.answers) {
  max-width: none;
}
.leaf .sheet-ink {
  position: absolute;
  inset: 0;
  max-width: none;
}
.sheet-ink :deep(.paper.fixed) {
  background: transparent;
}
.folio {
  pointer-events: none;
}
.lesson {
  position: absolute;
  inset: 86px 60px 84px;
  font-size: 22px;
  line-height: 1.83;
}
.lesson.illustrated .rule {
  margin: 12px 0 14px;
}
.lesson.illustrated {
  font-size: 20px;
  line-height: 1.58;
}
.chapter {
  color: var(--accent);
  font-size: 20px;
  font-weight: bold;
  letter-spacing: 1.4px;
}
.lesson h2 {
  font: 700 36px/1.4 var(--serif);
  margin: 8px 0 16px;
}
.lesson :deep(p) {
  color: inherit;
  font: inherit;
  margin: 8px 0;
}
.lesson :deep(.equation) {
  font-size: 1em;
  background: none;
  border: none;
  margin: 7px 0;
  padding: 0;
}
.lesson :deep(.katex) {
  font-size: 1.12em;
}
.lesson :deep(.katex-display) {
  margin: 9px 0;
}
.rule {
  border-left: 3px solid #b58b48;
  padding: 5px 19px;
  background: color-mix(in srgb, #e5c789 15%, transparent);
  margin: 18px 0 25px;
}
.example {
  display: flex;
  align-items: center;
  gap: 19px;
  margin-bottom: 14px;
  font-size: 1.08em;
}
.example b {
  color: var(--paper);
  background: var(--accent);
  padding: 1px 12px;
  border-radius: 3px;
  white-space: nowrap;
}
.step {
  display: grid;
  grid-template-columns: 30px 1fr;
  gap: 8px;
  margin: 7px 0;
}
.step span {
  color: var(--gold);
  font: italic 22px Georgia;
  margin-top: 13px;
}
figcaption b {
  color: var(--accent);
}
figcaption {
  position: relative;
  z-index: 2;
}
figure {
  display: flex;
  justify-content: space-evenly;
  align-items: center;
  margin: 6px 0;
}
figure svg {
  width: 268px;
  font: italic 14px Georgia;
}
figure text:not([fill]) {
  fill: currentColor;
}
figcaption,
figcaption label {
  display: grid;
  gap: 6px;
  font: 17px/1.65 system-ui;
}
figcaption input {
  padding: 0;
  accent-color: var(--accent);
  height: 30px;
}
figcaption button {
  font-size: 17px;
}
.lesson.compact {
  font-size: 17px;
  line-height: 1.8;
}
.lesson.compact h2 {
  font-size: 25px;
}
.lesson.compact .chapter,
.lesson.compact .step span {
  font-size: 16px;
}
.lesson.compact .example {
  font-size: inherit;
}
.lesson.compact :deep(.katex) {
  font-size: 1.04em;
}
.lesson.compact figcaption,
.lesson.compact figcaption label,
.lesson.compact figcaption button,
.lesson.compact .example b {
  font-size: 15px;
}
.problem {
  position: relative;
}
.qhead,
.footline {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}
.qhead {
  top: 0;
  height: 42px;
}
.qhead b {
  font: 700 17px Georgia;
  color: var(--accent);
}
.qhead button,
.footline button,
.footline input {
  position: relative;
  z-index: 2;
  font-size: 15px;
  height: 44px;
}
.qhead button,
.footline button {
  color: var(--accent);
  border: none;
  background: transparent;
}
.qhead .resume {
  background: var(--tint);
}
.qhead svg,
.footline svg {
  width: 23px;
  height: 23px;
}
.typeset {
  padding-top: 4px;
}
.typeset h2 {
  margin: 0 98px 0 50px;
  font: 600 26px/1.36 var(--serif);
}
.typeset :deep(.katex-display) {
  font-size: 26px;
  margin: 12px 0;
}
.typeset.short :deep(.katex-display) {
  font-size: 24px;
  margin: 8px 0;
}
.choices {
  position: absolute;
  top: 174px;
  left: 0;
  right: 0;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.choices button {
  font: 16px var(--serif);
  height: 68px;
  border: none;
  background: none;
}
.typeset.compact h2 {
  margin-right: 124px;
  font-size: 19px;
  line-height: 34px;
}
.typeset.compact :deep(.katex-display) {
  font-size: 18px;
}
.choices button[aria-pressed="true"] span {
  padding: 6px 12px;
  border-radius: 4px;
  box-shadow: inset 0 -2px var(--accent);
  color: var(--accent);
  background: var(--tint);
}
.footline {
  bottom: 0;
  height: 54px;
}
.footline input {
  width: 185px;
  border: 0;
  background: transparent;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  font: 16px system-ui;
}
.picked {
  font-size: 15px;
  color: var(--muted);
}
.footline .verify {
  font: 600 16px var(--serif);
  padding: 0 12px;
}
.next {
  margin: 16px auto 36px;
  padding: 0 14px;
  max-width: 840px;
}
.next button {
  color: var(--accent);
}
.shade {
  position: absolute;
  inset: 55px 0 0;
  background: #211b121c;
  z-index: 6;
}
.fly {
  position: absolute;
  top: 62px;
  left: 14px;
  width: min(350px, 94vw);
  max-height: calc(100dvh - 80px);
  overflow: auto;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 22px;
  box-shadow: 0 12px 38px #17121118;
  z-index: 7;
}
.directory em {
  font: italic 17px Georgia;
  color: var(--gold);
}
.directory button[aria-current] {
  color: var(--accent);
  font-weight: 700;
}
.settings,
.help {
  left: auto;
  right: 12px;
}
.settings {
  display: grid;
  gap: 16px;
  width: 245px;
}
.help {
  width: min(416px, 96vw);
  padding: 26px;
}
.help h2 {
  font-size: 21px;
}
.help :deep(.equation) {
  font-size: 16px;
}
.help .right {
  float: right;
}
.help :deep(p) {
  color: inherit;
  line-height: 1.8;
}
.help :deep(.equation) {
  clear: both;
}
@media (max-width: 1000px) {
  .contents span {
    display: none;
  }
}
@media (max-width: 740px) {
  .zoom {
    display: none;
  }
}
@media (max-width: 840px) {
  .modes {
    position: static;
    transform: none;
    gap: 1px;
    margin-inline: auto;
  }
  .barline .modes button {
    font-size: 16px;
    padding-inline: 7px;
  }
  .pens {
    margin-left: 0;
  }
}
@media (max-width: 370px) {
  .barline button.plain {
    min-width: 29px;
    padding: 2px;
  }
  .barline .modes button.plain {
    min-width: 36px;
  }
}
@media (max-width: 650px) {
  .barline {
    gap: 2px;
    padding: 4px;
  }
  .pens {
    gap: 1px;
  }
  .spread {
    margin-top: 0;
    gap: 10px;
  }
  .barline button {
    min-width: 36px;
    padding: 5px;
  }
  .shade {
    top: 50px;
  }
  .help {
    top: auto;
    bottom: 0;
    right: 0;
    width: 100%;
    max-height: 60dvh;
  }
  .next button {
    font-size: 13px;
  }
}
</style>
