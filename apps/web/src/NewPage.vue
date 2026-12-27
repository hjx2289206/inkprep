<script setup lang="ts">
import { ref } from "vue";
import { Plus } from "lucide-vue-next";
import type { Action } from "@inkprep/contracts";
import { useStudy } from "./store";

const props = defineProps<{
  book?: string;
  area?: "main" | "annotation" | "scratch";
}>();
const s = useStudy();
const name = ref(props.book ?? (props.area ? "数学摘录" : ""));
const title = ref(props.area ? (s.item?.chapter ?? "") + "演算" : "");
const list = crypto.randomUUID();

async function create() {
  if (!name.value || !title.value) return;
  const page = { book: name.value, title: title.value };
  let action: Action = { type: "page", ...page };
  if (props.area) {
    const x = s.sheet!;
    action = {
      type: "excerpt",
      ...page,
      id: x.id,
      revision: x.revision,
      area: props.area,
      source: [...x.draft[props.area].selection],
    };
  }
  await s.run(action, true);
}
</script>
<template>
  <form class="row wrap create" @submit.prevent="create">
    <input
      v-model.trim="name"
      aria-label="笔记本"
      placeholder="选择或填写笔记本名称"
      required
      :list="list"
      maxlength="60"
    />
    <datalist :id="list">
      <option v-for="b in s.overview?.books" :key="b.id" :value="b.title" />
    </datalist>
    <input
      v-model.trim="title"
      aria-label="页标题"
      placeholder="页标题"
      maxlength="60"
      required
    />
    <button class="primary" :disabled="!title || !name || s.offline || s.busy">
      <Plus />{{ area ? "保存摘录" : "新建画布" }}
    </button>
  </form>
</template>
<style scoped>
.create input {
  flex: 1 1 180px;
  width: auto;
}
</style>
