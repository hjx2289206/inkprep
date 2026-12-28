<script setup lang="ts">
import { ref } from "vue";
import Library from "./Library.vue";
import { BookOpen, ChevronRight, Sparkles } from "lucide-vue-next";
import Today from "./Today.vue";
import Records from "./Records.vue";
import { useLearning } from "./learning";
const { s, o, courses, chapters, lessons, done, active, underway, index, focus } = useLearning();
const goal = ref("");
</script>
<template>
  <Today v-if="s.page === '今日'" />
  <template v-else>
    <h1>{{ s.page }}</h1>
    <template v-if="s.page === '课程'">
      <div class="row">
        <button @click="s.go('资料库')">资料库与笔记</button>
        <button @click="s.go('我的')">学习目标</button>
      </div>
      <section class="card" v-for="course in courses" :key="course" :aria-label="course">
        <div class="row">
          <h2>{{ course }}</h2>
          <small class="right">
            已练 {{ lessons(course).filter((q) => done(q.id)).length }} / {{ lessons(course).length }} 题
          </small>
        </div>
        <div v-for="(chapter, i) in chapters(course)" :key="chapter">
          <h3>第 {{ i + 1 }} 章　{{ chapter === "函数极限" ? "函数与极限" : chapter }}</h3>
          <progress
            :value="lessons(course, chapter).filter((q) => done(q.id)).length"
            :max="lessons(course, chapter).length"
            :aria-label="chapter + '进度'"
          />
          <template
            v-for="(topic, n) in [...new Set(lessons(course, chapter).map((q) => q.topic))]"
            :key="topic"
          >
            <button
              class="topic"
              @click="s.readLesson(lessons(course, chapter).find((q) => q.topic === topic)!.id)"
            >
              <BookOpen />
              {{ i + 1 }}.{{ n + 1 }}　{{ topic }}
              <span>翻开讲义</span>
            </button>
            <button
              v-for="q in lessons(course, chapter).filter((t) => t.topic === topic)"
              :key="q.id"
              class="line"
              @click="s.open(q.id)"
            >
              <span>第 {{ index(q.id) }} 题　{{ q.title }}</span>
              <small class="right">
                {{ active(q.id) ? "继续复测" : underway(q.id) ? "继续" : done(q.id) ? "重新练习" : "开始" }}
              </small>
              <ChevronRight />
            </button>
          </template>
        </div>
      </section>
    </template>
    <template v-if="s.page === '我的'">
      <section class="card">
        <h3>{{ o.email || "游客体验" }}</h3>
        <p>
          {{ s.guest ? "刷新或关闭后清除体验记录" : "每天凌晨 4 点更新今日安排" }}
        </p>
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
      <p>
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
.topic {
  padding: 10px 0;
  margin-top: 16px;
  justify-content: flex-start;
  width: 100%;
  border: none;
  color: var(--purple);
  font-weight: 600;
}
.topic span {
  margin-left: auto;
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}
.topic + .line {
  padding-left: 26px;
}

progress {
  width: 100%;
  height: 5px;
  accent-color: var(--ink);
  display: block;
  margin-top: 14px;
}
.line small {
  flex-shrink: 0;
}
</style>
