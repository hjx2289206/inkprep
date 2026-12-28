<script setup lang="ts">
import { computed, ref } from "vue";
import {
  Clock,
  ArrowRight,
  BookOpen,
  RotateCcw,
  Plus,
  Check,
  NotebookPen,
  ChevronRight,
  BookMarked,
  X,
} from "lucide-vue-next";
import { useLearning, courseLabel, versionLabel } from "./learning";
const {
  s,
  o,
  item,
  current,
  underway,
  todayDone,
  active,
  done,
  focus,
  due,
  ready,
  label,
  index,
  minutes,
  fmt,
  tags,
} = useLearning();
const picker = ref(false),
  custom = ref(false),
  available = ref(30);
const presets = [15, 30, 60, 120, 0];
const completed = computed(() => o.value.plan.filter(todayDone).length);
const remaining = computed(() =>
  o.value.plan.filter((id) => !todayDone(id)).reduce((sum, id) => sum + minutes(id), 0),
);
const reading = computed(() => current.value.find((q) => q.id === o.value.reading));
const target = computed(() => (opensReview(focus.value) ? focus.value : (reading.value?.id ?? focus.value)));
const studyFirst = computed(
  () =>
    item(target.value).topic &&
    !opensReview(target.value) &&
    (!underway(target.value) ||
      o.value.history.some((a) => a.item === target.value && a.openBook && !a.finished && !a.parked)),
);
const review = computed(() => ready.value[0]);
const suggestion = computed(() => {
  const eligible = (id: string) =>
    !item(id).archived &&
    !o.value.plan.includes(id) &&
    !o.value.dismissed?.includes(id) &&
    !todayDone(id) &&
    !active(id) &&
    minutes(id) <= o.value.minutes - remaining.value;
  const practice = o.value.history.findLast(
    (a) => a.stepSummary?.practice && !underway(a.item) && eligible(a.stepSummary.practice),
  )?.stepSummary?.practice;
  if (practice && !done(practice))
    return { id: practice, reason: "换一个系数，看看上次的变形能否独立完成。" };
  const marked = current.value.find(
    (q) => eligible(q.id) && tags(q.id).some((t) => ["不熟", "蒙对了"].includes(t)),
  );
  if (marked) return { id: marked.id, reason: "你标记过这道题，可以再试一次。" };
});
function budget(value: string) {
  custom.value = value === "custom";
  if (custom.value) {
    available.value = o.value.minutes || 30;
    return;
  }
  s.run({ type: "minutes", value: Number(value) });
}
const removed = ref("");
async function plan(id: string, include: boolean) {
  const v = await s.run({ type: "plan", item: id, include });
  if (v) removed.value = include ? "" : id;
}
function opensReview(id: string) {
  return active(id) || (ready.value.includes(id) && !underway(id));
}
function start(id: string) {
  if (opensReview(id)) return s.open(id, "review");
  return s.open(id);
}
</script>
<template>
  <div class="heading">
    <h1>今日</h1>
    <span>
      {{
        new Date(o.now).toLocaleDateString("zh-CN", {
          month: "long",
          day: "numeric",
          weekday: "short",
          timeZone: o.zone,
        })
      }}
    </span>
    <label class="right row">
      <Clock />
      可用时间
      <select
        aria-label="可用时间"
        :value="custom ? 'custom' : o.minutes"
        @change="budget(($event.target as HTMLSelectElement).value)"
      >
        <option v-if="!presets.includes(o.minutes)" :value="o.minutes">{{ o.minutes }} 分钟</option>
        <option v-for="m in presets" :key="m" :value="m">
          {{ m === 0 ? "休息" : m >= 60 ? m / 60 + " 小时" : m + " 分钟" }}
        </option>
        <option value="custom">自定义</option>
      </select>
    </label>
  </div>
  <form v-if="custom" class="row budget" @submit.prevent="budget(String(available))">
    <label class="row right">
      今天可用
      <input type="number" v-model.number="available" min="1" max="1440" required />
      分钟
    </label>
    <button class="primary">确定</button>
    <button type="button" class="plain" @click="custom = false">取消</button>
  </form>
  <div class="dashboard">
    <section class="card hero">
      <img class="campus" src="./assets/campus.jpg" alt="" fetchpriority="high" />
      <div class="row">
        <BookOpen />
        {{ courseLabel(item(target)) }} ·
        {{ opensReview(target) ? "独立复测" : studyFirst ? "知识讲解与例题" : "专题练习" }}
      </div>
      <h2>{{ item(target).heading + versionLabel(item(target)) }}</h2>
      <p v-if="studyFirst">{{ item(target).topic }}</p>
      <p v-else>第 {{ index(target) }} 题　·　约 {{ minutes(target) }} 分钟</p>
      <div class="row">
        <button v-if="studyFirst" class="primary" @click="s.readLesson(target)">
          {{ reading ? "继续学习" : "开始学习" }}
          <ArrowRight />
        </button>
        <button :class="{ primary: !studyFirst }" @click="start(target)">
          {{
            active(target)
              ? "继续复测"
              : underway(target)
                ? "继续练习"
                : ready.includes(target)
                  ? "开始复测"
                  : done(target)
                    ? "再练一次"
                    : "开始练习"
          }}
          <ArrowRight v-if="!studyFirst" />
        </button>
      </div>
    </section>
    <section class="card review">
      <div>
        <h3>
          <RotateCcw />
          今日复习
        </h3>
        <h2>
          {{
            review
              ? (item(review).private ? item(review).source + " · " : "") +
                item(review).chapter +
                " · " +
                ready.length +
                " 题"
              : due.length
                ? "下一次复测"
                : "暂无到期复测"
          }}
        </h2>
        <p>
          {{
            review
              ? active(review)
                ? "接着上次写到的地方继续。"
                : "从空白稿纸开始，独立完成一次。"
              : due.length
                ? label(due[0]) + "　" + fmt(o.due[due[0]])
                : "答错或用过提示的题，隔天再独立练一次。"
          }}
        </p>
      </div>
      <button v-if="review" @click="s.open(review, 'review')">
        {{ active(review) ? "继续复测" : "开始复测" }}
        <ArrowRight />
      </button>
      <button v-else @click="s.go('复习')">
        查看复习
        <ArrowRight />
      </button>
    </section>
    <section class="card plan">
      <div class="row">
        <h3>我的安排</h3>
        <small v-if="o.plan.length">已完成 {{ completed }} / {{ o.plan.length }}</small>
        <button class="right" @click="picker = !picker">
          <component :is="picker ? X : Plus" />
          {{ picker ? "完成安排" : "添加任务" }}
        </button>
      </div>
      <template v-if="picker">
        <button
          v-for="q in o.items.filter((q) => !q.archived || o.plan.includes(q.id))"
          :key="q.id"
          class="line"
          @click="plan(q.id, !o.plan.includes(q.id))"
        >
          {{ label(q.id) }}
          <small>{{ minutes(q.id) }} 分钟</small>
          <span class="right">{{ o.plan.includes(q.id) ? "移出" : "加入今日" }}</span>
        </button>
      </template>
      <template v-else>
        <p v-if="!o.plan.length">
          {{ o.minutes ? "选择今天想练的题目，随时可以调整。" : "今天休息，想学时可随时继续。" }}
        </p>
        <button class="line" v-for="id in o.plan" :key="id" @click="start(id)">
          <span class="tick" :class="{ filled: todayDone(id) }"><Check v-if="todayDone(id)" /></span>
          <span :class="{ complete: todayDone(id) }">{{ label(id) }}</span>
          <small v-if="underway(id)">进行中</small>
          <small class="right">{{ minutes(id) }} 分钟</small>
        </button>
        <small v-if="remaining > o.minutes">还需约 {{ remaining }} 分钟，可以分开练习。</small>
      </template>
      <button v-if="removed && !o.plan.includes(removed)" class="plain" @click="plan(removed, true)">
        撤回移出
      </button>
    </section>
    <section v-if="suggestion" class="card">
      <h3>
        <BookMarked />
        建议练习
      </h3>
      <h2>{{ label(suggestion.id) }}</h2>
      <p>{{ suggestion.reason }}</p>
      <button @click="plan(suggestion.id, true)">
        <Plus />
        加入今日
      </button>
      <button class="plain" @click="s.run({ type: 'dismiss', item: suggestion.id })">忽略</button>
    </section>
    <section v-else class="card">
      <h3>
        <NotebookPen />
        最近笔记
      </h3>
      <p v-if="s.guest">登录后可保存笔记，换设备接着写。</p>
      <p v-else-if="!o.pages.length">把常用公式和推导记在一起。</p>
      <button
        v-for="p in [...o.pages]
          .reverse()
          .sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0))
          .slice(0, 2)"
        :key="p.id"
        class="line"
        @click="s.note(p.id)"
      >
        {{ p.title }}
        <ChevronRight class="right" />
      </button>
      <button v-if="s.guest" @click="s.auth = '登录'">登录</button>
      <button v-else @click="s.go('资料库')">
        打开笔记本
        <ArrowRight />
      </button>
    </section>
  </div>
</template>
<style scoped>
.budget {
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.budget label {
  white-space: nowrap;
}
.budget input {
  width: 100px;
}
.complete {
  color: var(--muted);
  text-decoration: line-through;
}
@media (min-width: 701px) and (max-width: 960px) {
  .review {
    display: flex;
    gap: 20px;
    align-items: center;
    justify-content: space-between;
  }
  .review p {
    margin: 0;
  }
}
</style>
