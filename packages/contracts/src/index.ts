import { z } from "zod";
const coord = z.number().min(-1e7).max(1e7);
const id = z.uuid();
const point = z.tuple([coord, coord]);
const stroke = z.object({
  id,
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  width: z.number().positive().max(40),
  points: z.array(point).min(1).max(30000),
});
const object = z.object({
  id,
  x: coord,
  y: coord,
  kind: z.enum(["text", "latex"]),
  value: z.string().trim().min(1).max(2500),
  source: z.array(id),
  revision: z.int().nonnegative(),
});
export const paper = z.object({
  generation: z.int().nonnegative(),
  height: z.number().min(100).max(1e7),
  strokes: z.array(stroke).max(10000),
  objects: z.array(object).max(500),
  selection: z.array(id),
  auto: z.boolean(),
});
export const draft = z.object({
  answer: z.string().max(8000),
  main: paper,
  scratch: paper,
  annotation: paper,
});
export type Draft = z.infer<typeof draft>;
export type Paper = z.infer<typeof paper>;
export type Stroke = Paper["strokes"][number];
export type Block = Paper["objects"][number];
export type Point = Stroke["points"][number];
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
export type Item = {
  id: string;
  course: string;
  chapter: string;
  title: string;
  formula: string;
  kind: "choice" | "integer" | "fraction" | "written";
  options?: string[];
  hintCount?: number;
};
export type Feedback = {
  id?: string;
  origin?: "model" | "rule";
  excerpt?: Stroke[];
  demonstrated?: string[];
  focus?: string;
  practice?: string;
  independent?: boolean;
  withdrawn?: boolean;
  time: number;
  revision: number;
  stage: string;
  source: string[];
  transcript: string;
  message: string;
  kind: "check" | "help" | "unclear";
};
export type Hint = { text: string; formula?: string; received?: number };
export type Attempt = {
  id: string;
  item: string;
  round: number;
  mode: "practice" | "review";
  hints: (string | Hint)[];
  help: number;
  checked: boolean;
  selfMistake?: number;
  submittedRevision?: number;
  completedDay?: string;
  stepSummary?: { independent: number; practice?: string };
  finished?: number;
  correct?: boolean | null;
  skipped?: boolean;
  uncertain?: boolean;
  seenBeforeSubmission?: boolean;
  parked?: boolean;
  assisted: boolean;
  feedback: Feedback[];
};
export type Notebook = { id: string; title: string };
export type NoteSource = {
  attempt: string;
  item: string;
  area: "annotation" | "main" | "scratch";
  revision: number;
};
export type Sheet = {
  id: string;
  revision: number;
  draft: Draft;
  copies: Draft[];
  attempt?: Attempt;
  snapshot?: Draft;
  solution?: string;
  solutionFormula?: string;
  receipt?: string;
  book?: string;
  bookId?: string;
  updated?: number;
  source?: NoteSource;
  title?: string;
};
export type Overview = {
  user: string;
  email: string;
  now: number;
  goals: string[];
  last: string;
  items: Item[];
  books: Notebook[];
  pages: {
    id: string;
    title: string;
    book: string;
    bookId: string;
    revision: number;
    updated?: number;
    source?: NoteSource;
  }[];
  history: (Omit<Attempt, "hints" | "feedback"> & { revision: number })[];
  due: Record<string, number>;
  flags: Record<string, string[]>;
  minutes: number;
  todayDone: string[];
  completed: string[];
  dismissed?: string[];
  plan: string[];
  zone: string;
  ai: boolean;
  provider?: string;
  ocr?: string;
};
export type View = {
  overview: Overview;
  sheet?: Sheet;
  conflict?: boolean;
  request?: string;
  message?: string;
};
const item = z.string().max(100);
const ref = { id, revision: z.int().nonnegative() };
const current = { ...ref, help: z.int().nonnegative() };
const name = z.string().trim().min(1).max(60);
export const actions = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("open"),
    item,
    mode: z.enum(["practice", "review", "again"]),
  }),
  z.object({ type: z.literal("history"), id }),
  z.object({ type: z.literal("late"), id, after: id.optional() }),
  z.object({ type: z.literal("save"), ...ref, draft }),
  z.object({ type: z.literal("hint"), ...current }),
  z.object({ type: z.literal("submit"), ...current, skip: z.boolean(), draft }),
  z.object({ type: z.literal("resume"), id }),
  z.object({
    type: z.literal("feedback"),
    original: z.boolean().optional(),
    ...current,
    source: z.array(id).min(1),
    confirmed: z.literal(true),
    transcript: z.string().trim().min(1).max(500),
    detail: z.boolean(),
  }),
  z.object({ type: z.literal("book"), title: name }),
  z.object({ type: z.literal("page"), book: name, title: name }),
  z.object({ type: z.literal("note"), id }),
  z.object({
    type: z.literal("excerpt"),
    ...ref,
    area: z.enum(["main", "annotation", "scratch"]),
    book: name,
    title: name,
    source: z.array(id).min(1),
  }),
  z.object({ type: z.literal("goal"), name }),
  z.object({ type: z.literal("minutes"), value: z.int().min(0).max(1440) }),
  z.object({ type: z.literal("plan"), item, include: z.boolean() }),
  z.object({ type: z.literal("dismiss"), item }),
  z.object({
    type: z.literal("flag"),
    item,
    flag: z.enum(["收藏", "不熟", "蒙对了"]),
  }),
  z.object({ type: z.literal("withdraw"), id, feedback: id }),
  z.object({ type: z.literal("mistake"), id }),
  z.object({ type: z.literal("ai"), enabled: z.boolean() }),
]);
export type Action = z.infer<typeof actions>;
export const request = z.object({
  op: id,
  action: actions,
  receipt: id.optional(),
});
export const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
  register: z.boolean(),
  publicDevice: z.boolean().default(false),
  zone: z.string().max(64),
});

const inkPurpose = z.enum(["text", "latex", "transcribe"]);
export const permission = z.strictObject({
  id,
  receipt: id.optional(),
  page: id,
  provider: name,
  purpose: z.enum([...inkPurpose.options, "diagnose", "tutor"]),
  content: z.enum(["strokes", "confirmedText", "question"]),
  scope: z.enum(["once", "page", "attempt"]),
});
export type Permission = z.infer<typeof permission>;
const modelRef = { ...ref, grant: id, page: id, op: id, provider: name };
export const modelRequest = z.union([
  z.strictObject({
    ...modelRef,
    purpose: z.literal("tutor"),
    question: z.string().trim().min(1).max(160),
  }),
  z.strictObject({
    ...modelRef,
    purpose: z.literal("diagnose"),
    confirmed: z.literal(true),
    transcript: z.string().trim().min(1).max(300),
    source: z.array(id).min(1),
    detail: z.boolean(),
  }),
  z.strictObject({
    ...modelRef,
    purpose: inkPurpose,
    area: z.enum(["annotation", "main", "scratch"]),
    source: z.array(id).min(1),
  }),
]);
export type ModelRequest = z.infer<typeof modelRequest>;
