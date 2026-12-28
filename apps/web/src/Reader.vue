<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { ArrowLeft, ArrowRight, BookOpen, X } from "lucide-vue-next";
import MathText from "./MathText.vue";
import { useStudy } from "./store";

const s = useStudy();
const dialog = ref<HTMLDialogElement>();
const paper = ref<HTMLElement>();
const current = computed(() => s.reading!);
const book = computed(() => current.value.lesson);
const items = computed(() => s.overview!.items);
const q = computed(() => items.value.find((x) => x.id === current.value.item)!);
const chapters = computed(() => items.value.filter((x) => x.chapter === q.value.chapter));
const topics = computed(() =>
  chapters.value.filter((item, i, list) => list.findIndex((x) => x.topic === item.topic) === i),
);
const exercises = computed(() => chapters.value.filter((x) => x.topic === q.value.topic));
const index = computed(() => topics.value.findIndex((t) => t.topic === q.value.topic));
const point = ref(4);
const distance = ref(0.65);
const near = computed(() => Number(distance.value.toFixed(2)));
const close = () => (s.reading = undefined);
async function practice(id: string) {
  if ((await s.open(id))?.sheet) close();
}
onMounted(() => dialog.value!.showModal());
watch(
  () => current.value.item,
  () => {
    paper.value?.scrollTo(0, 0);
    distance.value = 0.65;
    point.value = 4;
  },
);
</script>
<template>
  <dialog ref="dialog" class="reader" aria-label="知识讲解与例题" @cancel="close">
    <div class="row top">
      <BookOpen />
      {{ q.course }}　/　{{ q.chapter }}
      <button class="plain right" @click="close">
        <X />
        {{ s.sheet ? "返回原题" : "合上讲义" }}
      </button>
    </div>
    <div class="layout">
      <div class="toc">
        <h3>本章目录</h3>
        <button
          v-for="(t, i) in topics"
          :key="t.id"
          :aria-current="t.topic === q.topic ? 'page' : undefined"
          @click="t.topic !== q.topic && s.readLesson(t.id)"
          :disabled="s.busy"
        >
          <span>0{{ i + 1 }}</span>
          {{ t.topic }}
        </button>
      </div>
      <div ref="paper" class="reading" :key="q.id">
        <div class="chapter">第 {{ index + 1 }} 节　{{ q.topic }}</div>
        <h2>{{ book.title }}</h2>
        <MathText :text="book.idea" />
        <figure v-if="book.figure === 'limit'">
          <svg viewBox="0 0 328 205" role="img" aria-label="函数图像，空心点在一和二，实心点表示一处的函数值">
            <path d="M15 172H312l-6 -3m6 3 -6 3M100 193V9l-3 6m3 -6 3 6" stroke="currentColor" fill="none" />
            <path d="M44 172L268 28" stroke="currentColor" fill="none" stroke-width="1.8" />
            <path
              d="M100 100H156V172"
              fill="none"
              stroke="currentColor"
              stroke-dasharray="4 4"
              opacity=".55"
            />
            <path :d="'M156 100V' + (172 - point * 36)" stroke="var(--purple)" stroke-dasharray="3 3" />
            <text x="315" y="185">x</text>
            <text x="83" y="14">y</text>
            <text x="84" y="187">0</text>
            <text x="152" y="187">1</text>
            <text x="83" y="105">2</text>
            <text x="220" y="80">y = x + 1</text>
            <circle cx="156" cy="100" r="5" stroke="currentColor" fill="var(--paper)" stroke-width="1.8" />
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
              <input type="range" min="0.01" max="0.95" step="0.01" dir="rtl" v-model.number="distance" />
            </label>
            <small>左侧函数值 {{ (2 - near).toFixed(2) }}　右侧 {{ (2 + near).toFixed(2) }}</small>
            <button @click="point = point === 4 ? 1 : 4">把实心点移到 {{ point === 4 ? 1 : 4 }}</button>
          </figcaption>
        </figure>
        <div class="rule"><MathText :text="book.rule" /></div>
        <h3>例题</h3>
        <MathText :text="book.example" />
        <div class="step" v-for="(step, i) in book.steps" :key="i">
          <span>{{ i + 1 }}</span>
          <div><MathText :text="step" /></div>
        </div>
        <details>
          <summary>
            <b>想一想</b>
            <MathText :text="book.check" />
          </summary>
          <MathText :text="book.answer" />
        </details>
        <h3>随堂练习</h3>
        <button
          v-for="t in exercises"
          :key="t.id"
          class="line"
          :disabled="s.busy"
          @click="s.sheet?.attempt?.item === t.id ? close() : practice(t.id)"
        >
          第 {{ chapters.indexOf(t) + 1 }} 题　{{ t.title }}
          <ArrowRight class="right" />
        </button>
      </div>
    </div>
    <div class="bottom row">
      <button class="plain" v-if="index" @click="s.readLesson(topics[index - 1].id)" :disabled="s.busy">
        <ArrowLeft />
        上一节
      </button>
      <button
        class="plain"
        v-if="index + 1 < topics.length"
        @click="s.readLesson(topics[index + 1].id)"
        :disabled="s.busy"
      >
        下一节
        <ArrowRight />
      </button>
      <button v-if="s.sheet" class="primary right" @click="close">回到练习</button>
      <button v-else class="primary right" @click="practice(q.id)" :disabled="s.busy">
        练一道题
        <ArrowRight />
      </button>
    </div>
    <button v-if="s.notice" class="toast" @click="s.notice = ''">
      {{ s.notice }}
      <X />
    </button>
  </dialog>
