import type { Doc } from "./entities";
export type Terms = Set<string>;
export function vocabulary(doc: Doc) {
  return new Set([
    ...doc.all,
    ...doc.description,
    ...doc.title,
    ...doc.purpose,
  ]);
}
// Keep one immutable snapshot. A different visibility set or changed
// representation invalidates both postings and document frequencies.
let previous: Doc[] = [];
let cached: ReturnType<typeof build> | undefined;
export function index(docs: Doc[]) {
  if (
    cached &&
    docs.length === previous.length &&
    docs.every((d, i) => d === previous[i])
  )
    return cached;
  previous = docs.slice();
  return (cached = build(docs));
}
function build(docs: Doc[]) {
  const postings = new Map<string, Doc[]>();
  for (const doc of docs)
    for (const key of vocabulary(doc)) {
      const list = postings.get(key) || [];
      list.push(doc);
      postings.set(key, list);
    }
  const idf = (t: string) =>
    (1 + Math.log((1 + docs.length) / (1 + (postings.get(t)?.length || 0)))) *
    (t.includes(" ") ? 1.3 : 1);
  return { postings, idf };
}
