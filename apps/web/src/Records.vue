<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronRight } from "lucide-vue-next";
import { independent, resultLabel, support, useLearning } from "./learning";
const { s, o, courses, item, fmt, label, ready, active, due, tags } =
  useLearning();
const course = ref("全部"),
  filter = ref("全部");
const rows = computed(() =>
  o.value.history
    .filter(
      (a) => course.value === "全部" || item(a.item).course === course.value,
    )
    .reverse(),
);
const graded = computed(() =>
  rows.value.filter(
    (a) => a.finished && a.round === 1 && typeof a.correct === "boolean",
  ),
);
const reviews = computed(() =>
  rows.value.filter((a) => a.mode === "review" && a.finished && independent(a)),
);
const wrong = computed(() =>
  o.value.items.filter((q) =>
    filter.value === "全部"
      ? tags(q.id).length
      : tags(q.id).includes(filter.value),
  ),
);
</script>
<template>
  <template v-if="s.page === '复习'">
    <section class="card">
      <h3>独立复测</h3>
      <p v-if="!due.length">暂无待复测的题。</p>
      <div class="line" v-for="id in due" :key="id">
        <div>
          {{ label(id)
          }}<small>{{ tags(id).join(" · ") }}　{{ fmt(o.due[id]) }}</small>
        </div>
        <button
          class="right"
          v-if="ready.includes(id)"
          @click="s.open(id, 'review')"
        >
          {{ active(id) ? "继续复测" : "开始复测" }}</button><button
          class="right"
          v-else
          @click="s.open(id, 'again')"
        >
          提前再练
        </button>
      </div>
    </section>
    <section class="card">
      <h3>错题本</h3>
      <div class="row wrap">
        <button
          v-for="f in [
            '全部',
            '答错',
            '受助',
            '不会做',
            '自核有误',
            '不熟',
            '蒙对了',
            '收藏',
          ]"
          :key="f"
          :class="{ selected: f === filter }"
          @click="filter = f"
        >
          {{ f }}
        </button>
      </div>
      <p v-if="!wrong.length">这里还没有题目。</p>
      <button
        v-for="q in wrong"
        :key="q.id"
        class="line"
        @click="s.open(q.id, ready.includes(q.id) ? 'review' : 'practice')"
      >
        {{ label(q.id)
        }}<small class="right">{{ tags(q.id).join(" · ") }}</small>
      </button>
      <button class="line" @click="s.go('进展')">
        查看学习记录<ChevronRight class="right" />
      </button>
    </section>
  </template>
  <template v-else>
    <section class="card">
      <div class="row">
        <h3>学习概览</h3>
        <select class="right" v-model="course" aria-label="选择课程">
          <option v-for="c in ['全部', ...courses]" :key="c">{{ c }}</option>
        </select>
      </div>
      <div class="metrics">
        <div>
          <small>首答正确</small
          ><strong>{{
            graded.length
              ? graded.filter((a) => a.correct).length + " / " + graded.length
              : "—"
          }}</strong>
        </div>
        <div>
          <small>其中独立答对</small
          ><strong
            >{{
              graded.filter((a) => a.correct && independent(a)).length
            }}
            题</strong
          >
        </div>
        <div>
          <small>独立复测答对</small
          ><strong>{{ reviews.filter((a) => a.correct).length }} 次</strong>
        </div>
        <div>
          <small>手写复练完成</small
          ><strong
            >{{ reviews.filter((a) => a.correct === null).length }} 次</strong
          >
        </div>
      </div>
      <small
        >首答正确只统计已判分的首次作答。手写推导可在记录里逐步回看。</small
      >
    </section>
    <section class="card">
      <h3>学习记录</h3>
      <p v-if="!rows.length">完成练习后，可在这里回看笔迹和步骤。</p>
      <button
        class="line"
        v-for="a in rows"
        :key="a.id"
        @click="
          a.finished || a.parked ? s.history(a.id) : s.open(a.item, a.mode)
        "
      >
        <div>
          {{ label(a.item)
          }}<small
            >{{
              a.round === 1
                ? "首次练习"
                : a.mode === "review"
                  ? "独立复测"
                  : "再练"
            }}　{{
              a.finished ? fmt(a.finished) : a.parked ? "已保存草稿" : "进行中"
            }}</small
          >
          <small v-if="a.stepSummary?.independent"
            >独立写出 {{ a.stepSummary.independent }} 个步骤</small
          >
        </div>
        <span class="right"
          >{{ resultLabel(a) }}<small>{{ support(a) }}</small></span
        ><ChevronRight />
      </button>
    </section>
  </template>
</template>
<style scoped>
.metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin: 26px 0;
}
.metrics strong {
  font-size: 26px;
  font-family: var(--serif);
}
@media (max-width: 700px) {
  .metrics {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
