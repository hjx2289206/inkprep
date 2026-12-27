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
    main: blank(),
    annotation: blank(kind === "choice" ? choiceHeight : 200),
    scratch: blank(),
    answer: "",
  };
}
