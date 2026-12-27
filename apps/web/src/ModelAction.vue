<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Permission } from "@inkprep/contracts";
import { uid, useStudy } from "./store";
const props = defineProps<{
  purpose: Permission["purpose"];
  label: string;
  area?: "annotation" | "main" | "scratch";
  text?: string;
  hidden?: boolean;
}>();
const emit = defineEmits<{ result: [text: string] }>();
const s = useStudy();
const page = uid(),
  id = s.sheet!.id;
const step = props.purpose === "transcribe" || props.purpose === "diagnose";
const content =
  props.purpose === "tutor"
    ? "question"
    : props.purpose === "diagnose"
      ? "confirmedText"
      : "strokes";
const provider = computed(() =>
  content === "strokes" ? s.overview?.ocr : s.overview?.provider,
);
const paper = computed(() => s.sheet?.draft[props.area || "main"]);
const selected = computed(
  () =>
    paper.value?.strokes.filter((l) => paper.value!.selection.includes(l.id)) ||
    [],
);
const box = computed(() => {
  const points = selected.value.flatMap((l) => l.points);
  if (!points.length) return "0 0 1 1";
  let [left, top] = points[0],
    right = left,
    bottom = top;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return [left - 12, top - 12, right - left + 24, bottom - top + 24].join(" ");
});
const dialog = ref<HTMLDialogElement>(),
  scope = ref<Permission["scope"]>("once"),
  grant = ref(""),
  working = ref(false);
const reuse = step ? "本轮练习" : "本页有效";
let epoch = 0;
async function revoke() {
  const key = grant.value;
  epoch++;
  working.value = false;
  grant.value = "";
  scope.value = "once";
  dialog.value?.close();
  if (key)
    try {
      await s.api("grants/" + key, undefined, "DELETE");
    } catch {}
}
function open() {
  if (grant.value) send();
  else dialog.value?.showModal();
}
async function send() {
  if (working.value || !provider.value || s.offline) return;
  dialog.value?.close();
  const version = ++epoch;
  working.value = true;
  const { purpose, area, text } = props;
  const source = [...paper.value!.selection];
  const data: Permission = {
    id,
    page,
    purpose,
    provider: provider.value,
    scope: scope.value,
    content,
  };
  try {
    if (!(await s.flush()) || s.sheet?.id !== id || version !== epoch) return;
    const revision = s.sheet.revision;
    if (!grant.value) {
      const permission = await s.api("grants", data);
      if (version !== epoch) {
        await s.api("grants/" + permission.grant, undefined, "DELETE");
        return;
      }
      grant.value = permission.grant;
    }
    if (version !== epoch || revision !== s.sheet?.revision) return;
    const request =
      purpose === "tutor"
        ? { question: text }
        : purpose === "diagnose"
          ? { confirmed: true, transcript: text, detail: false, source }
          : { area: area || "main", source };
    const op = uid();
    const result = await s.api("model", {
      ...request,
      purpose,
      op,
      id,
      page,
      revision,
      provider: data.provider,
      grant: grant.value,
    });
    if (
      version === epoch &&
      op === result.op &&
      result.id === s.sheet?.id &&
      s.sheet.revision === revision &&
      text === props.text
    )
      emit("result", result.text);
  } catch (e) {
    if (version === epoch) {
      s.error(e);
      void revoke();
    }
  } finally {
    if (version === epoch) {
      working.value = false;
      if (scope.value === "once") grant.value = "";
    }
  }
}
watch(provider, revoke);
watch(
  () => [
    props.text,
    paper.value?.selection.join(),
    s.sheet?.revision,
    s.sheet?.attempt?.finished,
  ],
  (now, old) => {
    if (
      now[3] !== old[3] ||
      (working.value && (now[0] !== old[0] || now[1] !== old[1])) ||
      (dialog.value?.open && (now[0] !== old[0] || now[1] !== old[1]))
    )
      void revoke();
  },
);
onMounted(() => window.addEventListener("pagehide", revoke));
onBeforeUnmount(() => {
  window.removeEventListener("pagehide", revoke);
  void revoke();
});
</script>
<template>
  <template v-if="provider">
    <button
      v-if="!hidden"
      :disabled="
        s.offline || working || (content !== 'strokes' && !text?.trim())
      "
      @click="open"
    >
      {{ working ? "处理中…" : label }}
    </button>
    <span class="grant" v-if="grant || working"
      >{{ label }} · {{ provider }} · {{ scope === "once" ? "仅本次" : reuse }}
      <button class="plain" @click="revoke">撤回授权</button></span
    >
    <dialog ref="dialog" class="card consent" @cancel="revoke">
      <h3>{{ label }}</h3>
      <p>
        {{ provider }} 将收到{{
          content === "strokes"
            ? "以下圈选笔迹"
            : content === "confirmedText"
              ? "本题题面和你确认的文字"
              : "本题题面、已开放的解析和以下提问"
        }}。
      </p>
      <svg
        v-if="content === 'strokes'"
        class="preview"
        :viewBox="box"
        aria-label="选区预览"
      >
        <polyline
          v-for="l in selected"
          :points="l.points.join(' ')"
          fill="none"
          :stroke="l.color"
          :stroke-width="l.width"
          stroke-linecap="round"
        />
      </svg>
      <blockquote v-else>{{ text }}</blockquote>
      <div v-if="purpose !== 'tutor'" class="row">
        <label
          ><input type="radio" v-model="scope" value="once" /> 仅本次</label
        >
        <label
          ><input
            type="radio"
            v-model="scope"
            :value="step ? 'attempt' : 'page'"
          />
          {{ reuse }}</label
        >
      </div>
      <small v-if="purpose === 'diagnose'"
        >获得正误反馈后，记录为核对过步骤。</small
      >
      <div class="row">
        <button @click="revoke">取消</button
        ><button class="primary" @click="send">确认发送</button>
      </div>
    </dialog>
  </template>
</template>
<style scoped>
.consent {
  width: min(420px, 92vw);
  color: var(--ink);
  margin: auto;
}
.consent::backdrop {
  background: #211d1850;
}
.consent .row {
  margin-top: 16px;
  justify-content: flex-end;
}
.consent blockquote {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: 12px 16px;
  margin: 16px 0;
  background: var(--bg);
  border-radius: 6px;
}
.preview {
  width: 100%;
  height: 130px;
  background: #fffdfa;
  border: 1px solid var(--line);
}
.grant {
  font-size: 13px;
  color: var(--muted);
}
.grant button {
  color: var(--purple);
  font-size: 13px;
}
</style>
