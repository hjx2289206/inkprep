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
// 旧稿的横排选项占 264，竖排四行需要 288。保留旧稿高度以定位原批注。
export const choiceHeight = 288;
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
