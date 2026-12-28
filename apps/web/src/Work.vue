<script setup lang="ts">
import { courseLabel, versionLabel } from "./learning";
import Notebook from "./Notebook.vue";
import { ref, computed, shallowRef, watch } from "vue";
import {
  ArrowLeft,
  Check,
  Bookmark,
  Sparkles,
  X,
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
} from "lucide-vue-next";
import Hints from "./Hints.vue";
import StepNotes from "./StepNotes.vue";
import Following from "./Following.vue";
import Ink from "./Ink.vue";
import QuestionFace from "./QuestionFace.vue";
import MathText from "./MathText.vue";
import ModelAction from "./ModelAction.vue";
import { clearQuestion, hasInk } from "./inkGeometry";
import { useStudy } from "./store";
import type { Paper } from "@inkprep/contracts";
const s = useStudy(),
  o = computed(() => s.overview!),
  x = computed(() => s.sheet!),
  a = computed(() => x.value.attempt),
  q = computed(() => s.item);
const continuous = ref(localStorage.getItem("continuous") === "true");
watch(continuous, (value) => localStorage.setItem("continuous", String(value)));
const panel = ref(false),
  layer = ref<"main" | "scratch">("main"),
  annotate = ref(false);
const copy = ref(-1);
const cleared = ref(0);
const removedInk = shallowRef<{ area: "main" | "annotation"; strokes: Paper["strokes"] }[]>();
watch([() => s.editions[x.value.id], () => a.value?.finished, copy], () => {
  removedInk.value = undefined;
});
const draft = computed(() => (copy.value >= 0 ? x.value.copies[copy.value] : x.value.draft));
const edition = computed(() =>
  [s.editions[x.value.id] ?? 0, !!a.value?.finished, copy.value, cleared.value].join("/"),
);
const readonly = computed(() => copy.value >= 0 || a.value?.parked);
function clearInk() {
  const edits = clearQuestion(draft.value);
  removedInk.value = edits.map(({ area }) => ({ area, strokes: draft.value[area].strokes }));
  for (const { area, paper } of edits) draft.value[area] = paper;
  cleared.value++;
  s.changed();
}
function undoClear() {
  if (!removedInk.value) return;
  for (const { area, strokes } of removedInk.value) draft.value[area].strokes = strokes;
  removedInk.value = undefined;
  cleared.value++;
  s.changed();
}
const excerpts = computed(() => o.value.pages.filter((p) => p.source?.attempt === x.value.id));
const previous = computed(() =>
  o.value.history.findLast(
    (r) =>
      r.item === q.value?.id &&
      r.id !== a.value?.id &&
      (r.finished || r.parked) &&
      r.round < (a.value?.round ?? 0),
  ),
);
const unfinished = computed(() =>
  o.value.history.find((r) => r.item === q.value?.id && !r.finished && !r.parked && r.id !== a.value?.id),
);
const review = computed(() => a.value?.mode === "review" && !a.value.finished);
const list = computed(() => o.value.items.filter((i) => i.chapterId === q.value?.chapterId));
const idx = computed(() => list.value.findIndex((i) => i.id === q.value?.id));
const flags = computed(() => o.value.flags[q.value?.id || ""] || []);
const diagnose = ref(false),
  ask = ref(""),
  reply = ref("");
