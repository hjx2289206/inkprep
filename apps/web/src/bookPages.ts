import type { Draft, Item } from "@inkprep/contracts";

export const pageHeight = 1040;
const footer = 74;
const heading = 38;
export type Piece = {
  item: Item;
  offset: number;
  height: number;
  last: boolean;
};

// 书页只是同一份题稿的窗口。题目能独占一页时不拆开，长稿接着上一页的坐标写。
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
    const total = heading + face + left + footer;
    // 已经另起一页的题继续扩展时，不能突然跳回上一页的余白。
    if (room < pageHeight && total > room) turn();
    while (left > 0) {
      const available = room - heading - (offset ? 0 : face);
      const last = left + footer <= available;
      const height = last ? left : Math.min(available, left - 100);
      pages.at(-1)!.push({ item, offset, height, last });
      room = available - height - (last ? footer : 0);
      left -= height;
      offset += height;
      if (!last) turn();
    }
  }
  return pages;
}
