<script setup lang="ts">
import { math } from "./math";
defineProps<{ text: string }>();
</script>
<template>
  <template v-for="(part, i) in text.split('$')" :key="i">
    <span v-if="i % 2" v-html="math(part, false)" />
    <template v-else>{{ part }}</template>
  </template>
</template>
