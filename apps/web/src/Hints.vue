<script setup lang="ts">
import InlineMath from "./InlineMath.vue";
import { computed } from "vue";
import type { Hint } from "@inkprep/contracts";
import { math } from "./math";
import { useStudy } from "./store";
const s = useStudy();
const a = computed(() => s.sheet!.attempt!);
const steps = computed<Hint[]>(() => a.value.hints.map((h) => (typeof h === "string" ? { text: h } : h)));
const current = computed(() => steps.value.at(-1));
const count = computed(() => s.item!.hintCount ?? 0);
const waiting = computed(() => s.hinting.has(a.value.id));
</script>
<template>
  <template v-if="current && !a.finished">
    <div class="hintProgress row purple">
      <span>提示 {{ steps.length }} / {{ count }}</span>
      <div class="right">
        <i v-for="i in count" :key="i" :class="{ seen: i <= steps.length }" />
      </div>
    </div>
    <p class="lead"><InlineMath :text="current.text" /></p>
    <div v-if="current.formula" class="equation" v-html="math(current.formula)" />
  </template>
  <template v-if="!a.finished">
    <p v-if="!steps.length">使用提示后，明天可以再独立练一次。</p>
    <div class="row wrap actions">
      <small v-if="count === steps.length">本题提示已看完</small>
      <button v-else :disabled="s.offline || s.busy || waiting" @click="s.hint">
        {{ waiting ? "正在获取…" : steps.length ? "再提示一步" : "看提示" }}
      </button>
      <button @click="$emit('close')">我自己试试</button>
    </div>
    <p v-if="s.item?.kind === 'written'">在作答区圈选笔迹，可检查这一步。</p>
  </template>
  <details v-if="steps.length > (a.finished ? 0 : 1)" class="history">
    <summary>{{ a.finished ? "已经看过的提示" : "前面的提示" }}</summary>
    <div v-for="(h, i) in a.finished ? steps : steps.slice(0, -1)" :key="i">
      <p>
        <b class="purple">提示 {{ i + 1 }}</b>
        <br />
        <InlineMath :text="h.text" />
      </p>
      <div class="equation" v-if="h.formula" v-html="math(h.formula)"></div>
    </div>
  </details>
</template>
<style scoped>
.hintProgress {
  margin-top: 28px;
  font-weight: 550;
}
.hintProgress .right {
  display: flex;
  gap: 6px;
  width: 40%;
}
.hintProgress i {
  flex: 1;
  height: 4px;
  background: var(--line);
  border-radius: 4px;
}
.hintProgress .seen {
  background: var(--purple);
}
.lead {
  font: 700 23px/1.6 var(--serif);
}
.actions {
  margin: 22px 0;
  gap: 10px;
}
.actions button {
  flex: 1;
}
.history {
  margin-top: 18px;
}
.history summary {
  color: var(--muted);
  cursor: pointer;
}
@media (max-width: 960px) {
  .hintProgress {
    margin-top: 10px;
  }
  .lead {
    font-size: 19px;
    margin: 10px 0;
  }
  .actions {
    margin: 12px 0;
  }
}
</style>
