export type Item = {
  analysis?: Record<string, string>;
  vector?: number[];
  community: string;
  extra: string;
  cross: string;
  repo: string;
  readme: string;
  stack: string;
  requirements: string;
  skills: string;
  tasks: string;
  history: string;
  reuse: string;
  demoUrl: string;
  specs: string;
  disposal: string;
  devices: string;
  permission: string;
  completion: string;
  activity: string;
  hardware: string;
  maintainer: string;
  relationship: string;
  credit: string;

  id: string;
  user: string;
  title: string;
  summary: string;
  materials: string;
  source: string;
  original: string;
  use: string;
  kg: string;
  basis: string;
  status: string;
  tools: string;
  steps: string;
  hours: string;
  cost: string;
  level: string;
  category: string;
  notes: string;
  parent: string;
  change: string;
  photos: string[];
  date: number;
  topic: boolean;
  license: string;
  purchased: string;
};
export const blank: Item = {
  community: "hardware",
  extra: "",
  cross: "",
  repo: "",
  readme: "",
  stack: "",
  requirements: "",
  skills: "",
  tasks: "",
  history: "",
  reuse: "",
  demoUrl: "",
  specs: "",
  disposal: "",
  devices: "",
  permission: "Allowed",
  completion: "",
  activity: "",
  hardware: "",
  maintainer: "",
  relationship: "Remade from",
  credit: "",

  id: "",
  user: "",
  title: "",
  summary: "",
  materials: "",
  source: "",
  original: "",
  use: "",
  kg: "",
  basis: "Estimated",
  status: "Completed",
  tools: "",
  steps: "",
  hours: "1",
  cost: "0",
  level: "Beginner",
  category: "Home",
  notes: "",
  parent: "",
  change: "",
  photos: [],
  date: 0,
  topic: false,
  license: "Attribution",
  purchased: "",
};
export type EventRow = {
  id: string;
  user: string;
  target: string;
  kind: string;
  body: string;
  ref: string;
  date: number;
};
export type Data = {
  version?: number;
  demo?: boolean;
  vision?: boolean;
  me: string;
  users: string[];
  items: Item[];
  events: EventRow[];
};
export const split = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
export function tokens(s: string) {
  return [
    ...new Set(
      s
        .toLowerCase()
        .replace(/plastic (?:beverage )?bottles?|pet bottles?/g, "bottle")
        .replace(/jeans/g, "denim")
        .replace(/cooler|cooling/g, "fan")
        .match(/[a-z]{3,}/g)
        ?.map((x) => x.replace(/s$/, ""))
        .filter(
          (x) =>
            ![
              "the",
              "and",
              "with",
              "for",
              "old",
              "two",
              "one",
              "scrap",
              "discarded",
              "reclaimed",
              "salvaged",
              "from",
              "computer",
              "laptop",
            ].includes(x),
        ),
    ),
  ];
}
function overlap(a: string, b: string) {
  let l = tokens(a),
    r = tokens(b);
  return (
    l.filter((t) => r.includes(t)).length / (new Set([...l, ...r]).size || 1)
  );
}
export function coverage(s: string, b: Item) {
  let all = split(b.materials),
    have = all.filter((m) => overlap(m, s) > 0);
  return {
    have,
    missing: all.filter((m) => !have.includes(m)),
    score: Math.round((100 * have.length) / (all.length || 1)),
  };
}
export function score(a: Item, b: Item) {
  return Math.round(
    35 * overlap(a.materials, b.materials) +
      30 * overlap(a.title + " " + a.summary, b.title + " " + b.summary) +
      15 * overlap(a.steps, b.steps) +
      10 * overlap(a.tools, b.tools) +
      10 * Number(a.category === b.category),
  );
}
export function impact(items: Item[], basis: string) {
  return [...new Map(items.map((i) => [i.id, i])).values()]
    .reduce(
      (sum, i) =>
        sum +
        (i.community === "hardware" &&
        !i.topic &&
        i.status === "Completed" &&
        i.basis === basis
          ? Number(i.kg)
          : 0),
      0,
    )
    .toFixed(2);
}
export function trend(points: number, date: number, now = Date.now()) {
  return points / (2 + Math.max(0, now - date) / 3600000) ** 1.35;
}
export function visible(e: EventRow, u: string) {
  return (
    [
      "vote",
      "follow",
      "comment",
      "bio",
      "interest",
      "accepted",
      "history",
      "poll",
    ].includes(e.kind) ||
    e.user === u ||
    (["message", "notice"].includes(e.kind) && e.target === u)
  );
}
export function remaining(quantity: number, uses: EventRow[]) {
  return (
    quantity -
    [...new Map(uses.map((e) => [e.ref, Number(e.body)])).values()].reduce(
      (a, b) => a + b,
      0,
    )
  );
}

