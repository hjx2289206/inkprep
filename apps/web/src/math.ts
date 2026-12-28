import katex from "katex";
import "katex/dist/katex.min.css";
export function validFormula(expr: string) {
  try {
    katex.renderToString(expr, {
      throwOnError: true,
      trust: false,
      strict: "ignore",
      maxSize: 12,
      maxExpand: 300,
    });
    return true;
  } catch {
    return false;
  }
}
export const math = (expr: string, displayMode = true) =>
  katex.renderToString(expr, {
    throwOnError: false,
    trust: false,
    strict: "ignore",
    maxSize: 12,
    maxExpand: 300,
    displayMode,
  });
