/**
 * Conversions between normalized Supabase rows and the `Item` shape the existing UI renders.
 * Pure functions: no I/O.
 */
import { blank, type Item } from "../../app/model";
import { trustedImage } from "../supabase/env";

/** Columns of public.projects returned to the app (never the tsvector `search`). */
const LONG = ["readme", "history", "steps", "notes", "tasks", "reuse"] as const;
const BASE_COLUMNS = [
  "id", "owner_id", "community", "kind", "visibility", "status", "title", "summary", "category", "license", "permission",
  "cross_post", "repo_url", "demo_url", "stack", "requirements", "skills", "specs", "hardware", "activity", "completion",
  "materials", "source", "original_purpose", "new_purpose", "kg", "weight_basis", "tools", "hours", "cost", "level",
  "purchased", "disposal", "devices", "relationship", "change_note", "credit_id", "maintainer_id", "accepted_comment_id",
  "vote_count", "comment_count", "tags", "published_at", "created_at",
];
const EMBEDS =
  "owner:profiles!projects_owner_id_fkey(username), maintainer:profiles!projects_maintainer_id_fkey(username), " +
  "images:project_images(url,position), sources:project_relationships!project_relationships_child_id_fkey(parent_id,position)";

/** Everything a detail page or the matcher needs. */
export const FULL_SELECT = [...BASE_COLUMNS, ...LONG].join(",") + ", " + EMBEDS;
/** Feed cards, grids and lineage: long-form text omitted to keep payloads small. */
export const CARD_SELECT = BASE_COLUMNS.join(",") + ", " + EMBEDS;

export type ProjectRow = {
  id: string;
  owner_id: string;
  community: string;
  kind: "project" | "discussion";
  visibility: "draft" | "published";
  status: string;
  title: string;
  summary: string;
  category: string;
  license: string;
  permission: string;
  cross_post: boolean;
  repo_url: string;
  demo_url: string;
  stack: string;
  requirements: string;
  skills: string;
  specs: string;
  hardware: string;
  activity: string;
  completion: number | null;
  materials: string;
  source: string;
  original_purpose: string;
  new_purpose: string;
  kg: number | string | null;
  weight_basis: string;
  tools: string;
  hours: number | string | null;
  cost: number | string | null;
  level: string;
  purchased: string;
  disposal: string;
  devices: number | null;
  relationship: string;
  change_note: string;
  credit_id: string | null;
  maintainer_id: string | null;
  accepted_comment_id: string | null;
  vote_count: number;
  comment_count: number;
  tags: string[];
  published_at: string | null;
  created_at: string;
  readme?: string;
  history?: string;
  steps?: string;
  notes?: string;
  tasks?: string;
  reuse?: string;
  owner: { username: string } | null;
  maintainer: { username: string } | null;
  images: { url: string; position: number }[] | null;
  sources: { parent_id: string; position: number }[] | null;
};

const text = (v: string | null | undefined) => v ?? "";
const num = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? "" : String(Number(v)));

export function toItem(r: ProjectRow): Item {
  const parents = [...(r.sources || [])].sort((a, b) => a.position - b.position).map((s) => s.parent_id);
  return {
    ...blank,
    id: r.id,
    user: r.owner?.username || "",
    maintainer: r.maintainer?.username || "",
    community: r.community,
    topic: r.kind === "discussion",
    draft: r.visibility === "draft",
    status: text(r.status),
    title: text(r.title),
    summary: text(r.summary),
    category: text(r.category),
    license: text(r.license),
    permission: text(r.permission),
    cross: r.cross_post ? "Yes" : "",
    repo: text(r.repo_url),
    demoUrl: text(r.demo_url),
    stack: text(r.stack),
    requirements: text(r.requirements),
    skills: text(r.skills),
    specs: text(r.specs),
    hardware: text(r.hardware),
    activity: text(r.activity),
    completion: num(r.completion),
    materials: text(r.materials),
    source: text(r.source),
    original: text(r.original_purpose),
    use: text(r.new_purpose),
    kg: num(r.kg),
    basis: r.weight_basis || "Estimated",
    tools: text(r.tools),
    hours: num(r.hours),
    cost: num(r.cost),
    level: text(r.level),
    purchased: text(r.purchased),
    disposal: text(r.disposal),
    devices: num(r.devices),
    relationship: text(r.relationship),
    change: text(r.change_note),
    credit: r.credit_id || "",
    readme: r.readme ?? "",
    history: r.history ?? "",
    steps: r.steps ?? "",
    notes: r.notes ?? "",
    tasks: r.tasks ?? "",
    reuse: r.reuse ?? "",
    photos: [...(r.images || [])].sort((a, b) => a.position - b.position).map((i) => i.url).filter(trustedImage),
    parent: parents[0] || "",
    extra: parents.slice(1).join(","),
    date: Date.parse(r.published_at || r.created_at),
  };
}

