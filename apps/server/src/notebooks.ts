import { randomUUID } from "node:crypto";
import {
  empty,
  type Action,
  type Sheet,
  type Notebook,
} from "@inkprep/contracts";
import { Problem } from "./content";
import type { State } from "./study";

export function notebooks(s: State) {
  const list: Notebook[] = [...(s.profile.books ?? [])];
  // 兼容只有笔记页的早期记录，沿用该本的第一页标识。
  for (const page of s.sheets) {
    if (page.book && !list.some((b) => b.title === page.book))
      list.push({ id: page.bookId ?? page.id, title: page.book });
  }
  return list;
}
export function book(s: State, title: string) {
  if (!s.email) throw new Problem("登录后可以建笔记", 403);
  const books = notebooks(s);
  const old = books.find((b) => b.title === title);
  if (old) return old;
  const added = { id: randomUUID(), title };
  s.profile.books = [...books, added];
  return added;
}
export function page(
  s: State,
  act: Extract<Action, { type: "page" | "excerpt" }>,
  now: number,
  origin?: Sheet,
) {
  const notebook = book(s, act.book);
  const x: Sheet = {
    id: randomUUID(),
    book: notebook.title,
    bookId: notebook.id,
    title: act.title,
    draft: empty(),
    copies: [],
    revision: 0,
    updated: now,
  };
  if (act.type === "excerpt") {
    const a = origin?.attempt;
    if (!origin || !a || a.parked || (a.mode === "review" && !a.finished))
      throw new Problem("这份作答暂时不能摘录", 409);
    const paper = origin.draft[act.area];
    if (
      origin.revision !== act.revision ||
      act.source.length !== paper.selection.length ||
      act.source.some((v, i) => v !== paper.selection[i])
    )
      throw new Problem("选区已经更新，请重新圈选", 409);
    const selected = new Set(act.source);
    const lines = paper.strokes.filter((line) => selected.has(line.id));
    if (!lines.length || lines.length !== selected.size)
      throw new Problem("请圈选要摘录的笔迹");
    x.draft.main.strokes = lines.map((l) => ({ ...l, id: randomUUID() }));
    x.source = {
      attempt: origin.id,
      item: a.item,
      area: act.area,
      revision: origin.revision,
    };
  }
  s.sheets.push(x);
  return { id: x.id };
}
