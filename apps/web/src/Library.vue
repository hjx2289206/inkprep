<script setup lang="ts">
import { ref, computed, nextTick } from "vue";
import { NotebookPen, Plus, ChevronRight, FilePlus2 } from "lucide-vue-next";
import NewPage from "./NewPage.vue";
import { useStudy } from "./store";
const s = useStudy();
const o = computed(() => s.overview!);
const title = ref(""),
  creating = ref(false),
  selected = ref("");
async function newBook() {
  const v = await s.run({ type: "book", title: title.value });
  if (v) {
    selected.value = title.value;
    creating.value = false;
    title.value = "";
  }
}
const creator = ref<HTMLElement>();
async function addPage(name: string) {
  creating.value = false;
  selected.value = name;
  await nextTick();
  creator.value
    ?.querySelector<HTMLInputElement>('[aria-label="页标题"]')
    ?.focus();
}
const pages = (id: string) => o.value.pages.filter((p) => p.bookId === id);
</script>
<template>
  <section v-if="s.guest" class="card">
    登录后可创建笔记本。 <button @click="s.auth = '登录'">登录</button>
  </section>
  <template v-else>
    <section class="card" ref="creator">
      <div class="row wrap">
        <h3>{{ creating ? "新建笔记本" : "新建笔记页" }}</h3>
        <button class="plain right" @click="creating = !creating">
          <Plus />{{ creating ? "新建笔记页" : "新建笔记本" }}
        </button>
      </div>
      <form v-if="creating" class="row" @submit.prevent="newBook">
        <input
          v-model.trim="title"
          placeholder="笔记本名称"
          maxlength="60"
          required
        />
        <button class="primary" :disabled="!title || s.busy">创建笔记本</button>
      </form>
      <NewPage v-else :key="selected" :book="selected" />
    </section>
    <section
      class="card"
      v-for="b in o.books"
      :key="b.id"
      :aria-label="b.title"
    >
      <div class="row">
        <h3><NotebookPen />{{ b.title }}</h3>
        <small>{{ pages(b.id).length }} 页</small>
        <button @click="addPage(b.title)" class="right plain">
          <FilePlus2 />加一页
        </button>
      </div>
      <p v-if="!pages(b.id).length">还没有笔记页。</p>
      <button
        class="line"
        v-for="p in pages(b.id)"
        :key="p.id"
        @click="s.note(p.id)"
      >
        {{ p.title }}<small v-if="p.source">题目摘录</small
        ><ChevronRight class="right" />
      </button>
    </section>
  </template>
</template>
<style scoped>
.card form {
  margin-top: 18px;
}
</style>
