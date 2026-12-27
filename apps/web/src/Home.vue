<script setup lang="ts">
import { ref } from "vue";
import { Plus, NotebookPen, ChevronRight, Sparkles } from "lucide-vue-next";
import Today from "./Today.vue";
import Records from "./Records.vue";
import { useLearning } from "./learning";
const {
  s,
  o,
  courses,
  chapters,
  lessons,
  done,
  active,
  underway,
  index,
  focus,
} = useLearning();
const goal = ref(""),
  book = ref(""),
  title = ref("");
async function newPage() {
  await s.run({ type: "page", book: book.value, title: title.value }, true);
}
</script>
<template>
  <Today v-if="s.page === '今日'" />
  <template v-else
    ><h1>{{ s.page }}</h1>
    <template v-if="s.page === '课程'">
      <div class="row">
        <button @click="s.go('资料库')">资料库与笔记</button
        ><button @click="s.go('我的')">学习目标</button>
      </div>
      <section
        class="card"
        v-for="course in courses"
        :key="course"
        :aria-label="course"
      >
        <div class="row">
          <h2>{{ course }}</h2>
          <small class="right"
            >已练 {{ lessons(course).filter((q) => done(q.id)).length }} /
            {{ lessons(course).length }} 题</small
          >
        </div>
        <div v-for="(chapter, i) in chapters(course)" :key="chapter">
          <h3>第 {{ i + 1 }} 章　{{ chapter }}</h3>
          <progress
            :value="lessons(course, chapter).filter((q) => done(q.id)).length"
            :max="lessons(course, chapter).length"
            :aria-label="chapter + '进度'"
          />
          <button
            v-for="q in lessons(course, chapter)"
            :key="q.id"
            class="line"
            @click="s.open(q.id)"
          >
            <span>第 {{ index(q.id) }} 题　{{ q.title }}</span
            ><small class="right">{{
              active(q.id)
                ? "继续复测"
                : underway(q.id)
                  ? "继续"
                  : done(q.id)
                    ? "重新练习"
                    : "开始"
            }}</small
            ><ChevronRight />
          </button>
        </div></section
    ></template>
    <template v-if="s.page === '我的'">
      <section class="card">
        <h3>{{ o.email || "游客体验" }}</h3>
        <p>
          {{
            s.guest ? "刷新或关闭后清除体验记录" : "默认学习空间 · " + o.zone
          }}
        </p>
        <div class="row wrap">
          <button v-if="s.guest" @click="s.auth = '登录'">登录或注册</button
          ><button @click="s.go('进展')">学习进展</button
          ><button @click="s.leave()">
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
          <input
            required
            maxlength="60"
            placeholder="例如，考研数学二"
            v-model="goal"
          /><button>添加目标</button>
        </form>
      </section>
    </template>
    <template v-if="s.page === '资料库'">
      <section v-if="s.guest" class="card">
        登录后可创建笔记本。 <button @click="s.auth = '登录'">登录</button>
      </section>
      <template v-else
        ><section class="card">
          <h3>新建笔记页</h3>
          <form class="row wrap" @submit.prevent="newPage">
            <input
              v-model.trim="book"
              placeholder="选择或填写笔记本名称"
              required
              list="books"
              maxlength="60"
            /><datalist id="books">
              <option v-for="b in new Set(o.pages.map((x) => x.book))">
                {{ b }}
              </option></datalist
            ><input
              v-model.trim="title"
              placeholder="页标题"
              maxlength="60"
              required
            /><button class="primary"><Plus />新建画布</button>
          </form>
        </section>
        <section class="card" v-for="b in new Set(o.pages.map((x) => x.book))">
          <h3><NotebookPen />{{ b }}</h3>
          <button
            class="line"
            v-for="p in o.pages.filter((p) => p.book === b)"
            @click="s.note(p.id)"
          >
            {{ p.title }}<ChevronRight class="right" />
          </button></section></template
    ></template>
    <Records v-if="s.page === '复习' || s.page === '进展'" />
    <section v-if="s.page === 'AI 导师'" class="card">
      <h3 class="purple"><Sparkles />题旁辅导</h3>
      <p>
        {{
          o.provider && o.ai
            ? "交卷后，在题旁提问。"
            : "文字导师暂未开启。练习时可先看老师写好的提示。"
        }}
      </p>
      <button @click="s.open(focus)">去练习</button>
      <button v-if="!s.guest" @click="s.run({ type: 'ai', enabled: !o.ai })">
        {{ o.ai ? "关闭 AI" : "启用 AI" }}
      </button>
    </section>
  </template>
</template>

<style scoped>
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