const result = computed(() =>
  a.value?.skipped
    ? "一起看解法"
    : a.value?.correct === null
      ? a.value.mode === "review" && !a.value.uncertain && !a.value.seenBeforeSubmission
        ? "已完成复练"
        : "已交卷"
      : a.value?.correct
        ? "答对了"
        : "再想一想",
);
function update(area: "main" | "scratch" | "annotation", paper: Paper) {
  if (area !== "scratch") removedInk.value = undefined;
  x.value.draft[area] = paper;
  s.changed();
}
function coordinates() {
  return { id: x.value.id, revision: x.value.revision, help: a.value!.help };
}
async function submit(skip = false) {
  if (s.hinting.has(x.value.id) || s.offline) return;
  const v = await s.run({ type: "submit", ...coordinates(), draft: x.value.draft, skip });
  if (v?.sheet?.attempt?.finished) panel.value = true;
}
watch([copy, layer], () => (diagnose.value = false));
async function viewDraft(index = -1) {
  if (a.value?.finished && !(await s.reveal())) return;
  copy.value = index;
}
async function explain() {
  if (!panel.value && !(await s.reveal())) return;
  panel.value = true;
}
async function showLesson(id: string) {
  await s.readLesson(id);
  if (s.reading) panel.value = false;
}
async function resume() {
  if (!confirm("保留当前草稿，转为练习后另行复测。查看旧稿会重新计时。")) return;
  await s.run({ type: "resume", id: x.value.id });
}
</script>
<template>
  <section class="work" :class="{ full: s.focused }" @keydown.esc="s.focused = false">
    <div class="crumb row">
      <button class="plain" aria-label="返回" @click="s.back"><ArrowLeft /></button>
      <span v-if="q">
        <span class="courseName">{{ courseLabel(q) }}　/　</span>
        {{ q.chapter }}{{ versionLabel(q) }}　/　{{ review ? "独立复测" : "专题练习" }}
      </span>
      <span v-else>{{ x.book }}　/　{{ x.title }}</span>
      <small class="right row">
        <Check v-if="s.status === '已保存'" />
        {{ s.status }}
      </small>
      <button
        class="plain sequence"
        v-if="q && !review && idx + 1 < list.length"
        :aria-pressed="continuous"
        @click="continuous = !continuous"
      >
        {{ continuous ? "单题书写" : "连续书写" }}
      </button>
      <button class="plain" aria-label="专注视图" :aria-pressed="s.focused" @click="s.focused = !s.focused">
        <Minimize v-if="s.focused" />
        <Maximize v-else />
      </button>
    </div>
    <div class="copies row wrap" v-if="x.copies.length">
      <button :class="{ selected: copy < 0 }" @click="viewDraft()">当前稿</button>
      <button v-for="(_, i) in x.copies" :class="{ selected: copy === i }" @click="viewDraft(i)">
        冲突副本 {{ i + 1 }}
      </button>
    </div>
    <div class="row wrap copies" v-if="previous || unfinished || a?.parked">
      <small v-if="a?.parked">复测前的练习稿</small>
      <button v-if="previous" @click="s.history(previous.id)">查看上次作答</button>
      <button class="right" v-if="unfinished" @click="s.open(unfinished.item)">回到本轮练习</button>
    </div>
    <div v-if="s.pendingSubmit" class="note">
      正在核实交卷结果
      <button @click="s.refresh">查询结果</button>
    </div>
    <div v-if="q && a" class="split" :class="{ aside: panel }">
      <div class="stack">
        <article :inert="!!s.pendingSubmit || s.busy">
          <div class="row wrap questionRow">
            <small>第 {{ idx + 1 }} 题　/　共 {{ list.length }} 题</small>
            <small v-if="a.assisted">{{ a.hints.length ? "看过提示" : "看过讲解" }}</small>
            <small v-else-if="a.checked">核对过步骤</small>
            <button
              class="plain right"
              aria-label="收藏"
              @click="s.run({ type: 'flag', item: q.id, flag: '收藏' })"
            >
              <Bookmark :fill="flags.includes('收藏') ? 'currentColor' : 'none'" />
            </button>
            <button v-if="!readonly" class="plain" :aria-pressed="annotate" @click="annotate = !annotate">
              {{ annotate ? "完成批注" : "题面批注" }}
            </button>
            <button
              v-if="!panel && !a.parked"
              class="purple"
              @click="a.finished ? explain() : (panel = true)"
            >
              <Sparkles />
              辅导
            </button>
          </div>
          <QuestionFace
            :key="edition"
            :item="q"
            :paper="draft.annotation"
            :compact="draft.print === 'compact'"
            :answer="draft.answer"
            :annotating="annotate && !readonly"
            :locked="!!a.finished || readonly"
            @change="update('annotation', $event)"
            @answer="
              draft.answer = $event;
              s.changed();
            "
          />
          <div v-if="q.kind === 'written'" class="row wrap answers">
            <button @click="layer = 'main'" :class="{ selected: layer === 'main' }">作答区</button>
            <button @click="layer = 'scratch'" :class="{ selected: layer === 'scratch' }">草稿区</button>
            <small>交卷时只核对作答区</small>
          </div>
          <Ink
            :area="layer"
            :key="layer + edition"
            :paper="draft[layer]"
            :label="q.kind === 'written' && layer === 'main' ? '解答' : '草稿纸'"
            :diagnostic="q.kind === 'written' && layer === 'main' && !review && copy < 0 && !a.parked"
            :locked="readonly"
            @change="update(layer, $event)"
            @diagnose="
              diagnose = true;
              panel = true;
            "
          />
          <div class="submit row wrap">
            <button class="plain" :disabled="!idx" @click="s.open(list[idx - 1].id)">
              <ChevronLeft />
              上一题
            </button>
            <template v-if="!a.finished && !readonly">
              <label v-if="q.kind !== 'choice'" class="flex">
                <input
                  :placeholder="
                    q.kind === 'written'
                      ? '也可输入解答'
                      : q.kind === 'integer'
                        ? '填写整数'
                        : '填写整数或分数'
                  "
                  v-model="draft.answer"
                  @input="s.changed"
                  @keyup.enter="submit()"
                />
              </label>
              <button
                class="primary"
                :disabled="s.offline || s.busy || s.hinting.has(x.id)"
                @click="submit()"
              >
                提交本题
              </button>
            </template>
            <template v-else>
              <strong>{{ draft.answer }}</strong>
              <button v-if="a.finished" @click="explain">
                {{ a.skipped ? "回看解法" : result + " · 看解析" }}
              </button>
            </template>
            <button v-if="idx + 1 < list.length" class="plain" @click="s.open(list[idx + 1].id)">
              下一题
              <ChevronRight />
            </button>
          </div>
          <div v-if="!readonly" class="row wrap minor">
            <button v-if="hasInk(draft)" class="plain" :disabled="s.busy" @click="clearInk">
              清除本题批注
            </button>
            <button v-else-if="removedInk" class="plain" :disabled="s.busy" @click="undoClear">
              撤销清除
            </button>
            <button
              v-if="!a.finished && !review"
              class="plain"
              :disabled="s.offline || s.hinting.has(x.id)"
              @click="submit(true)"
            >
              结束本题，看解法
            </button>
            <button v-if="review" @click="resume">转为普通练习</button>
            <button
              class="plain right"
              :class="{ selected: flags.includes('不熟') }"
              @click="s.run({ type: 'flag', item: q.id, flag: '不熟' })"
            >
              标记不熟
            </button>
            <button v-if="a.finished" @click="s.open(q.id, 'again')">重新练习</button>
          </div>
          <div class="row wrap" v-if="excerpts.length">
            <small>这道题的摘录</small>
            <button class="plain" v-for="note in excerpts" @click="s.note(note.id)">{{ note.title }}</button>
          </div>
        </article>
        <Following
          v-if="continuous && !review && !readonly"
          v-for="(other, i) in list.slice(idx + 1)"
          :key="other.id"
          :item="other"
          :number="idx + i + 2"
        />
      </div>
      <aside v-show="panel">
        <div class="row">
          <h3>
            <Sparkles class="purple" />
            学习辅导
          </h3>
          <button class="plain right" aria-label="关闭辅导" @click="panel = false"><X /></button>
        </div>
        <template v-if="review">
          <p>本轮独立完成，交卷后可回看旧稿。</p>
          <button @click="panel = false">继续复测</button>
          <button @click="resume">转为普通练习</button>
        </template>
        <template v-else>
          <template v-if="a.finished">
            <h2>{{ result }}</h2>
            <p v-if="!s.guest && a.assisted">明天再试一次，看看能不能自己做出来。</p>
            <p v-else-if="!s.guest && (a.correct === false || a.skipped)">已加入复习，隔天再试一次。</p>
            <p v-if="a.seenBeforeSubmission">交卷前查看过旧解法，已安排下次复测。</p>
            <p v-if="a.uncertain">这次没能确认是否独立完成，稍后可以再试。</p>
            <h3 v-if="!a.skipped">参考解法</h3>
            <MathText v-if="x.solution" :text="x.solution" />
            <template v-if="q.kind === 'written'">
              <small v-if="a.selfMistake">已标记有误，已安排复测</small>
              <button v-else @click="s.run({ type: 'mistake', id: x.id })">这一步做错了，加入复习</button>
            </template>
            <button
              v-if="a.correct"
              :class="{ selected: flags.includes('蒙对了') }"
              @click="s.run({ type: 'flag', item: q.id, flag: '蒙对了' })"
            >
              蒙对了
            </button>
            <button v-if="o.due[q.id]" @click="s.go('复习')">查看复习时间</button>
          </template>
          <StepNotes
            v-if="q.kind === 'written' && copy < 0 && !a.parked"
            :diagnosing="diagnose"
            :source="draft.main.selection"
            @close="diagnose = false"
          />
          <Hints @close="panel = false" />
          <button
            v-if="q.topic && !a.parked"
            class="plain purple"
            :disabled="s.busy || s.hinting.has(x.id)"
            @click="showLesson(q.id)"
          >
            看知识讲解与例题
          </button>
          <template v-if="a.finished && !q.private && o.ai && o.provider && panel">
            <h3>AI 导师</h3>
            <p>{{ reply }}</p>
            <textarea maxlength="160" v-model="ask" placeholder="继续问这一步…" />
            <ModelAction purpose="tutor" label="提问" :text="ask" @result="reply = $event" />
          </template>
        </template>
      </aside>
    </div>
    <Notebook v-else :key="edition" :paper="draft.main" :locked="!!readonly" />
  </section>
</template>
