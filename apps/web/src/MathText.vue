<script setup lang="ts">
import InlineMath from "./InlineMath.vue";
import { math } from "./math";
defineProps<{ text: string }>();
</script>
<template>
  <template v-for="(line, i) in text.split('\n')" :key="i">
    <div
      v-if="line.startsWith('$$') && line.endsWith('$$')"
      class="equation"
      v-html="math(line.slice(2, -2))"
    />
    <p v-else>
      <InlineMath :text="line" />
    </p>
  </template>
</template>
