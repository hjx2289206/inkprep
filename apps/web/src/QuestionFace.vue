<script setup lang="ts">
import { computed, ref } from "vue";
import type { Item, Paper } from "@inkprep/contracts";
import { choiceHeight } from "@inkprep/contracts/paper";
import Ink from "./Ink.vue";
import { math } from "./math";

const props = defineProps<{
  item: Item;
  paper: Paper;
  answer: string;
  annotating: boolean;
  locked?: boolean;
  related?: boolean;
  bookTool?: number;
}>();
const emit = defineEmits<{ change: [paper: Paper]; answer: [value: string] }>();
// 轻点印刷选项即选答。笔尖画圈仍是批注，不能改写答案。
const choices = ref<HTMLElement>();
function pick(e: PointerEvent) {
  const options = choices.value!.querySelectorAll("button");
  for (const [i, option] of options.entries()) {
    const r = option.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      emit("answer", "ABCD"[i]);
      return true;
    }
  }
  return false;
}
// 较早的稿纸没有选项区。只增加底部空白，不缩放或改写已有坐标。
const face = computed(() => {
  const p = props.paper;
  return props.item.kind === "choice" && p.height < choiceHeight ? { ...p, height: choiceHeight } : p;
});
</script>
<template>
  <Ink
    fixed
    :book="
      bookTool === undefined ? undefined : { tool: bookTool, tap: item.options && !locked ? pick : undefined }
    "
    area="annotation"
    :related="related"
    :paper="face"
    :locked="!annotating"
    :label="related ? '题面批注' : '题面'"
    @change="emit('change', $event)"
    v-slot="{ scale }"
  >
    <div class="prompt" :style="{ transform: 'scale(' + scale + ')' }">
      <h2>{{ item.title }}</h2>
      <div v-html="math(item.formula)" />
      <div ref="choices" class="answers choices" v-if="item.options">
        <button
          v-for="(option, i) in item.options"
          :key="i"
          :disabled="(annotating && bookTool === undefined) || locked"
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
