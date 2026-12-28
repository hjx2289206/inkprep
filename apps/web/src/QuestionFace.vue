<script setup lang="ts">
import { computed } from "vue";
import type { Item, Paper } from "@inkprep/contracts";
import { choiceHeight } from "@inkprep/contracts/paper";
import Ink from "./Ink.vue";
import { math } from "./math";

const props = defineProps<{
  item: Item;
  compact?: boolean;
  paper: Paper;
  answer: string;
  annotating: boolean;
  locked?: boolean;
  related?: boolean;
}>();
const emit = defineEmits<{ change: [paper: Paper]; answer: [value: string] }>();
// 较早的稿纸没有选项区。只增加底部空白，不缩放或改写已有坐标。
const face = computed(() => {
  const p = props.paper;
  return props.item.kind === "choice" && p.height < choiceHeight ? { ...p, height: choiceHeight } : p;
});
</script>
<template>
  <Ink
    fixed
    area="annotation"
    :related="related"
    :paper="face"
    :locked="!annotating"
    :label="related ? '题面批注' : '题面'"
    @change="emit('change', $event)"
    v-slot="{ scale }"
  >
    <div class="prompt" :class="{ compact }" :style="{ transform: 'scale(' + scale + ')' }">
      <h2>{{ item.title }}</h2>
      <div v-html="math(item.formula)" />
      <div class="answers choices" v-if="item.options">
        <button
          v-for="(option, i) in item.options"
          :key="i"
          :disabled="annotating || locked"
          :class="{ selected: answer === 'ABCD'[i] }"
          :aria-pressed="answer === 'ABCD'[i]"
          @click="emit('answer', 'ABCD'[i])"
        >
          <span>{{ "ABCD"[i] }}　{{ option }}</span>
        </button>
      </div>
    </div>
  </Ink>
</template>
<style scoped>
.prompt.compact h2 {
  font-size: 20px;
}
.prompt.compact :deep(.katex-display) {
  font-size: 19px;
}
.prompt.compact .choices button {
  font-size: 19px;
}
.choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  position: absolute;
  inset: 162px 0 auto;
  max-width: none;
  margin: 0;
}
.choices button {
  height: 96px;
  padding: 0;
  font-size: 24px;
  background: transparent;
  border: none;
  opacity: 1;
}
.choices button:enabled {
  pointer-events: auto;
}
.choices span {
  display: block;
  width: 100%;
  border: 1.5px solid var(--line);
  border-radius: 7px;
  padding: 8px 4px;
}
.choices button:enabled:hover span {
  background: var(--tint);
}
.choices button.selected span {
  color: var(--purple);
  border-color: currentColor;
  background: color-mix(in srgb, var(--purple) 7%, var(--paper));
}
</style>
