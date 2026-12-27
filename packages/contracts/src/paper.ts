import type { Draft, Paper } from "./index";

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
export function empty(): Draft {
  return {
    main: blank(),
    annotation: blank(200),
    scratch: blank(),
    answer: "",
  };
}
