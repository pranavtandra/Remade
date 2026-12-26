import type { Terms } from "./vector";
import { families, related } from "./dictionary";
import { weights, reuseWeights } from "./config";
import type { Doc } from "./entities";
export const shared = (a: Terms, b: Terms) => [...a].filter((t) => b.has(t));
export function jaccard(a: Terms, b: Terms) {
  const n = shared(a, b).length;
  return n / Math.max(1, a.size + b.size - n);
}
// Only plain words are checked for typos. Longer ones are rare, and slow to compare.
const spellable = (t: string) => /^[a-z]{6,24}$/.test(t);
/** Whether two different words are one typo apart: a letter added, dropped, replaced or swapped with the next. */
function near(a: string, b: string) {
  const size = Math.min(a.length, b.length);
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0,
    end = 0;
  while (start < size && a[start] === b[start]) start++;
  while (end < size - start && a[a.length - 1 - end] === b[b.length - 1 - end])
    end++;
  const changed = size - start - end;
  if (a.length !== b.length) return !changed;
  return (
    changed === 1 ||
    (changed === 2 && a[start] === b[start + 1] && a[start + 1] === b[start])
  );
}
export interface SimilarityProvider {
  compare(a: Terms, b: Terms, idf: (t: string) => number): number;
}
export const lexical: SimilarityProvider = {
  compare(a, b, idf) {
    let dot = 0,
      left = 0,
      right = 0,
      overlap = 0,
      total = 0;
    // The limit comes before the spelling filter: it decides which words count, so moving it changes scores.
    const unmatched = [...b]
      .filter((t) => !a.has(t) && !t.includes(" "))
      .slice(0, 40)
      .filter(spellable);
    for (const t of b) {
      right += idf(t) ** 2;
      total += idf(t);
    }
    for (const t of a) {
      const w = idf(t);
      left += w * w;
      total += w;
      if (b.has(t)) {
        dot += w * w;
        overlap += w;
      } else if (unmatched.length && spellable(t)) {
        const i = unmatched.findIndex((u) => near(t, u));
        if (i >= 0) {
          const v = idf(unmatched.splice(i, 1)[0]);
          dot += 0.78 * w * v;
          overlap += 0.78 * Math.min(w, v);
        }
      }
    }
    return left && right
      ? (0.75 * dot) / Math.sqrt(left * right) +
          (0.25 * overlap) / (total - overlap)
      : 0;
  },
};
const relatives = new Set([...Object.entries(families), ...related].flat(2));
/** How closely two different terms with relatives are related. */
function affinity(a: string, b: string) {
  for (const [family, members] of Object.entries(families)) {
    if (
      (family === a || members.includes(a)) &&
      (family === b || members.includes(b))
    )
      return 0.45;
  }
  return related.some((r) => r.includes(a) && r.includes(b)) ? 0.3 : 0;
}
function technical(a: Terms, b: Terms, reuse: boolean) {
  let sum = shared(a, b).length;
  // Few terms have relatives, so comparing only those keeps long lists cheap.
  const rest = new Set([...b].filter((t) => !a.has(t) && relatives.has(t)));
  for (const t of a) {
    if (b.has(t) || !relatives.has(t)) continue;
    let best = 0,
      key = "";
    for (const u of rest) {
      const v = affinity(t, u);
      if (v > best) {
        best = v;
        key = u;
      }
    }
    if (best) {
      sum += best;
      rest.delete(key);
    }
  }
  return sum / (reuse ? a.size : a.size + b.size - sum);
}
export function score(
  a: Doc,
  b: Doc,
  idf: (t: string) => number,
  provider = lexical,
  reuse = false,
) {
  let sum = 0,
    mass = 0;
  const config = reuse ? reuseWeights : weights;
  for (const k of Object.keys(config) as (keyof typeof weights)[]) {
    if (!a[k].size || !b[k].size) continue;
    const value =
      k === "stack"
        ? technical(a.stack, b.stack, reuse)
        : k === "description" || k === "title"
          ? provider.compare(a[k], b[k], idf)
          : jaccard(a[k], b[k]);
    sum += config[k] * value;
    mass += config[k];
  }
  return mass ? Math.min(1, sum / mass) : 0;
}
