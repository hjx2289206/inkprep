import { computed, nextTick, ref, watch } from "vue";
import { defineStore } from "pinia";
import type { View, Action, Overview, Sheet, Lesson } from "@inkprep/contracts";
import { useDrafts } from "./drafts";
import { captureDraft } from "./inkGeometry";
export function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}
export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // 局域网 HTTP 页面没有 randomUUID，仍使用浏览器提供的随机数生成 UUID v4。
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^(........)(....)(....)(....)/, "$1-$2-$3-$4-");
}
const connectionLost = "暂时无法连接，联网后再试";
const awaitingResult = "暂时没收到交卷结果，请查询后再继续";
type ApiError = Error & { status?: number; changed?: boolean };

export const useStudy = defineStore("study", () => {
  const user = ref(""),
    guest = ref(""),
    overview = ref<Overview>(),
    sheet = ref<Sheet>();
  const reading = ref<{ item: string; lesson: Lesson; margin: string; practice: boolean; zoom: number[] }>();
  const page = ref("今日"),
    notice = ref(""),
    busy = ref(false),
    offline = ref(false),
    auth = ref("");
  const publicDevice = ref(false),
    switching = ref(false),
    verifying = ref(false);
  const pendingSubmit = ref("");
  const focused = ref(false);
  let origin = { page: "今日", y: 0 };
  const hinting = ref(new Set<string>());
  const item = computed(() => overview.value?.items.find((q) => q.id === sheet.value?.attempt?.item));
  const neighbors = ref<Record<string, Sheet>>({});
  // 远端替换原稿时重建画布的撤销记录。本机自动保存不打断连续书写。
  const editions = ref<Record<string, number>>({});
  const edits = new Set<symbol>();
  function holdDraft() {
    const key = Symbol();
    edits.add(key);
    return () => edits.delete(key);
  }
  function canRefreshDraft() {
    return !busy.value && !queue.size && !edits.size && !pendingSubmit.value;
  }
  function replaceDraft(id: string) {
    editions.value[id] = (editions.value[id] ?? 0) + 1;
  }
  const channel = new BroadcastChannel("inkprep.session");
  const drafts = useDrafts(),
    { queue } = drafts;
  const canKeep = computed(() => !publicDevice.value && drafts.secure.value);
  const status = computed(() => {
    if (!queue.size) return guest.value ? "" : "已保存";
    if (drafts.failed.size) return "暂存失败，请保留此页";
    if (!offline.value) return "保存中…";
    if (canKeep.value) return "草稿已暂存本机";
    return "尚未同步，请保留此页";
  });
  const changes = computed(() => [
    ...new Set(
      [...queue.values()].map(({ action }) => {
        const o = overview.value;
        if (action.type === "late") return "旧稿查看记录";
        if (action.type !== "save") return "未同步修改";
        const target = o?.history.find((a) => a.id === action.id);
        return (
          o?.pages.find((p) => p.id === action.id)?.title ??
          o?.items.find((q) => q.id === target?.item)?.title ??
          "练习稿"
        );
      }),
    ),
  ]);
  const prefix = () => location.origin + "/" + user.value + "/";
  const tab = uid();
  let epoch = 0,
    progress = "",
    timer = 0;
  let flight: Promise<boolean> | undefined;
  function reset() {
    reading.value = undefined;
    epoch++;
    clearTimeout(timer);
    flight = undefined;
    progress = "";
    editions.value = {};
    edits.clear();
    drafts.reset();
    neighbors.value = {};
    user.value = "";
    guest.value = "";
    overview.value = undefined;
    sheet.value = undefined;
    page.value = "今日";
    notice.value = "";
    auth.value = "登录";
    pendingSubmit.value = "";
    focused.value = false;
    origin = { page: "今日", y: 0 };
    hinting.value.clear();
    switching.value = false;
    busy.value = false;
    verifying.value = false;
  }

  async function api(path: string, body?: unknown, method = body ? "POST" : "GET") {
    const before = epoch;
    const sample = guest.value && (path === "study" || path.startsWith("today"));
    if (sample) {
      body = { progress, command: body, id: path.split("?id=")[1] };
      path = "guest/study";
      method = "POST";
    }
    const response = await fetch("/api/" + path, {
      method,
      keepalive: method === "DELETE",
      signal: AbortSignal.timeout(path === "model" ? 35000 : 10000),
      headers: {
        "x-inkprep": "1",
        ...(user.value ? { "x-user": user.value } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    if (before !== epoch) throw Object.assign(Error("账号已切换"), { changed: true });
    if (!response.ok) {
      if (response.status === 401 && path !== "sessions") reset();
      throw Object.assign(Error(data.error), { status: response.status });
    }
    if (sample && data.progress) progress = data.progress;
    offline.value = false;
    if (notice.value === connectionLost) notice.value = "";
    return data;
  }
  function error(e: unknown) {
    const cause = e as ApiError;
    if (cause.changed) return;
    if (cause.status) {
      notice.value = cause.message;
      return;
    }
    offline.value = true;
    notice.value = connectionLost;
  }
  function closeSheet(next: string) {
    reading.value = undefined;
    focused.value = false;
    neighbors.value = {};
    sheet.value = undefined;
    page.value = next;
  }
  function display(v: View, select = false) {
    if (v.overview.user !== user.value) return;
    overview.value = v.overview;
    if (reading.value && (select || sectionAttempts(reading.value.item).some((a) => a.mode === "review"))) {
      reading.value = undefined;
    }
    const a = sheet.value?.attempt;
    if (a && v.overview.history.some((r) => r.id === a.id && r.openBook)) a.openBook = true;
    const item = a?.item ?? sheet.value?.source?.item;
    if (
      item &&
      v.overview.history.some((x) => x.item === item && x.id !== a?.id && x.mode === "review" && !x.finished)
    )
      closeSheet(sheet.value?.source ? "资料库" : "复习");
    if (v.sheet && neighbors.value[v.sheet.id]) neighbors.value[v.sheet.id] = v.sheet;
    if (v.sheet && (select || sheet.value?.id === v.sheet.id)) {
      if (select) {
        if (!sheet.value) origin = { page: page.value, y: window.scrollY };
        neighbors.value = {};
      }
      sheet.value = v.sheet;
      if (select) {
        page.value = v.sheet.book ? "笔记" : "练习";
        window.scrollTo(0, 0);
      }
    }
    if (v.conflict) {
      if (v.sheet) replaceDraft(v.sheet.id);
      if (!v.sheet) {
        closeSheet("进展");
        notice.value = "本轮已变更，迟到的修改可从学习记录查看。";
      } else notice.value = "另一台设备已更新。你的修改保存在「冲突副本」里。";
    }
  }
  function changed() {
    if (sheet.value) stage(sheet.value);
  }
  function stage(x: Sheet) {
    if (pendingSubmit.value || switching.value || verifying.value) return;
    const key = prefix() + tab + "/" + x.id;
    drafts.put(key, {
      op: uid(),
      receipt: x.receipt,
      action: {
        type: "save",
        id: x.id,
        revision: x.revision,
        draft: captureDraft(x.draft),
      },
    });
    clearTimeout(timer);
    timer = window.setTimeout(() => flush(), 350);
  }

  function submitToken(op: string) {
    pendingSubmit.value = op;
    if (guest.value) return;
    const key = prefix() + "submit";
    if (op) sessionStorage.setItem(key, op);
    else sessionStorage.removeItem(key);
  }

  async function sync() {
    if (!user.value) return false;
    const before = epoch;
    let resource = "";
    try {
      if (pendingSubmit.value) {
        const r = guest.value ? { done: false } : await api("status/" + pendingSubmit.value);
        submitToken("");
        if (notice.value === awaitingResult) notice.value = "";
        if (r.done) display(r.view, true);
        else notice.value = "提交尚未收到，请核对后重新提交";
      }
      while (queue.size) {
        const [key, record] = queue.entries().next().value!;
        const action = record.action;
        resource = "id" in action ? action.id : "";
        const v: View = await api("study", record);
        if (before !== epoch) return false;
        if (v.conflict && v.sheet && edits.size) return false;
        const latest = queue.get(key);
        if (latest !== record) {
          // 保存过程中又写了一笔。沿用刚确认的版本，但保留最新本机内容。
          if (
            action.type === "save" &&
            latest?.action.type === "save" &&
            v.sheet &&
            !v.conflict &&
            v.sheet.revision === action.revision + 1
          ) {
            const revision = v.sheet.revision;
            drafts.put(key, {
              ...latest,
              action: { ...latest.action, revision },
            });
            if (sheet.value?.id === resource) sheet.value.revision = revision;
            if (neighbors.value[resource]) neighbors.value[resource].revision = revision;
          }
          continue;
        }
        drafts.put(key);
        const superseded = action.type === "save" && !v.conflict && v.sheet?.revision !== action.revision + 1;
        if (superseded && v.sheet) replaceDraft(v.sheet.id);
        display(v);
        if (superseded) {
          if (!v.sheet && sheet.value?.id === resource) closeSheet(sheet.value.book ? "资料库" : "进展");
          notice.value = "上次保存已确认，另一台设备有更新，请核对后再继续。";
          return false;
        }
        if (v.conflict) return false;
      }
      return true;
    } catch (e) {
      if (before !== epoch) return false;
      error(e);
      if ((e as ApiError).status === 403 && resource) {
        drafts.forget(resource);
        delete neighbors.value[resource];
        if (sheet.value?.id === resource) closeSheet("今日");
      }
      return false;
    }
  }
  function flush() {
    if (!flight) {
      const current = sync().finally(() => {
        if (flight === current) flight = undefined;
      });
      flight = current;
    }
    return flight;
  }
  async function run(action: Action, select = false) {
    if (busy.value || switching.value || verifying.value) return;
    const before = epoch;
    busy.value = true;
    notice.value = "";
    try {
      if (!(await flush()) || before !== epoch) return;
      const x = sheet.value;
      if ("revision" in action && x?.id === action.id) {
        action.revision = x.revision;
        if ("help" in action && action.help !== x.attempt!.help) {
          notice.value = "练习已更新，请重新核对";
          return;
        }
      }
      const op = uid();
      if (action.type === "submit") submitToken(op);
      const receipt =
        "id" in action && action.id === x?.id && action.type !== "history" ? x.receipt : undefined;
      const result = await api("study", { op, action, receipt });
      if (pendingSubmit.value) submitToken("");
      display(result, select);
      return result as View;
    } catch (e) {
      if (before !== epoch) return;
      const status = (e as ApiError).status;
      if (pendingSubmit.value && status && status < 500 && status !== 408) submitToken("");
      error(e);
      if (status && pendingSubmit.value) notice.value = awaitingResult;
      if ((e as ApiError).status === 409 && sheet.value?.attempt?.finished) closeSheet("复习");
    } finally {
      if (before === epoch) busy.value = false;
    }
  }
  async function hint() {
    const id = sheet.value?.id;
    if (!id || busy.value || hinting.value.has(id) || pendingSubmit.value) return;
    const before = epoch;
    hinting.value.add(id);
    try {
      if (!(await flush()) || sheet.value?.id !== id) return;
      const { revision, attempt } = sheet.value;
      const action = { type: "hint", id, revision, help: attempt!.help } as const;
      // 游客只有一份页内进度，操作按顺序处理。
      if (guest.value) return await run(action);
      const v: View = await api("study", { op: uid(), action });
      const current = sheet.value?.attempt;
      const received = v.sheet?.attempt;
      if (
        !current ||
        current.id !== id ||
        current.finished ||
        received?.id !== id ||
        current.help > received.help
      )
        return;
      current.hints = received.hints;
      current.assisted = received.assisted;
      current.help = received.help;
    } catch (e) {
      if (before === epoch && sheet.value?.id === id) error(e);
    } finally {
      if (before === epoch) hinting.value.delete(id);
    }
  }
  async function go(next: string) {
    if (busy.value || verifying.value) return;
    const before = epoch;
    if (!(await flush()) && (queue.size || pendingSubmit.value)) {
      if (next === "我的") switching.value = true;
      return;
    }
    if (before !== epoch) return;
    closeSheet(next);
    notice.value = "";
    window.scrollTo(0, 0);
    const last = overview.value;
    try {
      const v = await api("today");
      if (page.value === next && last === overview.value && !sheet.value) display(v);
    } catch (e) {
      if (page.value === next && last === overview.value) error(e);
    }
  }
  async function back() {
    const { page: from, y } = origin;
    await go(from);
    await nextTick();
    if (!sheet.value && page.value === from) window.scrollTo(0, y);
  }
  async function open(id: string, mode: "practice" | "again" | "review" = "practice") {
    return run({ type: "open", item: id, mode: mode === "practice" ? "current" : mode }, true);
  }
  function sectionAttempts(id: string) {
    const o = overview.value!;
    const section = o.items.find((q) => q.id === id)?.sectionId;
    return o.history.filter(
      (a) => !a.finished && !a.parked && o.items.some((q) => q.id === a.item && q.sectionId === section),
    );
  }
  async function readLesson(id: string, practice = false) {
    const attempts = sectionAttempts(id);
    if (attempts.some((a) => a.mode === "review")) {
      notice.value = "这部分正在复测，交卷后再看讲解。";
      return;
    }
    const current = sheet.value?.id;
    const v = await run({ type: "lesson", item: id });
    if (!v?.lesson || !v.sheet || sheet.value?.id !== current) return;
    if (reading.value) delete neighbors.value[reading.value.margin];
    // 空白讲义可以重新排版。首次落笔后连同版式保存，已有笔迹不挪动。
    if (!v.sheet.draft.main.strokes.length) v.sheet.draft.print = "compact";
    for (const x of [v.sheet, ...(v.exercises ?? [])]) neighbors.value[x.id] = x;
    reading.value = {
      item: id,
      lesson: v.lesson,
      margin: v.sheet.id,
      practice,
      zoom: reading.value?.zoom ?? [100, 100],
    };
  }
  async function history(id: string, select = true) {
    const o = overview.value!;
    const a = o.history.find((x) => x.id === id);
    if (!a) return;
    if (
      (o.due[a.item] || o.history.some((x) => x.item === a.item && !x.finished && !x.parked)) &&
      !guest.value &&
      !confirm(
        select
          ? "查看这次作答会影响本轮独立作答，待复测的题将重新计时。继续查看？"
          : "查看解法后，复测将从现在起再等 24 小时。继续查看？",
      )
    )
      return;
    return run({ type: "history", id }, select);
  }
  // 只在学生主动打开已经加载的旧内容时记录。后台更新不计。
  async function reveal() {
    const x = sheet.value;
    if (!x?.attempt?.finished || !x.receipt || busy.value) return false;
    if (!offline.value) {
      const view = await run({ type: "history", id: x.id });
      if (view?.sheet?.id === x.id) return true;
      if (!offline.value || sheet.value?.id !== x.id) return false;
    }
    if (!x.solution) {
      notice.value = "请联网后查看解法。";
      return false;
    }
    const op = uid(),
      key = prefix() + tab + "/seen/" + op;
    drafts.put(key, {
      op,
      action: { type: "late", id: x.id, after: x.receipt },
    });
    return true;
  }
  async function note(id: string) {
    const o = overview.value!;
    const source = o.pages.find((x) => x.id === id)?.source;
    if (source) {
      const original = o.history.find((x) => x.id === source.attempt);
      const studying = o.history.some((a) => a.item === source.item && !a.finished && !a.parked);
      if (
        (original?.finished || original?.parked) &&
        (o.due[source.item] || studying) &&
        !confirm("这页摘录包含旧解法。打开会影响独立作答，待复测的题将重新计时。继续查看？")
      )
        return;
    }
    return run({ type: "note", id }, true);
  }

  async function enter(id: string, shared: boolean) {
    reset();
    user.value = id;
    auth.value = "";
    publicDevice.value = shared;
    const before = epoch;
    pendingSubmit.value = sessionStorage.getItem(prefix() + "submit") || "";
    if (!shared) await drafts.restore(prefix());
    if (before !== epoch) return;
    await flush();
    if (before === epoch) display(await api("today"));
  }
  async function login(email: string, password: string, register: boolean) {
    try {
      const { user: id } = await api("sessions", {
        email,
        password,
        register,
        publicDevice: publicDevice.value,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      localStorage.removeItem("signed-out");
      channel.postMessage("change");
      await enter(id, publicDevice.value);
    } catch (e) {
      error(e);
    }
  }
  async function demo() {
    try {
      const data = await api("guest", {});
      reset();
      progress = data.progress;
      guest.value = data.overview.user;
      user.value = guest.value;
      auth.value = "";
      display(data);
    } catch (e) {
      error(e);
    }
  }
  async function leave(choice = "") {
    if (guest.value) {
      reset();
      return;
    }
    if (!choice && !(await flush()) && (queue.size || pendingSubmit.value)) {
      switching.value = true;
      return;
    }
    await drafts.settled();
    if (choice === "keep" && !canKeep.value) return;
    if (choice === "drop") {
      if (!confirm("放弃此设备尚未同步的修改？")) return;
      try {
        await drafts.discard();
      } catch {
        notice.value = "未能清除本机草稿，请检查后重试";
        return;
      }
    }
    localStorage.setItem("signed-out", "1");
    channel.postMessage("change");
    try {
      await api("sessions/current", undefined, "DELETE");
    } catch {}
    reset();
  }
  async function retry() {
    if (await flush()) {
      switching.value = false;
      notice.value = "";
      await go("我的");
    }
  }

  let refreshing = false;
  async function refresh() {
    if (!user.value || busy.value || refreshing) return;
    refreshing = true;
    let verified = false;
    let reading: Sheet | undefined;
    const before = epoch;
    try {
      if (guest.value) {
        // 没有待同步笔迹时，也要确认样课服务已经恢复。
        if ((await flush()) && before === epoch && offline.value) await api("today");
        return;
      }
      if (localStorage.getItem("signed-out") || (await api("session")).user !== user.value) {
        reset();
        return;
      }
      verified = true;
      if (!(await flush()) || before !== epoch) return;
      const last = overview.value;
      const v: View = await api("today");
      // 等待概览时可能已经切题或保存，旧概览不能替换新页面。
      if (last !== overview.value || busy.value || queue.size) return;
      display(v);
      const x = sheet.value;
      if (!x || x.attempt?.parked) return;
      const a = v.overview.history.find((a) => a.id === x.id);
      if (x.attempt?.finished) {
        // 只接收资格修订，原稿和订正不在后台重新打开。
        x.attempt.uncertain = a?.uncertain;
        x.attempt.seenBeforeSubmission = a?.seenBeforeSubmission;
        x.attempt.selfMistake = a?.selfMistake;
        return;
      }
      const current = a ?? v.overview.pages.find((p) => p.id === x.id);
      if (!current || a?.finished || a?.parked) {
        closeSheet(x.book ? "资料库" : "进展");
        return;
      }
      if (!canRefreshDraft() || (current.revision === x.revision && a?.help === x.attempt?.help)) return;
      reading = x;
      const fresh = x.source
        ? await api("study", {
            op: uid(),
            receipt: x.receipt,
            action: { type: "note", id: x.id },
          })
        : await api("today?id=" + x.id);
      if (canRefreshDraft() && sheet.value === x) {
        if (fresh.sheet?.revision !== x.revision) replaceDraft(x.id);
        display(fresh);
      }
    } catch (e) {
      if (reading && sheet.value !== reading) return;
      if ((e as ApiError).status === 409) closeSheet("进展");
      else error(e);
    } finally {
      refreshing = false;
      if (verified && before === epoch && !document.hidden) verifying.value = false;
    }
  }
  async function boot() {
    try {
      const session = !localStorage.getItem("signed-out") && (await api("session"));
      if (session?.user) await enter(session.user, session.publicDevice);
      else auth.value = "登录";
    } catch (e) {
      auth.value = "登录";
      error(e);
    }
  }
  channel.onmessage = () => {
    if (!guest.value) reset();
  };
  window.addEventListener("online", refresh);
  window.addEventListener("offline", () => (offline.value = true));
  window.addEventListener("pagehide", () => {
    if (guest.value) reset();
    else if (user.value) verifying.value = true;
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (user.value && !guest.value) verifying.value = true;
    } else refresh();
  });
  window.setInterval(() => {
    if (!document.hidden && (sheet.value || queue.size || offline.value || verifying.value)) refresh();
  }, 4000);
  window.setInterval(() => {
    if (!document.hidden && !sheet.value && !offline.value) refresh();
  }, 15000);
  watch(page, (name) => (document.title = "InkPrep · " + name));
  watch(drafts.warning, (message) => {
    if (message) notice.value = message;
  });
  return {
    neighbors,
    reading,
    readLesson,
    holdDraft,
    canRefreshDraft,
    replaceDraft,
    editions,
    stage,
    reveal,
    pendingSubmit,
    page,
    sheet,
    overview,
    auth,
    publicDevice,
    guest,
    notice,
    status,
    busy,
    offline,
    switching,
    verifying,
    changes,
    canKeep,
    item,
    boot,
    login,
    demo,
    leave,
    retry,
    open,
    go,
    back,
    focused,
    history,
    note,
    changed,
    run,
    hint,
    hinting,
    refresh,
    api,
    flush,
    error,
  };
});
