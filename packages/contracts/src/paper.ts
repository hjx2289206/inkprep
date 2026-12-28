import type { Draft, Paper, Item } from "./index";

export function blank(height = 600): Paper {
  return {
    generation: 0,
    height,
    strokes: [],
    objects: [],
    selection: [],
    auto: true,
  };
}
export const choiceHeight = 264;
export function empty(kind?: Item["kind"]): Draft {
  return {
    ...(kind ? { print: "compact" as const } : {}),
    main: blank(),
    annotation: blank(kind === "choice" ? choiceHeight : 200),
    scratch: blank(),
    answer: "",
  };
}

// 新书页收紧起笔留白。已有作答沿用创建时的题面高度和坐标。
export function bookDraft(kind: Item["kind"]) {
  const d = empty(kind);
  d.main.height = 100;
  if (kind !== "choice") d.annotation.height = 160;
  return d;
}
