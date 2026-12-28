<script setup lang="ts">
import { ref, computed } from "vue";
import Library from "./Library.vue";
import { BookOpen, PenLine, Sparkles, X } from "lucide-vue-next";
import Today from "./Today.vue";
import Records from "./Records.vue";
import { useLearning, sections, versionLabel } from "./learning";
const { s, o, courses, lessons, done, active, focus, item } = useLearning();
const goal = ref("");
const picker = ref<HTMLDialogElement>();
const chosen = ref("");
const archive = ref(false);
const volumes = computed(() =>
  courses.value
    .map(([id, course]) => {
      const entries = o.value.items.filter((q) => q.courseId === id && q.archived === archive.value);
      const parts = [...new Set(entries.map((q) => q.chapterId))].map((chapterId) => {
        const entries = lessons(chapterId);
        const topics = sections(entries).map((q) => {
          const set = entries.filter((t) => t.sectionId === q.sectionId);
          return {
            q,
            count: set.length,
            finished: set.filter((t) => done(t.id)).length,
            review: set.find((t) => active(t.id)),
            current: set.some((t) => t.id === o.value.reading),
          };
        });
        return { chapter: entries[0], entries, topics };
      });
      return { id, course, parts };
    })
    .filter((volume) => volume.parts.length),
);
function select(chapterId: string) {
  chosen.value = chapterId;
  picker.value?.showModal();
}
</script>
<template>
  <Today v-if="s.page === '今日'" />
  <template v-else>
    <h1>{{ s.page }}</h1>
    <template v-if="s.page === '课程'">
      <div class="row links">
        <button class="plain" @click="s.go('资料库')">资料库与笔记</button>
        <button class="plain" @click="s.go('我的')">学习目标</button>
      </div>
      <button v-if="o.items.some((q) => q.archived)" class="plain" @click="archive = !archive">
        {{ archive ? "返回当前课程" : "旧版与样课" }}
      </button>
      <section class="volume" v-for="{ id, course, parts } in volumes" :key="id" :aria-label="course">
        <div class="row">
          <span class="subject">{{ course }}</span>
        </div>
        <div v-for="{ chapter, entries, topics } in parts" :key="chapter.chapterId">
          <div class="row">
            <h2>第 {{ chapter.chapterNumber }} 章　{{ chapter.heading }}{{ versionLabel(chapter) }}</h2>
            <small class="right">
              {{ entries.filter((q) => done(q.id)).length }} / {{ entries.length }} 题
            </small>
          </div>
          <progress
            :value="entries.filter((q) => done(q.id)).length"
            :max="entries.length"
            :aria-label="chapter.chapter + '进度'"
          />
          <div
            class="topic"
            v-for="({ q, count, finished, review, current }, n) in topics"
            :key="q.sectionId"
            :class="{ current }"
          >
            <button class="plain entry" @click="review ? s.open(review.id, 'review') : s.readLesson(q.id)">
              <em>{{ chapter.chapterNumber }}.{{ n + 1 }}</em>
              <span>{{ q.topic }}</span>
            </button>
            <button class="plain" v-if="review" @click="s.open(review.id, 'review')">继续复测</button>
            <template v-else>
              <button class="plain" @click="s.readLesson(q.id)">
                <BookOpen />
                {{ current ? "续读" : "讲解" }}
              </button>
              <button class="plain" @click="s.readLesson(q.id, true)">
                <PenLine />
                练习
                <small>{{ finished }}/{{ count }}</small>
              </button>
            </template>
          </div>
          <div class="row">
            <button class="plain right" @click="select(chapter.chapterId)">按题号练习</button>
          </div>
        </div>
      </section>
      <dialog ref="picker" class="picker">
        <div class="row">
          <h2>{{ lessons(chosen)[0]?.heading }}</h2>
          <button class="plain right" aria-label="关闭选题" @click="picker?.close()"><X /></button>
        </div>
        <div class="numbers">
          <button
            v-for="(q, i) in lessons(chosen)"
            :key="q.id"
            :aria-label="'第 ' + (i + 1) + ' 题'"
            :class="{ selected: done(q.id) }"
            @click="s.open(q.id)"
          >
            {{ i + 1 }}
          </button>
        </div>
      </dialog>
    </template>
    <template v-if="s.page === '我的'">
      <section class="card">
        <h3>{{ o.email || "游客体验" }}</h3>
        <p v-if="!s.guest">每天凌晨 4 点更新今日安排</p>
        <div class="row wrap">
          <button v-if="s.guest" @click="s.auth = '登录'">登录或注册</button>
          <button @click="s.go('进展')">学习进展</button>
          <button @click="s.leave()">
            {{ s.guest ? "结束体验" : "退出登录" }}
          </button>
        </div>
      </section>
      <section v-if="!s.guest" class="card">
        <h3>学习目标</h3>
        <p v-for="g in o.goals">{{ g }}</p>
        <form
          class="row"
          @submit.prevent="
            s.run({ type: 'goal', name: goal });
            goal = '';
          "
        >
          <input required maxlength="60" placeholder="例如，考研数学二" v-model="goal" />
          <button>添加目标</button>
        </form>
      </section>
    </template>
    <Library v-if="s.page === '资料库'" />
    <Records v-if="s.page === '复习' || s.page === '进展'" />
    <section v-if="s.page === 'AI 导师'" class="card">
      <h3 class="purple">
        <Sparkles />
        题旁辅导
      </h3>
      <p v-if="item(focus).private">这本书可以看分步提示，交卷后再对照解法。</p>
      <p v-else>
        {{ o.provider && o.ai ? "交卷后，在题旁提问。" : "文字导师暂未开启。练习时可先看老师写好的提示。" }}
      </p>
      <button @click="s.open(focus)">去练习</button>
      <button v-if="!s.guest && (o.provider || !o.ai)" @click="s.run({ type: 'ai', enabled: !o.ai })">
        {{ o.ai ? "关闭 AI" : "启用 AI" }}
      </button>
    </section>
  </template>
