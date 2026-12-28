<script setup lang="ts">
import InlineMath from "./InlineMath.vue";
import { choiceHeight } from "@inkprep/contracts/paper";

defineProps<{
  options: string[];
  answer: string;
  height: number;
  locked?: boolean;
}>();
const emit = defineEmits<{ answer: [value: string] }>();
const letters = "ABCD";
</script>

<template>
  <div class="choices" :class="{ legacy: height < choiceHeight }">
    <button
      v-for="(option, i) in options"
      :key="i"
      type="button"
      :disabled="locked"
      :aria-label="letters[i] + ' ' + option"
      :aria-pressed="answer === letters[i]"
      :class="{ selected: answer === letters[i] }"
      @click="emit('answer', letters[i])"
    >
      <span>{{ letters[i] }}</span>
      <div><InlineMath :text="option" /></div>
    </button>
  </div>
</template>

<style scoped>
.choices {
  position: absolute;
  top: 114px;
  left: 38px;
  display: grid;
  justify-items: start;
  --choice-color: var(--accent, var(--purple));
}
.choices button {
  min-width: 140px;
  height: 42px;
  justify-content: start;
  padding: 0 12px;
  gap: 14px;
  background: transparent;
  color: var(--ink);
  border: none;
  opacity: 1;
  font: 16px var(--serif);
}
.choices button:enabled {
  pointer-events: auto;
}
.choices button > span {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1.5px solid color-mix(in srgb, var(--choice-color) 60%, var(--line));
  border-radius: 5px;
  color: var(--choice-color);
  font:
    600 15px Georgia,
    serif;
}
.choices button:enabled:hover > span {
  border-color: var(--choice-color);
}
.choices button.selected > span {
  color: var(--paper);
  border-color: var(--choice-color);
  background: var(--choice-color);
}
/* 已保存的横排题面沿用原来的选项中心。 */
.legacy {
  inset: 174px 0 auto;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  justify-items: stretch;
}
.legacy button {
  height: 68px;
  justify-content: center;
}
.prompt .legacy {
  top: 162px;
}
.prompt .legacy button {
  height: 96px;
}
</style>
