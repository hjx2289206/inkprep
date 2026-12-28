<script setup lang="ts">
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
      <template v-for="(part, j) in line.split('$')" :key="j">
        <span v-if="j % 2" v-html="math(part, false)" />
        <template v-else>{{ part }}</template>
      </template>
    </p>
  </template>
</template>