</template>

<style scoped>
.links {
  justify-content: flex-end;
  margin: -48px 0 20px;
}
.links button,
.volume .plain {
  font-size: 14px;
  color: var(--muted);
}
.volume {
  --purple: #14625b;
  margin: 18px auto 26px;
  background: var(--paper);
  padding: 24px clamp(16px, 4vw, 54px) 36px;
  box-shadow: 0 2px 9px #1c1c1210;
}
.volume h2 {
  font: 700 clamp(21px, 3vw, 30px)/1.45 var(--serif);
  margin: 8px 0;
}
.dark .volume {
  --purple: #86dace;
}
.subject {
  overflow-wrap: anywhere;
  letter-spacing: 0.08em;
  color: var(--purple);
  font-weight: 600;
}
.topic {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 68px;
}
.topic + .topic {
  border-top: 1px solid var(--line);
}
.topic button {
  padding-inline: 4px;
}
.topic .entry {
  font: 600 19px var(--serif);
  color: var(--ink);
  flex: 1;
  text-align: left;
  justify-content: flex-start;
  white-space: normal;
  gap: 20px;
}
.entry em {
  font: italic 19px Georgia;
  color: var(--purple);
}
.current .entry,
.topic button:hover {
  color: var(--purple);
}
.topic small {
  font: 14px Georgia;
}
progress {
  width: 100%;
  height: 4px;
  accent-color: var(--purple);
  display: block;
  margin: 6px 0 12px;
}
.picker {
  width: min(430px, 93vw);
  padding: 24px;
  color: var(--ink);
  background: var(--paper);
  border: none;
  border-radius: 12px;
}
.picker::backdrop {
  background: #231f1e40;
}
.numbers {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
  margin-top: 18px;
}
@media (max-width: 620px) {
  .volume {
    padding: 12px 13px 18px;
  }
  .links {
    gap: 0;
  }
  .links button {
    font-size: 13px;
    padding: 3px 8px;
  }
  .topic {
    gap: 5px;
  }
  .topic .entry {
    font-size: 16px;
    gap: 8px;
  }
  .entry em {
    font-size: 16px;
  }
  .topic svg,
  .topic small {
    display: none;
  }
  .volume small {
    font-size: 12px;
  }
}
</style>
