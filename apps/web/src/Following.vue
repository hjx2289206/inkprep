<script setup lang="ts">
import { computed, watch } from "vue";
import type { Item, Paper } from "@inkprep/contracts";
import Ink from "./Ink.vue";
import { math } from "./math";
import { useStudy } from "./store";
const props = defineProps<{ item: Item; number: number }>();
const s = useStudy();
const attempt = computed(() =>
  s.overview?.history.findLast((a) => a.item === props.item.id),
);
const available = computed(() =>
  attempt.value && !attempt.value.finished && attempt.value.mode === "practice"
    ? attempt.value.id
    : undefined,
);
const sheet = computed(() =>
  available.value ? s.neighbors[available.value] : undefined,
);
watch(
  () => attempt.value,
  async (a) => {
    const id = available.value;
    if (!id) return;
    const previous = s.neighbors[id];
    if (previous && (previous.revision === a?.revision || !s.canRefreshDraft())) return;
    const root = s.sheet?.id;
    try {
      const view = await s.api("today?id=" + id);
      if (root !== s.sheet?.id || available.value !== id || s.neighbors[id] !== previous) return;
      if (previous) {
        if (!s.canRefreshDraft()) return;
        s.replaceDraft(id);
      }
      s.neighbors[id] = view.sheet;
    } catch (e) {
      s.error(e);
    }
  },
  { immediate: true },
);
async function annotate() {
  const root = s.sheet?.id;
  const view = await s.run({
    type: "open",
    item: props.item.id,
    mode: "practice",
  });
  const next = view?.sheet;
  if (root === s.sheet?.id && next && next.attempt?.mode === "practice")
    s.neighbors[next.id] = next;
}
function update(area: "main" | "annotation", paper: Paper) {
  const x = sheet.value;
  if (!x) return;
  x.draft[area] = paper;
  s.stage(x);
}
</script>
<template>
  <article
    :inert="!!s.pendingSubmit || s.busy"
    class="following"
    :aria-label="'第 ' + number + ' 题'"
  >
    <div class="row wrap">
      <small>第 {{ number }} 题</small>
      <button class="right" @click="s.open(item.id)">
        {{
          attempt?.mode === "review" && !attempt.finished
            ? "继续复测"
            : "进入本题"
        }}
      </button>
      <button
        v-if="!sheet && !(attempt?.mode === 'review' && !attempt.finished)"
        @click="annotate"
      >
        {{ attempt?.finished ? "新建练习稿" : "在这里写" }}
      </button>
    </div>
    <template v-if="sheet" :key="sheet.id + (s.editions[sheet.id] ?? 0)">
      <Ink
        fixed
        related
        label="题面批注"
        :paper="sheet.draft.annotation"
        @change="update('annotation', $event)"
        v-slot="{ scale }"
      >
        <div class="prompt" :style="{ transform: 'scale(' + scale + ')' }">
          <h2>{{ item.title }}</h2>
          <div v-html="math(item.formula)" /></div
      ></Ink>
      <Ink
        related
        :label="'第 ' + number + ' 题演算区'"
        :paper="sheet.draft.main"
        @change="update('main', $event)"
      />
    </template>
    <template v-else
      ><h2>{{ item.title }}</h2>
      <div v-html="math(item.formula)"
    /></template>
  </article>
</template>
<style scoped>
.following {
  border-top: 1px dashed var(--muted);
  padding-block: 20px;
}
.following > .row {
  margin-bottom: 18px;
}
</style>
