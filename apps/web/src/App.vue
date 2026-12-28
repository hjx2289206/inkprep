<script setup lang="ts">
import { computed, defineAsyncComponent, ref, onMounted, watch } from "vue";
import { BookOpen, CalendarDays, CircleUserRound, RotateCcw, Sparkles, X, Moon, Sun } from "lucide-vue-next";
import { useStudy } from "./store";
import Home from "./Home.vue";
const Reader = defineAsyncComponent(() => import("./Reader.vue"));
const Work = defineAsyncComponent({
  loader: () => import("./Work.vue"),
  onError(_, retry) {
    s.notice = "练习页未加载完成，联网后将重试";
    window.addEventListener(
      "online",
      () => {
        s.notice = "";
        retry();
      },
      { once: true },
    );
  },
});
const s = useStudy(),
  email = ref(""),
  pass = ref(""),
  dark = ref(localStorage.getItem("theme") === "dark");
const section = computed(() => (s.page === "练习" ? "课程" : s.page === "笔记" ? "资料库" : s.page));
const mobile = ["今日", "课程", "AI 导师", "复习", "我的"],
  icons = [CalendarDays, BookOpen, Sparkles, RotateCcw, CircleUserRound];
function theme() {
  document.documentElement.classList.toggle("dark", dark.value);
  localStorage.setItem("theme", dark.value ? "dark" : "light");
}
onMounted(() => {
  theme();
  s.boot();
});
watch(
  () => s.overview?.user,
  () => {
    email.value = "";
    pass.value = "";
  },
);
watch(
  () => s.auth,
  () => {
    pass.value = "";
  },
);
async function login() {
  await s.login(email.value, pass.value, s.auth === "注册");
  pass.value = "";
}
</script>
<template>
  <div v-if="s.verifying" class="overlay">
    <div class="dialog">
      <h3>{{ s.offline ? "请联网确认登录" : "正在确认登录…" }}</h3>
      <button v-if="s.offline" @click="s.refresh">重新连接</button>
    </div>
  </div>
  <div v-show="!s.verifying" :inert="s.verifying || s.switching || !!s.auth">
    <header>
      <div class="bar">
        <button class="brand" @click="s.overview && s.go('今日')">InkPrep</button>
        <nav v-if="s.overview">
          <button
            v-for="n in ['今日', '课程', '资料库', '复习', '进展', 'AI 导师']"
            :class="{ here: section === n }"
            @click="s.go(n)"
          >
            {{ n }}
          </button>
        </nav>
        <button
          class="plain"
          aria-label="切换明暗"
          @click="
            dark = !dark;
            theme();
          "
        >
          <Sun v-if="dark" />
          <Moon v-else />
        </button>
        <button v-if="s.overview" class="plain" aria-label="我的" @click="s.go('我的')">
          <CircleUserRound />
          {{ s.guest ? "游客" : "" }}
        </button>
      </div>
    </header>
    <div class="banner" v-if="s.offline">
      暂时离线
      <button @click="s.refresh">重新连接</button>
    </div>

    <main v-if="s.overview" :class="{ wide: s.sheet }">
      <Reader v-if="s.reading" :key="s.reading.item" />
      <Work v-if="s.sheet" :key="s.sheet.id" />
      <Home v-else />
    </main>
    <div class="mobileNav" v-if="s.overview && !s.sheet">
      <button v-for="(n, i) in mobile" :class="{ here: section === n }" @click="s.go(n)">
        <component :is="icons[i]" />
        {{ i === 1 ? "学习" : n }}
      </button>
    </div>
  </div>
  <div class="toast" role="status" v-if="s.notice && !s.verifying" @click="s.notice = ''">
    {{ s.notice }}
    <X :size="15" />
  </div>
  <div class="overlay" v-if="s.auth">
    <form class="card dialog" @submit.prevent="login">
      <button
        v-if="s.guest"
        class="plain right"
        type="button"
        aria-label="返回体验"
        @click="
          s.auth = '';
          s.notice = '';
        "
      >
        <X />
      </button>
      <div class="brand">InkPrep</div>
      <h2>{{ s.auth === "登录" ? "继续学习" : "创建账号" }}</h2>
      <label>
        邮箱
        <input v-model="email" type="email" autocomplete="username" required placeholder="name@example.com" />
      </label>
      <label>
        密码
        <input
          type="password"
          v-model="pass"
          :autocomplete="s.auth === '登录' ? 'current-password' : 'new-password'"
          minlength="8"
          required
          placeholder="至少 8 位"
        />
      </label>
      <label>
        <input type="checkbox" v-model="s.publicDevice" />
        这是公用设备
      </label>
      <button class="primary stretch">{{ s.auth }}</button>
      <button
        type="button"
        class="plain stretch"
        @click="
          s.auth = s.auth === '登录' ? '注册' : '登录';
          s.notice = '';
        "
      >
        {{ s.auth === "登录" ? "注册账号" : "已有账号，去登录" }}
      </button>
      <template v-if="!s.guest">
        <hr />
        <button class="stretch" type="button" @click="s.demo">体验样课</button>
        <small>刷新或关闭后清除体验记录</small>
      </template>
      <small v-else>登录或注册后，体验记录将清除。</small>
    </form>
  </div>
  <div class="overlay" v-if="s.switching && !s.verifying">
    <div class="card dialog">
      <h2>{{ s.pendingSubmit ? "交卷结果待确认" : "还有修改未同步" }}</h2>
      <p>{{ s.changes.join("、") }}</p>
      <p v-if="s.publicDevice">公用设备不会保留草稿。联网后重试，或放弃这次修改。</p>
      <p v-else-if="!s.canKeep">{{ s.status }}</p>
      <button class="primary stretch" @click="s.retry">重试同步</button>
      <button v-if="s.canKeep" class="stretch" @click="s.leave('keep')">暂存本机并切换</button>
      <button v-if="s.changes.length" class="stretch" @click="s.leave('drop')">放弃未同步修改</button>
      <button class="plain stretch" @click="s.switching = false">取消</button>
    </div>
  </div>
</template>
