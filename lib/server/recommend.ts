import { z } from "zod";
import { fields, extract, type Project } from "../matching/entities";
import { corpus } from "../matching/cache";
import { rank, type Profile } from "../matching/rank";
import { mockProjects } from "./mock";
import { creditSamples, sampleLinks, savedSamples } from "./samples";
import type { Ctx } from "./views";
import { toItem, FULL_SELECT, type ProjectRow } from "./mapping";

const draft = z.object(
  Object.fromEntries(
    [...fields, "id", "parent"].map((k) => [
      k,
      z.string().max(6000).optional(),
    ]),
  ),
);
export function recommendations(
  input: unknown,
  rows: Project[],
  profile: Profile,
) {
  const docs = corpus(rows);
  if (input === "home")
    return Response.json(profile.me ? rank(docs, undefined, profile, 3) : []);
  if (typeof input === "string") {
    const source = docs.find((d) => d.x.id === input);
    return Response.json(source ? rank(docs, source.x) : []);
  }
  const result = draft.safeParse(input);
  if (!profile.me || !result.success || extract(result.data).all.size < 2)
    return Response.json([]);
  return Response.json(rank(docs, result.data, {}, 3));
}

// Recheck visibility and ownership on every request. Only cache published
// project content, never the viewer's history or draft.
const rows = new Map<string, { version: string; item: Project }>();
export async function recommendFor({ sb, viewer }: Ctx, input: unknown) {
  const profile: Profile = {
    me: viewer?.username,
    interests: viewer?.interests,
  };
  const hidden = new Set<string>(),
    muted = new Set<string>();
  if (viewer) {
    for (const table of ["user_blocks", "user_mutes", "community_mutes"]) {
      const { data } = await sb
        .from(table)
        .select("*")
        .eq("user_id", viewer.id)
        .throwOnError();
      for (const row of data || [])
        if (row.target_id) hidden.add(row.target_id);
        else muted.add(row.community);
    }
    if (input === "home") {
      profile.saved = [];
      for (const table of ["project_votes", "bookmarks"]) {
        const { data } = await sb
          .from(table)
          .select("project_id")
          .eq("user_id", viewer.id)
          .limit(100)
          .throwOnError();
        profile.saved.push(...(data || []).map((r) => r.project_id));
      }
      profile.saved.push(...(await savedSamples(sb, viewer.id)));
      const { data } = await sb
        .from("inventory_items")
        .select("name,quantity,inventory_uses(quantity)")
        .eq("owner_id", viewer.id)
        .limit(500)
        .throwOnError();
      profile.inventory = (data || [])
        .filter(
          (r) =>
            r.quantity >
            r.inventory_uses.reduce(
              (s: number, u: { quantity: number }) => s + u.quantity,
              0,
            ),
        )
        .map((r) => r.name);
    }
  }
  const published = () => sb.from("projects");
  const active = new Map<string, Project>(),
    ids = new Set<string>();
  for (let start = 0; ; start += 500) {
    const { data } = await published()
      .select(
        "id,updated_at,community,owner_id,owner:profiles!projects_owner_id_fkey(username)",
      )
      .eq("kind", "project")
      .eq("visibility", "published")
      .order("id")
      .range(start, start + 499)
      .throwOnError();
    const missing: string[] = [];
    for (const r of data as unknown as {
      id: string;
      updated_at: string;
      community: string;
      owner_id: string;
      owner: { username: string };
    }[]) {
      ids.add(r.id);
      if (
        !r.owner ||
        hidden.has(r.owner_id) ||
        (muted.has(r.community) && r.id !== input)
      )
        continue;
      const entry = rows.get(r.id);
      if (entry && entry.version === r.updated_at)
        active.set(r.id, { ...entry.item, user: r.owner.username });
      else missing.push(r.id);
    }
    while (missing.length) {
      const { data: full } = await published()
        .select(FULL_SELECT + ",updated_at")
        .eq("visibility", "published")
        .eq("kind", "project")
        .in("id", missing.splice(0, 60))
        .throwOnError();
      const found = full as unknown as (ProjectRow & { updated_at: string })[];
      const links = Map.groupBy(await sampleLinks(sb, found.map((r) => r.id)), (l) => l.child_id);
      for (const row of found) {
        if (!row.owner || hidden.has(row.owner_id)) continue;
        const item = { ...toItem(row), tags: row.tags, photos: [] };
        creditSamples(item, row.sources || [], links.get(row.id) || []);
        rows.set(row.id, { version: row.updated_at, item });
        active.set(row.id, item);
      }
    }
    if (!data || data.length < 500) break;
  }
  for (const id of rows.keys()) if (!ids.has(id)) rows.delete(id);
  return recommendations(input, [...active.values(), ...mockProjects(muted, input)], profile);
}
