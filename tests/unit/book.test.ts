import assert from "node:assert/strict";
import { test } from "node:test";
import { empty } from "../../packages/contracts/src";
import { samples } from "../../apps/server/src/content";
import { paginate } from "../../apps/web/src/bookPages";

test("前题加纸后整题换页，长稿续页坐标连贯，撤销后回流", () => {
  const [a, b] = samples.items;
  const one = empty(a.kind),
    two = empty(b.kind);
  one.main.height = two.main.height = 160;
  const layout = () => paginate([a, b], (q) => (q.id === a.id ? one : two));
  assert.equal(layout().length, 1);
  two.main.height += 300;
  assert.equal(layout()[1][0].item.id, b.id);
  two.main.height += 600;
  assert.equal(layout()[1][0].offset, 0);
  two.main.height = 160;
  one.main.height += 300;
  assert.equal(layout()[1][0].item.id, b.id);
  one.main.height = 1960;
  const pieces = layout()
    .flat()
    .filter((p) => p.item.id === a.id);
  let pos = 0;
  for (const piece of pieces) {
    assert.equal(piece.offset, pos);
    pos += piece.height;
  }
  assert.equal(pos, 1960);
  assert.equal(pieces.filter((p) => p.last).length, 1);
  one.main.height = 160;
  assert.equal(layout().length, 1);
});

test("续页加一行，开头仍在同一原稿坐标", () => {
  const [item] = samples.items;
  const draft = empty(item.kind);
  draft.main.height = 804;
  const start = () => paginate([item], () => draft)[1][0].offset;
  const before = start();
  draft.main.height += 48;
  assert.equal(start(), before);
});
