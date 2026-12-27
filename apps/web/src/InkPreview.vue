<script setup lang="ts">
import { computed } from "vue";
import type { Stroke } from "@inkprep/contracts";
import { bounds } from "./inkGeometry";
const props = defineProps<{ lines: Stroke[] }>();
const box = computed(() => {
  const b = bounds(props.lines);
  return b
    ? [b.left - 12, b.top - 12, b.width + 24, b.height + 24].join(" ")
    : "0 0 1 1";
});
</script>
<template>
  <svg class="preview" :viewBox="box" aria-label="选区预览">
    <path
      v-for="line in lines"
      :key="line.id"
      :d="'M' + line.points.join(' L') + ' l0.01 0.01'"
      fill="none"
      :stroke="line.color"
      :stroke-width="line.width"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
<style scoped>
.preview {
  width: 100%;
  height: 112px;
  background: #fffdfa;
  border: 1px solid var(--line);
  border-radius: 6px;
}
</style>
