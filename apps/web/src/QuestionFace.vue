<script setup lang="ts">
import InlineMath from "./InlineMath.vue";
import { computed } from "vue";
import type { Item, Paper } from "@inkprep/contracts";
import ChoiceList from "./ChoiceList.vue";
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
  return props.item.kind === "choice" && p.height < 264 ? { ...p, height: 264 } : p;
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
      <h2><InlineMath :text="item.title" /></h2>
      <div v-html="math(item.formula)" />
      <ChoiceList
        v-if="item.options"
        :options="item.options"
        :answer="answer"
        :height="face.height"
        :locked="annotating || locked"
        @answer="emit('answer', $event)"
      />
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
</style>