export const parents = (x: Item) =>
  [x.parent, ...split(x.extra)].filter(Boolean);
export const software = (x: Item) => x.community === "software";
export const allowed = (x: Item) =>
  !x.topic && x.license !== "No remakes" && x.permission === "Allowed";
export function validParent(items: Item[], id: string, parent: string) {
  const path = new Set([id]),
    done = new Set<string>();
  function visit(key: string): boolean {
    if (path.has(key)) return false;
    if (done.has(key)) return true;
    let x = items.find((i) => i.id === key && !i.topic);
    if (!x) return false;
    path.add(key);
    let valid = parents(x).every(visit);
    path.delete(key);
    done.add(key);
    return valid;
  }
  return !parent || visit(parent);
}
export const weights = {
  function: 30,
  requirements: 25,
  meaning: 20,
  complement: 15,
  availability: 10,
};
export function match(a: Item, b: Item) {
  const cross = a.community !== b.community,
    s = software(a) ? a : b,
    h = s === a ? b : a;
  const description = (x: Item) =>
    [
      x.title,
      x.summary,
      x.notes,
      x.reuse,
      x.history,
      x.tasks,
      x.readme,
      x.use,
    ].join(" ");
  const tech = (x: Item) =>
    [
      x.stack,
      x.tools,
      x.skills,
      x.requirements,
      x.specs,
      x.materials,
      x.hardware,
    ].join(" ");
  const req = split(
      cross ? s.requirements : software(a) ? a.stack : a.materials,
    ),
    supply = (
      cross ? [h.specs, h.materials, h.hardware].join(" ") : tech(b)
    ).toLowerCase();
  const ram = (v: string) => Number(v.match(/(\d+)\s*gb\s*ram/i)?.[1] || 0);
  const have = req.filter(
      (t) =>
        supply.includes(t.toLowerCase().replace(/ only$/, "")) ||
        (/^\d+\s*gb\s*ram$/i.test(t) && ram(supply) >= ram(t)),
    ),
    missing = req.filter((t) => !have.includes(t));
  const shared = tokens(tech(a)).filter((t) => tokens(tech(b)).includes(t));
  let hard = false;
  if (cross) {
    hard =
      (!!ram(supply) && ram(s.requirements) > ram(supply)) ||
      ["android", "linux", "windows", "ios"].some(
        (os) =>
          s.requirements.toLowerCase().includes(os + " only") &&
          !supply.includes(os) &&
          /android|linux|windows|ios/.test(supply),
      );
  }
  let common = overlap(description(a), description(b));
  const w = weights,
    va = a.vector,
    vb = b.vector;
  if (va?.length && vb?.length === va.length)
    common =
      0.5 * common +
      0.5 *
        Math.max(
          0,
          va.reduce((r, v, i) => r + v * vb[i], 0) /
            (Math.hypot(...va) * Math.hypot(...vb) || 1),
        );
  let value = cross
    ? Math.round(
        w.function *
          overlap(s.reuse + " " + s.summary, h.use + " " + h.summary) +
          (w.requirements * have.length) / (req.length || 1) +
          w.meaning * common +
          w.complement * Math.min(shared.length / 3, 1) +
          w.availability *
            Number(
              /collaborat|contributor|adoption/i.test(b.status + b.license),
            ),
      )
    : software(a)
      ? Math.round(
          45 * overlap(tech(a), tech(b)) +
            35 * common +
            10 * overlap(a.skills, b.skills) +
            10 * Number(a.category === b.category),
        )
      : Math.round(
          score(a, b) * 0.8 +
            20 * overlap(a.specs + " " + a.notes, b.specs + " " + b.notes),
        );
  return {
    value: hard ? 0 : Math.min(100, value),
    hard,
    have,
    missing,
    shared,
    cross,
    idea: cross
      ? "Try " + s.title + " on " + h.title + "."
      : "Compare " + (shared.join(", ") || "approaches") + " in both projects.",
  };
}
export function migrate(d: Data) {
  d.items = d.items.map((x) => ({ ...blank, ...x }));
  return d;
}
