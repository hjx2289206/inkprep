import { computed, shallowReactive, ref } from "vue";
import { createStore, del, promisifyRequest, set } from "idb-keyval";
import type { Action } from "@inkprep/contracts";

export type Pending = { op: string; action: Action; receipt?: string };
const storage = createStore("keyval-store", "keyval");

export function useDrafts() {
  const queue = shallowReactive(new Map<string, Pending>());
  const saved = shallowReactive(new Map<string, string>());
  const failed = shallowReactive(new Set<string>());
  const warning = ref("");
  const secure = computed(
    () => queue.size > 0 && [...queue].every(([k, v]) => saved.get(k) === v.op),
  );
  let writing = Promise.resolve(),
    epoch = 0,
    local = false;

  function reset() {
    epoch++;
    local = false;
    queue.clear();
    saved.clear();
    failed.clear();
    warning.value = "";
  }

  async function restore(prefix: string) {
    local = true;
    const session = epoch;
    try {
      const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      const [keys, values] = await storage("readonly", (store) =>
        Promise.all([
          promisifyRequest(store.getAllKeys(range)),
          promisifyRequest(store.getAll(range) as IDBRequest<Pending[]>),
        ]),
      );
      if (session !== epoch) return;
      keys.forEach((key, i) => {
        queue.set(String(key), values[i]);
        saved.set(String(key), values[i].op);
      });
    } catch {
      if (session === epoch)
        warning.value = "暂时无法读取本机草稿，请保持联网。";
    }
  }

  function put(key: string, record?: Pending) {
    if (record) queue.set(key, record);
    else queue.delete(key);
    saved.delete(key);
    if (!local) return;
    const session = epoch;
    writing = writing
      .then(async () => {
        if (record) await set(key, record, storage);
        else await del(key, storage);
        if (epoch !== session || queue.get(key) !== record) return;
        if (record) saved.set(key, record.op);
        failed.delete(key);
      })
      .catch(() => {
        if (session !== epoch) return;
        if (record && queue.get(key) === record) failed.add(key);
        if (!record) warning.value = "本机草稿未能清理，请重新登录后核对。";
      });
  }

  function forget(id: string) {
    for (const [key, { action }] of queue) {
      if ("id" in action && action.id === id) put(key);
    }
  }
  async function discard() {
    await writing;
    if (local)
      await storage("readwrite", (store) => {
        for (const k of queue.keys()) store.delete(k);
        return promisifyRequest(store.transaction);
      });
    reset();
  }
  return {
    queue,
    put,
    forget,
    restore,
    reset,
    secure,
    failed,
    warning,
    discard,
    settled: () => writing,
  };
}
