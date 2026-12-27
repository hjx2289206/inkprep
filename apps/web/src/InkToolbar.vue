<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Undo2,
  Redo2,
  PenLine,
  Highlighter,
  Eraser,
  Lasso,
  Hand,
  Trash2,
  Type,
  Sigma,
  Ellipsis,
} from "lucide-vue-next";
import type { Block } from "@inkprep/contracts";
import { useStudy } from "./store";
const props = defineProps<{
  inspect?: boolean;
  read?: boolean;
  infinite?: boolean;
  space: number;
  label: string;
  past: number;
  ahead: number;
}>();
const emit = defineEmits<{ undo: []; redo: []; clear: []; insert: [kind: Block["kind"]] }>();
const s = useStudy();
const tool = defineModel<number>("tool", { required: true });
const color = defineModel<string>("color", { required: true });
const width = defineModel<number>("width", { required: true });
const tools = [PenLine, Highlighter, Eraser, Lasso, Hand];
const names = ["笔", "荧光笔", "橡皮擦", "圈选", "移动"];
const colors = ["#272525", "#5955bd", "#a47a48"];
const expanded = ref(false);
const compact = computed(() => props.space < (props.infinite ? 955 : 775));
const showColors = computed(() => props.space >= (props.infinite ? 820 : 585));
watch(tool, () => (expanded.value = false));
</script>
<template>
  <div v-if="inspect" class="tools">
    <button class="on" aria-label="圈选"><Lasso /></button>
    <small>圈选原稿上的步骤进行复核</small>
  </div>
  <div v-if="!read || infinite" class="tools" :class="{ compact }">
    <strong>{{ label }}</strong>
    <template v-if="!read">
      <button aria-label="撤销" title="撤销" :disabled="!past" @click="emit('undo')"><Undo2 /></button>
      <button aria-label="重做" title="重做" :disabled="!ahead" @click="emit('redo')"><Redo2 /></button>
      <i />
      <template v-for="(icon, i) in tools" :key="names[i]">
        <button
          :aria-label="names[i]"
          :title="names[i]"
          :aria-pressed="tool === i"
          :class="{ on: tool === i }"
          @click="tool = i"
        >
          <component :is="icon" />
        </button>
      </template>
      <i />
      <template v-if="showColors">
        <button
          v-for="c in colors"
          :key="c"
          :aria-label="'墨色 ' + c"
          @click="
            color = c;
            tool = 0;
          "
        >
          <span class="dot" :class="{ chosen: c === color }" :style="{ background: c }" />
        </button>
      </template>
      <button
        v-if="compact"
        class="moreTools"
        title="墨色、粗细和插入"
        aria-label="更多工具"
        :aria-expanded="expanded"
        :class="{ selected: expanded }"
        @click="expanded = !expanded"
      >
        <Ellipsis />
      </button>
      <div v-if="!compact || expanded" class="extraTools">
        <button
          v-for="c in showColors ? [] : colors"
          :key="c"
          :aria-label="'墨色 ' + c"
          @click="
            color = c;
            tool = 0;
          "
        >
          <span class="dot" :class="{ chosen: c === color }" :style="{ background: c }" />
        </button>
        <select v-model.number="width" aria-label="粗细">
          <option :value="1.6">细</option>
          <option :value="2.8">中</option>
          <option :value="5">粗</option>
        </select>
        <button
          aria-label="插入文字"
          title="插入文字"
          @click="
            emit('insert', 'text');
            expanded = false;
          "
        >
          <Type />
        </button>
        <button
          aria-label="插入公式"
          title="插入公式"
          @click="
            emit('insert', 'latex');
            expanded = false;
          "
        >
          <Sigma />
        </button>
        <button aria-label="清空" title="清空" @click="emit('clear')"><Trash2 /></button>
        <label>
          <input type="checkbox" v-model="s.penOnly" />
          仅用笔
        </label>
      </div>
    </template>
    <slot />
  </div>
</template>