</template>
<style scoped>
.reader {
  background: var(--paper);
  color: var(--ink);
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 10px;
  margin: auto;
  width: min(1080px, 96vw);
  height: 94dvh;
  max-width: 100vw;
  max-height: 100dvh;
  overscroll-behavior: contain;
}
.reader[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
}
.reader::backdrop {
  background: #27221f66;
}
.top,
.bottom {
  padding: 10px 24px;
  font-size: 15px;
}
.top {
  border-bottom: 1px solid var(--line);
}
.bottom {
  border-top: 1px solid var(--line);
}
.layout {
  min-height: 0;
  display: grid;
  grid-template-columns: 225px minmax(0, 1fr);
}
.toc {
  border-right: 1px solid var(--line);
  padding: 22px 14px;
  overflow: auto;
}
.toc h3 {
  margin: 0 10px 18px;
}
.toc button {
  background: none;
  border: none;
  width: 100%;
  justify-content: flex-start;
  padding: 14px 10px;
  margin-bottom: 4px;
}
.toc span,
.chapter,
.step span,
summary b,
figcaption b {
  color: var(--purple);
}
.toc span {
  font: italic 15px Georgia;
}
.toc button[aria-current] {
  background: var(--tint);
  font-weight: 600;
}
.reading {
  padding: 32px clamp(18px, 5vw, 74px) 42px;
  overflow: auto;
  overscroll-behavior: contain;
  font-size: 18px;
  line-height: 1.86;
}
.chapter {
  font-size: 14px;
  letter-spacing: 1px;
}
.reading h2 {
  font: 700 clamp(24px, 3vw, 32px)/1.45 var(--serif);
  margin: 10px 0 20px;
}
.reading h3 {
  font: 700 23px var(--serif);
  margin: 26px 0 12px;
}
.reading :deep(p) {
  font-size: inherit;
  color: inherit;
  line-height: inherit;
  margin: 8px 0;
}
.reading :deep(.equation) {
  font-size: 1em;
  background: none;
  border: none;
  margin: 6px 0;
  padding: 0;
}
.reading :deep(.katex) {
  font-size: 1.12em;
}
.reading :deep(.katex-display) {
  margin: 12px 0;
}
.rule {
  border-left: 3px solid #b99a62;
  background: color-mix(in srgb, #e9be65 13%, transparent);
  padding: 5px 18px;
  margin: 16px 0;
}
.step {
  display: grid;
  grid-template-columns: 25px minmax(0, 1fr);
  gap: 12px;
}
.step span {
  margin-top: 13px;
  border: 1px solid var(--line);
  border-radius: 50%;
  height: 25px;
  text-align: center;
  font: italic 16px/24px Georgia;
}
figure {
  display: flex;
  align-items: center;
  gap: 16px;
  justify-content: space-evenly;
  margin: 18px 0;
}
figure svg {
  width: 55%;
  max-width: 340px;
  font: italic 14px Georgia;
}
figure text:not([fill]) {
  fill: currentColor;
}
figcaption {
  font-size: 15px;
  display: grid;
  gap: 7px;
}
figcaption label {
  display: grid;
  gap: 6px;
}
figcaption input {
  padding: 0;
  height: 23px;
  accent-color: var(--purple);
}
figcaption small {
  font-variant-numeric: tabular-nums;
}
details {
  border-block: 1px solid var(--line);
  margin-top: 22px;
  padding: 14px 0;
}
summary {
  cursor: pointer;
  font-size: 16px;
}
summary b {
  margin-right: 12px;
}
summary :deep(p) {
  display: inline;
}
@media (max-width: 900px) {
  .reader {
    height: 100dvh;
    width: 100vw;
    border: none;
    border-radius: 0;
  }
  .layout {
    grid-template-columns: 100%;
    grid-template-rows: auto minmax(0, 1fr);
  }
  .toc {
    display: flex;
    gap: 6px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
  }
  .toc h3 {
    display: none;
  }
  .toc button {
    width: auto;
    padding: 8px;
    margin: 0;
  }
}
@media (max-width: 600px) {
  .top,
  .bottom {
    padding: 8px 12px;
    gap: 4px;
    font-size: 13px;
  }
  .bottom button {
    font-size: 13px;
    padding: 8px;
  }
  .reading {
    font-size: 16px;
    padding-top: 18px;
  }
  figure {
    display: block;
  }
  figure svg {
    display: block;
    width: 100%;
    margin: auto;
  }
  figcaption {
    grid-template-columns: 1fr auto;
    align-items: center;
  }
  figcaption b {
    display: none;
  }
  figcaption button {
    grid-column: span 2;
  }
}
</style>