const RELATIONSHIP_KINDS: Record<string, string> = {
  "Remade from": "remade_from",
  "Inspired by": "inspired_by",
  "Adapted for": "adapted_for",
  "Extended by": "extended_by",
  "Combined with": "combined_from",
};
export const relationshipKind = (label: string) => RELATIONSHIP_KINDS[label] || "remade_from";

/** Rounded to the decimals its column keeps, so what is sent equals what is stored (see justSaved). */
const optionalNumber = (v: string, decimals = 0) => (v.trim() === "" ? null : Number(Number(v).toFixed(decimals)));

/** Editable project columns for public.save_project(). Identity, lineage and images are passed separately. */
export function toColumns(b: Item, visibility: "draft" | "published") {
  return {
    ...(b.id ? { id: b.id } : {}),
    community: b.community,
    kind: b.topic ? "discussion" : "project",
    visibility,
    status: b.status,
    title: b.title.trim(),
    summary: b.summary.trim(),
    category: b.category,
    license: b.license,
    permission: b.permission === "Ask first" ? "Ask first" : "Allowed",
    cross_post: b.cross === "Yes",
    repo_url: b.repo,
    demo_url: b.demoUrl,
    stack: b.stack,
    requirements: b.requirements,
    skills: b.skills,
    tasks: b.tasks,
    history: b.history,
    reuse: b.reuse,
    readme: b.readme,
    specs: b.specs,
    hardware: b.hardware,
    steps: b.steps,
    activity: b.activity,
    completion: optionalNumber(b.completion),
    materials: b.materials,
    source: b.source,
    original_purpose: b.original,
    new_purpose: b.use,
    kg: optionalNumber(b.kg, 3),
    weight_basis: b.basis === "Measured" ? "Measured" : "Estimated",
    tools: b.tools,
    hours: optionalNumber(b.hours, 2),
    cost: optionalNumber(b.cost, 2),
    level: b.level,
    notes: b.notes,
    purchased: b.purchased,
    disposal: b.disposal,
    devices: optionalNumber(b.devices),
    relationship: b.parent ? b.relationship : "",
    change_note: b.change,
    credit_id: b.credit || null,
  };
}

/** A step checkbox target is "<project uuid><step index>" in the UI. */
export function splitStepTarget(target: string) {
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\d{1,3})$/i.exec(target);
  return m ? { project: m[1], step: Number(m[2]) } : null;
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Turn a database error into a message that is safe and useful to show. */
export function friendlyError(e: { code?: string; message?: string } | null | undefined, fallback = "Something went wrong. Please retry.") {
  if (!e) return fallback;
  const msg = e.message || "";
  // The database is missing a migration, e.g. 012_sample_links.sql.
  if (["PGRST202", "PGRST205", "42P01"].includes(e.code || "")) return "This isn't switched on for this site yet.";
  if (e.code === "23505") return "That was already done.";
  if (e.code === "42501" && /row-level security|permission denied/i.test(msg)) return "You don't have permission to do that.";
  if (/row-level security/i.test(msg)) return "You don't have permission to do that.";
  if (e.code === "23514" && /violates check constraint/i.test(msg)) return "Check the fields and try again.";
  // Messages raised deliberately by Remade's database functions are written for people.
  if (["23514", "42501", "54000", "23503", "P0001"].includes(e.code || "") && msg.length < 200) return msg;
  return fallback;
}
