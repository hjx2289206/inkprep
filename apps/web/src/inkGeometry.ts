import type { Paper, Point, Stroke } from "@inkprep/contracts";

// 点间隔很大时，橡皮仍应擦中线段。
export function touchesStroke([x, y]: Point, line: Stroke, radius: number) {
  const distance = radius + line.width / 2;
  return line.points.some(([x1, y1], i, points) => {
    const [x0, y0] = points[i - 1] ?? points[0];
    const a = x1 - x0,
      b = y1 - y0;
    const t =
      a || b
        ? Math.max(
            0,
            Math.min(1, ((x - x0) * a + (y - y0) * b) / (a * a + b * b)),
          )
        : 0;
    return Math.hypot(x - (x0 + t * a), y - (y0 + t * b)) <= distance;
  });
}

export function bounds(
  lines: Stroke[],
  objects: Paper["objects"] = [],
  sizes: HTMLElement[] = [],
) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  function visit(x: number, y: number, w = 0, h = 0) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + w);
    bottom = Math.max(bottom, y + h);
  }
  for (const line of lines) for (const [x, y] of line.points) visit(x, y);
  objects.forEach((b, i) =>
    visit(b.x, b.y, sizes[i]?.offsetWidth ?? 130, sizes[i]?.offsetHeight ?? 60),
  );
  return left === Infinity
    ? null
    : { left, top, right, bottom, width: right - left, height: bottom - top };
}

export function clamp(n: number, max: number) {
  return Math.max(0, Math.min(max, n));
}
