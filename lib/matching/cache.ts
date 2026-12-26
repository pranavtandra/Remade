import { extract, fields, type Doc, type Project } from "./entities";
const cache = new Map<string, { key: string; doc: Doc }>();
export function published(x: Project) {
  return (
    !!x.id &&
    !x.topic &&
    !x.draft &&
    !x.private &&
    !x.deleted &&
    (!x.visibility || x.visibility === "published")
  );
}
export function corpus(rows: Project[]) {
  const docs = new Map<string, Doc>();
  for (const row of rows) {
    if (!published(row)) continue;
    const { id, user, license, permission, parent, tags } = row;
    const x = {
      id,
      user,
      license,
      permission,
      parent,
      tags,
      ...Object.fromEntries(fields.map((k) => [k, row[k]])),
    };
    const key = JSON.stringify(x);
    let entry = cache.get(id!);
    if (!entry || entry.key !== key) {
      entry = { key, doc: extract(x) };
      cache.set(id!, entry);
    }
    docs.set(id!, entry.doc);
  }
  for (const id of cache.keys()) if (!docs.has(id)) cache.delete(id);
  return [...docs.values()];
}
