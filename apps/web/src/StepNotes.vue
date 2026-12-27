<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import { useStudy } from "./store";
import InkPreview from "./InkPreview.vue";
import ModelAction from "./ModelAction.vue";

const props = defineProps<{
  source: string[];
  original: boolean;
  diagnosing: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const s = useStudy();
const sheet = computed(() => s.sheet!);
const a = computed(() => sheet.value.attempt!);
const text = ref("");
const selected = computed(() => {
  const draft = props.original ? sheet.value.snapshot! : sheet.value.draft;
  return draft.main.strokes.filter((l) => props.source.includes(l.id));
});
const form = ref<HTMLElement>();
watch(
  () => [props.original, props.source.join(",")] as const,
  ([orig, source], [prevOrig, prevSource]) => {
    if (orig === prevOrig && source === prevSource) return;
    text.value = "";
    emit("close");
  },
);
watch(
  () => props.diagnosing,
  async (show) => {
    if (show) {
      await nextTick();
      form.value?.scrollIntoView({ block: "nearest" });
    }
  },
  { immediate: true },
);
async function check(detail: boolean) {
  const x = sheet.value;
  const v = await s.run({
    type: "feedback",
    id: x.id,
    revision: x.revision,
    help: a.value.help,
    detail,
    confirmed: true,
    original: props.original,
    source: props.source,
    transcript: text.value,
  });
  if (v) emit("close");
}
async function opinion() {
  const current = sheet.value;
  const v = await s.api("today?id=" + current.id);
  if (s.sheet === current) {
    s.sheet = v.sheet;
    emit("close");
  }
}
</script>
<template>
  <div ref="form" :class="{ note: diagnosing }">
    <template v-if="diagnosing">
      <h3>{{ original ? "复核交卷原稿" : "核对这一步" }}</h3>
      <InkPreview :lines="selected" />
      <p>对照笔迹，确认下面的算式。</p>
    </template>
    <ModelAction
      :hidden="!diagnosing"
      v-if="!a.finished"
      purpose="transcribe"
      label="识别这一步"
      @result="text = $event"
    />
    <template v-if="diagnosing">
      <textarea v-model="text" maxlength="300" placeholder="输入推导步骤" />
      <small>{{
        a.finished
          ? "只更新这一步的核对记录。"
          : "核对会留下记录，查看具体纠错会计为受助。"
      }}</small>
      <button :disabled="!text.trim() || s.offline" @click="check(false)">
        确认并核对正误
      </button>
      <button :disabled="!text.trim() || s.offline" @click="check(true)">
        确认并查看纠错
      </button>
    </template>
    <ModelAction
      :hidden="!diagnosing"
      v-if="!a.finished"
      purpose="diagnose"
      label="确认并请 AI 核对"
      :text="text"
      @result="opinion"
    />
    <button v-if="diagnosing" class="plain" @click="emit('close')">
      取消核对
    </button>
  </div>
  <div
    class="note"
    v-for="f in [...a.feedback].reverse()"
    :key="f.id ?? f.time"
  >
    <small
      >{{ f.stage }} ·
      {{ f.origin === "model" ? "AI 核对意见" : "步骤核对" }}</small
    >
    <p>{{ f.transcript }}</p>
    <small v-if="f.withdrawn">已标记不适用</small>
    <template v-else>
      <div>{{ f.message }}</div>
      <p v-if="f.demonstrated?.length">
        {{ f.independent ? "独立写出" : "已写出" }} ·
        {{ f.demonstrated.join("、") }}
      </p>
      <b v-if="f.focus">{{ f.focus }}</b>
      <button v-if="f.practice" @click="s.open(f.practice)">补练一道</button>
    </template>
    <details v-if="f.excerpt?.length">
      <summary>查看当时的笔迹</summary>
      <InkPreview :lines="f.excerpt" />
      <button
        v-if="!f.withdrawn && f.id"
        class="plain"
        @click="s.run({ type: 'withdraw', id: sheet.id, feedback: f.id })"
      >
        这条记录不适用
      </button>
    </details>
  </div>
</template>
<style scoped>
.note p {
  margin: 8px 0 12px;
}
details {
  margin-top: 14px;
}
summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 14px;
}
</style>
