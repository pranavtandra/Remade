import type { Item } from "../../app/model";
import { tech, hardware } from "./dictionary";
import { classify } from "./purpose";
import { grams, tokens } from "./text";
import { topics } from "./topics";
export type Project = Partial<Item> & {
  tags?: string[];
  private?: boolean;
  deleted?: boolean;
  visibility?: string;
};
export const fields = [
  "title",
  "summary",
  "use",
  "reuse",
  "original",
  "notes",
  "readme",
  "steps",
  "category",
  "stack",
  "tools",
  "materials",
  "hardware",
  "specs",
  "requirements",
  "skills",
  "tasks",
  "purchased",
  "community",
  "history",
  "repo",
  "status",
] as const;
export function extract(x: Project) {
  const context = fields.map((k) => x[k]).join(" ");
  const read = (...values: (string | undefined)[]) =>
    tokens(values.join(" "), context);
  const title = read(x.title).slice(0, 50),
    desc = read(
      x.summary?.replace(/#[\w-]+/g, ""),
      x.use,
      x.reuse,
      x.original,
      x.notes,
      x.readme?.slice(0, 3000),
      x.steps,
      x.history,
    ).slice(0, 160);
  const listed = read(
    x.stack,
    x.tools,
    x.materials,
    x.hardware,
    x.purchased,
  ).slice(0, 80);
  const requirements = read(x.requirements, x.specs).slice(0, 80);
  const help = read(
    x.tasks,
    x.status === "Looking for Contributors" || x.tasks ? x.skills : "",
  );
  const hashtags = (x.summary?.match(/#[\w-]+/g) || []).map((t) => t.slice(1));
  const narrative = new Set([...title, ...desc, ...read(...hashtags)]);
  const all = [
    ...new Set([
      ...title,
      ...desc,
      ...listed,
      ...requirements,
      ...help,
      ...read(x.category === "Home" ? "" : x.category),
      ...read(...(x.tags || []), ...hashtags),
    ]),
  ];
  const stack = new Set([
    ...listed,
    ...[...title, ...desc, ...requirements].filter((t) => tech.has(t)),
  ]);
  const parts = components(x.materials, x.hardware, x.purchased);
  if (!parts.size) for (const t of stack) if (hardware.has(t)) parts.add(t);
  const prose = desc.filter((t) => !stack.has(t) && !title.includes(t));
  const heading = title.filter((t) => !stack.has(t));
  const category = new Set(read(x.category === "Home" ? "" : x.category));
  const tags = new Set(
    read(...(x.tags || []), ...hashtags).filter(
      (t) =>
        !stack.has(t) &&
        !category.has(t) &&
        !desc.includes(t) &&
        !title.includes(t),
    ),
  );
  const purpose = classify(
    all.filter(
      (t) => !help.includes(t) || title.includes(t) || desc.includes(t),
    ),
  );
  return {
    x,
    narrative,
    declared: components(
      x.stack,
      x.materials,
      x.hardware,
      x.tools,
      x.purchased,
    ),
    all: new Set(all),
    stack,
    parts,
    help: new Set(help),
    purpose,
    topics: topics(title, x.category),
    category,
    tags,
    title: grams(heading),
    description: grams(prose),
    skills: components(x.stack, x.tools),
    audience: all.filter((t) =>
      /^(blind|deaf|student|teacher|patient|developer|volunteer|child|farmer)$/.test(
        t,
      ),
    ),
    inputs: components(x.requirements),
    supply: components(x.materials, x.hardware, x.specs),
    outputs: read(x.use, x.reuse),
  };
}
export type Doc = ReturnType<typeof extract>;

// Keep compound requirements intact. Units aren't capabilities on their own.
export function components(...values: (string | undefined)[]) {
  return new Set(
    values
      .flatMap((v) => (v || "").split(/[,;\n]/))
      .map((s) => tokens(s.replace(/\bonly\b/gi, "")).join(" "))
      .filter((s) => s && !/\b(gb|ram|mb)\b/.test(s)),
  );
}
