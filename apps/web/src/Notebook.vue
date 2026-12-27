<script setup lang="ts">
import { ref, computed } from "vue";
import { FilePlus2, ArrowUpLeft } from "lucide-vue-next";
import type { Paper } from "@inkprep/contracts";
import { useStudy } from "./store";
import Ink from "./Ink.vue";
import NewPage from "./NewPage.vue";
defineProps<{ paper: Paper; locked: boolean }>();
const s = useStudy(),
  x = computed(() => s.sheet!);
const newPage = ref(false);
const pages = computed(() =>
  s.overview?.pages.filter((p) => p.book === x.value.book),
);
const origin = computed(() =>
  s.overview?.history.find((a) => a.id === x.value.source?.attempt),
);
function turn(event: Event) {
  const select = event.target as HTMLSelectElement;
  const id = select.value;
  select.value = x.value.id;
  s.note(id);
}
function original() {
  const a = origin.value;
  if (!a) return;
  if (a.finished || a.parked) s.history(a.id);
  else s.open(a.item);
}
function update(p: Paper) {
  x.value.draft.main = p;
  s.changed();
}
</script>
<template>
  <div class="notepad">
    <div class="row wrap ledger">
      <select aria-label="切换笔记页" :value="x.id" @change="turn">
        <option v-for="(p, i) in pages" :key="p.id" :value="p.id">
          {{ i + 1 }}　{{ p.title }}
        </option>
      </select>
      <button class="plain" v-if="origin" @click="original">
        <ArrowUpLeft />回到原题
      </button>
      <button class="plain right" @click="newPage = !newPage">
        <FilePlus2 />{{ newPage ? "取消" : "加一页" }}
      </button>
    </div>
    <NewPage class="note" v-if="newPage" :book="x.book" />
    <Ink
      infinite
      label="画布"
      :paper="paper"
      :locked="locked"
      @change="update"
    />
  </div>
</template>
<style scoped>
.ledger {
  margin-bottom: 10px;
}
.ledger select {
  max-width: min(400px, 55%);
}
</style>
