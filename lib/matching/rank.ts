import { allowed, blank } from "../../app/model";
import { type Doc, extract, type Project } from "./entities";
import { thresholds } from "./config";
import { index, vocabulary } from "./vector";
import { lexical, score, shared } from "./similarity";
import { explain, list } from "./explain";
import { names } from "./text";
type Kind =
  | "Similar"
  | "Same topic"
  | "Build upon"
  | "Collaborate"
  | "Components"
  | "Interest";
export type Result = {
  id: string;
  title: string;
  user: string;
  summary: string;
  why: string;
  technology: string;
  kind: Kind;
  value: number;
  label: string;
  remake: boolean;
};
export type Profile = {
  me?: string;
  saved?: string[];
  inventory?: string[];
  interests?: string[];
};
export function rank(
  docs: Doc[],
  source?: Project,
  profile: Profile = {},
  limit = 5,
  provider = lexical,
) {
  const { me, saved = [], inventory = [], interests = [] } = profile;
  const own = docs.filter((d) => me && d.x.user === me);
  const seen = new Set([...saved, ...own.flatMap((d) => [d.x.id, d.x.parent])]);
  // Set only on a published project's page, not for drafts or the home feed.
  const published = source && docs.find((d) => d.x === source);
  const seeds = source
    ? [published ?? extract(source)]
    : docs.filter((d) => seen.has(d.x.id)).slice(0, 24);
  const skills = new Set(own.flatMap((d) => [...d.skills]));
  const knownSkills = new Set([...names, ...skills]);
  const stock = extract({ materials: inventory.join(",") }).parts;
  const { postings, idf } = index(docs);
  const hits = new Map<Doc, number>();
  for (const seed of seeds)
    for (const t of vocabulary(seed))
      for (const d of postings.get(t) || [])
        hits.set(d, (hits.get(d) || 0) + idf(t));
  const candidates = new Set(
    docs.length <= thresholds.candidates
      ? docs
      : [...hits]
          .sort((a, b) => b[1] - a[1])
          .slice(0, thresholds.candidates)
          .map(([d]) => d),
  );
  const results = new Map<string, Result & { family: string }>();
  const interested = interests.map((t) => extract({ title: t }));
  for (const d of docs) {
    const x = d.x,
      id = x.id!;
    if (source ? id === source.id : seen.has(id)) continue;
    const remake = allowed({ ...blank, ...x });
    function offer(
      kind: Kind,
      value: number,
      why: string,
      stack: string[] = [],
    ) {
      // Same topic values are always below the minimum.
      if (kind !== "Same topic" && value < thresholds.minimum) return;
      if (value <= (results.get(id)?.value || 0)) return;
      const label =
        value >= thresholds.veryStrong
          ? "Very strong match"
          : value >= thresholds.strong
            ? "Strong match"
            : "Related project";
      results.set(id, {
        id,
        title: x.title || "",
        summary: (x.summary || "").slice(0, 125),
        user: x.user || "",
        why,
        technology: list(stack),
        kind,
        value,
        label,
        remake,
        family: x.parent || id,
      });
    }
    if (!source) {
      const help = shared(skills, d.help);
      if (help.length && (x.tasks || x.status === "Looking for Contributors"))
        offer(
          "Collaborate",
          help.length / Math.max(1, shared(d.help, knownSkills).length),
          "Their help request mentions " +
            list(help) +
            ", listed in your past builds.",
        );
      for (const interest of interested) {
        const same = shared(interest.all, d.all);
        if (same.length)
          offer(
            "Interest",
            same.length / interest.all.size,
            "Matches your interest in " + list(same) + ".",
          );
      }
    }

    if (!source && stock.size && x.community === "hardware") {
      const found = shared(stock, d.parts);
      if (found.length)
        offer(
          "Components",
          found.length / d.parts.size,
          "Your inventory includes " + list(found) + ".",
        );
    }
    if (!candidates.has(d)) continue;
    for (const seed of seeds) {
      const a = seed.x;
      const cross = a.community && x.community && a.community !== x.community;
      if (cross) {
        const [software, device] =
          a.community === "software" ? [seed, d] : [d, seed];
        const req = software.x.requirements?.toLowerCase() || "";
        const supply = [...device.supply].join(" ");
        const ram = (s: string) =>
          Number(s.match(/(?<!\d)(\d{1,6})\s*gb\s*ram/i)?.[1] || 0);
        const memory = ram(
          [device.x.specs, device.x.hardware, device.x.materials].join(" "),
        );
        if (
          (memory && memory < ram(req)) ||
          ["android", "linux", "ios", "windows"].some(
            (os) =>
              req.includes(os + " only") &&
              !supply.includes(os) &&
              /android|linux|ios|windows/.test(supply),
          )
        )
          continue;
        const provided = shared(software.inputs, device.supply);
        if (remake && provided.length >= 2)
          offer(
            "Build upon",
            provided.length / software.inputs.size,
            "The hardware lists " +
              list(provided) +
              ", required by the software.",
          );
      }
      const stack = shared(seed.stack, d.stack),
        purpose = shared(seed.purpose, d.purpose);
      const terms = shared(seed.narrative, d.narrative)
        .filter((t) => !seed.stack.has(t) && !d.stack.has(t))
        .sort((a, b) => idf(b) - idf(a));
      const parts = shared(seed.parts, d.parts);
      if (
        source &&
        parts.length &&
        x.community === "hardware" &&
        (parts.length >= 2 || (!terms.length && !purpose.length))
      )
        offer(
          "Components",
          parts.length / Math.min(seed.parts.size, d.parts.size),
          "Shared parts include " + list(parts) + ".",
        );
      const topic = published ? shared(published.topics, d.topics) : [];
      if (topic.length)
        // Always above zero and below the minimum: any shared topic counts, but closer matches come first.
        offer(
          "Same topic",
          thresholds.minimum * (0.01 + 0.98 * score(seed, d, idf, provider)),
          explain(topic, [], []),
        );
      const linked =
        (a.id && x.parent === a.id) ||
        (x.id && a.parent === x.id) ||
        (a.parent && a.parent === x.parent);
      const common = shared(seed.declared, d.declared);
      if (
        linked &&
        remake &&
        common.length &&
        (terms.length || purpose.length)
      ) {
        // A documented derivation provides direct evidence of reuse, but still
        // requires actual overlap in project content and declared tools.
        const coverage =
          common.length / Math.min(seed.declared.size, d.declared.size);
        offer(
          "Build upon",
          0.5 + 0.5 * coverage,
          "These projects share a remake history. Both list " +
            list(common) +
            ".",
        );
      }
      const specific = terms.some(
        (t) => t.includes(" ") || (names.has(t) && purpose.length),
      );
      if (
        !specific &&
        terms.length + stack.length < 2 &&
        !(terms.length && purpose.length)
      )
        continue;
      if (!terms.length && (!purpose.length || stack.length < 2)) continue;
      if (
        !specific &&
        terms.length === 1 &&
        !stack.length &&
        seed.all.size > 2 &&
        d.all.size > 2
      )
        continue;
      const reason =
        (source ? "" : "From “" + a.title + "” · ") +
        explain(purpose, terms, stack);
      const support = new Set([...stack, ...terms]);
      const cap = support.size >= 3 ? 1 : support.size === 2 ? 0.84 : 0.69;
      offer(
        "Similar",
        Math.min(cap, score(seed, d, idf, provider)),
        reason,
        stack,
      );
      if (remake && stack.length && (x.steps || x.reuse || x.repo || x.readme))
        offer("Build upon", score(seed, d, idf, provider, true), reason, stack);
    }
  }
  const creators = new Set<string>(),
    families = new Set<string>(),
    titles = new Set<string>();
  const out: Result[] = [];
  for (const { family, ...r } of [...results.values()].sort(
    (a, b) =>
      b.value - a.value ||
      Number(a.family !== a.id) - Number(b.family !== b.id) ||
      a.id.localeCompare(b.id),
  )) {
    const title = r.title.trim().toLowerCase();
    if (
      families.has(family) ||
      (r.user && creators.has(r.user)) ||
      (title && titles.has(title))
    )
      continue;
    families.add(family);
    titles.add(title);
    creators.add(r.user);
    out.push(r);
    if (out.length === limit) break;
  }
  return out;
}
