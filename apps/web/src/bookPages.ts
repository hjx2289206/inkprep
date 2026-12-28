import type { Draft, Item, Paper, Stroke } from "@inkprep/contracts";
import { blank } from "@inkprep/contracts/paper";

export const pageHeight = 1040;
export const row = 48;
const footer = 54;
const continued = 34;
export type Piece = {
  item: Item;
  top: number;
  start: number;
  offset: number;
  height: number;
  last: boolean;
};

// 书页只是同一份题稿的窗口。start 是演算区在本页的起点，offset 是它在原稿上的起点。
export function paginate(items: Item[], draft: (item: Item) => Draft) {
  const pages: Piece[][] = [[]];
  let room = pageHeight;
  function turn() {
    pages.push([]);
    room = pageHeight;
  }
  for (const item of items) {
    const paper = draft(item);
    const face = paper.annotation.height;
    let left = paper.main.height;
    let offset = 0;
    if (room < pageHeight && face + left + footer > room) turn();
    while (left > 0) {
      const top = pageHeight - room;
      const start = top + (offset ? continued : face);
      const available = pageHeight - start;
      const last = left + footer <= available;
      // 固定分页点，续页再写一行也不会把刚落下的笔迹拉回前页。
      const height = last ? left : available - footer - row;
      pages.at(-1)!.push({ item, top, start, offset, height, last });
      room = available - height - (last ? footer : 0);
      left -= height;
      offset += height;
      if (!last) turn();
    }
  }
  return pages;
}

export function translate(line: Stroke, dy: number): Stroke {
  return { ...line, points: line.points.map(([x, y]) => [x, y + dy]) };
}

// 合并只发生在显示时。原笔画不拆段，续页按可见范围裁切。
export function pagePaper(parts: Piece[], draft: (item: Item) => Draft): Paper {
  const page = blank(pageHeight);
  function place(p: Paper, y: number, first: number, end: number) {
    for (const line of p.strokes) {
      if (line.points.every(([, v]) => v < first) || line.points.every(([, v]) => v > end)) continue;
      page.strokes.push(translate(line, y));
    }
    for (const b of p.objects) if (b.y >= first && b.y <= end) page.objects.push({ ...b, y: b.y + y });
  }
  for (const { item, top, start, offset, height, last } of parts) {
    const d = draft(item);
    if (!offset) place(d.annotation, top, -Infinity, Infinity);
    place(d.main, start - offset, offset || -Infinity, last ? Infinity : offset + height);
  }
  return page;
}
