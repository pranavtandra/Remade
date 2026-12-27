/**
 * The database side of the built-in samples (mock.ts): which projects credit one, and which ones a member
 * saved. The samples themselves are not stored. See supabase/migrations/012_sample_links.sql.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Item } from "../../app/model";
import { bestEffort } from "../errors";
import { sampleFamily, samplePost } from "./mock";

export type SampleLink = { child_id: string; sample_id: string; kind: string; position: number };
type Source = { parent_id: string; position: number };

/** PostgREST's answer while migration 012 has not been applied. Everything else keeps working until then. */
const notInstalled = (e?: { code?: string } | null) => ["PGRST200", "PGRST202", "PGRST205", "42P01", "42883"].includes(e?.code || "");

/** Rows of an optional query: none when the migration is missing, an error for any other failure. */
async function rows<T>(query: PromiseLike<{ data: unknown; error: { code?: string } | null }>): Promise<T[] | undefined> {
  const { data, error } = await query;
  if (notInstalled(error)) return undefined;
  if (error) throw new Error("Database query failed", { cause: error });
  return (data || []) as T[];
}

/** Sample sources and credited discussions of these projects. */
export async function sampleLinks(sb: SupabaseClient, ids: string[]): Promise<SampleLink[]> {
  const out: SampleLink[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const found = await rows<SampleLink>(sb.from("sample_links").select("child_id,sample_id,kind,position").in("child_id", ids.slice(i, i + 100)));
    if (!found) break;
    out.push(...found);
  }
  return out;
}

/** Adds the sample sources to a project, keeping the order its creator chose across both kinds. */
export function creditSamples(item: Item, sources: Source[], links: SampleLink[]) {
  if (!links.length) return;
  const [parent = "", ...extra] = [
    ...sources.map((s) => ({ id: s.parent_id, position: s.position })),
    ...links.filter((l) => l.kind !== "credit").map((l) => ({ id: l.sample_id, position: l.position })),
  ].sort((a, b) => a.position - b.position).map((s) => s.id);
  item.parent = parent;
  item.extra = extra.join(",");
  item.credit ||= links.find((l) => l.kind === "credit")?.sample_id || "";
}

/** Members' published projects that were remade from a sample, newest first. */
export async function remadeFromSamples(sb: SupabaseClient): Promise<string[]> {
  const query = sb.from("sample_links").select("child_id,project:projects!inner(visibility)")
    .eq("project.visibility", "published").neq("kind", "credit").order("created_at", { ascending: false }).limit(300).retry(false);
  return [...new Set((await rows<{ child_id: string }>(query) || []).map((r) => r.child_id))];
}

/** The samples a member saved. Never worth failing a page for: on an error they show as not saved for that view. */
export const savedSamples = (sb: SupabaseClient, userId: string): Promise<string[]> =>
  bestEffort("Saved samples unavailable", async () => {
    const query = sb.from("sample_bookmarks").select("sample_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(200).retry(false);
    return (await rows<{ sample_id: string }>(query) || []).map((r) => r.sample_id);
  }, []);

/** Ids of every stored project connected to `id`, through members' remakes and through the samples' own families. */
export async function lineageFamily(sb: SupabaseClient, id: string): Promise<string[]> {
  let roots = [...new Set([id, ...sampleFamily([id])])];
  const known = new Set(roots);
  // Samples connect to each other only in memory, so each newly reached sample widens the search once.
  for (let round = 0; round < 5; round++) {
    const found = await rows<{ id: string }>(sb.rpc("lineage_family", { p_roots: roots }));
    if (!found) {
      const plain = await rows<{ id: string }>(sb.rpc("project_family", { p_root: id }));
      return (plain || []).map((r) => r.id);
    }
    found.forEach((r) => known.add(r.id));
    const wider = sampleFamily([...known]).filter((x) => !known.has(x));
    if (!wider.length) break;
    wider.forEach((x) => known.add(x));
    roots = wider;
  }
  return [...known].filter((x) => !samplePost(x));
}
