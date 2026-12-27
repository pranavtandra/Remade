/**
 * Supabase-mode writes for every action the existing UI sends to /api. Each write runs under the caller's
 * session: identity comes from the verified JWT (never from the request body), and RLS, column grants and
 * database triggers enforce ownership, visibility and integrity. Validation here exists for clear messages.
 */
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

import { allowed, blank, isGithubRepo, isNoticeType, safeDecode, USERNAME_PATTERN, isSample, lines, parents, reportReasons, sampleNote, software, split, threadKey, type Item } from "../../app/model";
import { supabaseUrl } from "../supabase/env";
import { bestEffort } from "../errors";
import { friendlyError, isUuid, relationshipKind, splitStepTarget, toColumns } from "./mapping";
import { isSampleName, samplePost } from "./mock";
import { sampleLinks } from "./samples";
import type { Ctx } from "./views";

export class UserError extends Error {}
const fail = (message: string): never => {
  throw new UserError(message);
};
/** Throw a readable error for a failed Supabase call. */
function check<T extends { error: { code?: string; message?: string } | null }>(result: T, fallback?: string): T {
  if (result.error && "status" in result && (result.status === 0 || Number(result.status) >= 500))
    throw new Error("Database unavailable");
  if (result.error) fail(friendlyError(result.error, fallback));
  return result;
}

const IMAGE_BUCKET = "project-images";
const publicPrefix = () => supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/" + IMAGE_BUCKET + "/";

const itemSchema = z.object({
  ...Object.fromEntries(Object.keys(blank).filter((k) => !["date", "topic", "photos"].includes(k)).map((k) => [k, z.string().max(6000)])),
  topic: z.boolean(),
  photos: z.array(z.string().max(8_000_000)).max(6),
});

/** Field rules shared by publishing and drafts (drafts only need a title and description). */
function validate(b: Item, publish: boolean) {
  if (b.community !== "software" && b.community !== "hardware") fail("Choose a community.");
  if (!b.title.trim() || !b.summary.trim()) fail("Provide a title and description.");
  if (b.title.length > 200) fail("Keep the title under 200 characters.");
  if (b.repo && !isGithubRepo(b.repo)) fail("Use a https://github.com/owner/repository URL.");
  if (b.demoUrl && (!/^https:\/\/\S+$/.test(b.demoUrl) || !URL.canParse(b.demoUrl))) fail("The live demo must be an HTTPS link.");
  if (!/^\d{0,6}$/.test(b.devices)) fail("Device count must be a whole number.");
  if (b.completion && (!/^\d{1,3}$/.test(b.completion) || +b.completion > 100)) fail("Completion must be 0 to 100.");
  for (const k of ["kg", "hours", "cost"] as const)
    if (b[k].trim() && !(Number.isFinite(+b[k]) && +b[k] >= 0 && +b[k] < 1e6)) fail("Use valid numbers for weight, hours and cost.");
  if (b.topic && b.status === "Poll") {
    const options = lines(b.tasks);
    if (options.length < 2 || new Set(options).size !== options.length) fail("Add at least two unique poll options.");
    if (options.some((option) => option.length > 300)) fail("Keep poll options to 300 characters or fewer.");
    b.tasks = options.join("\n");
  }
  if (publish && !b.topic && lines(b.tasks).some(task => task.length > 300))
    fail("Keep tasks to 300 characters or fewer.");
  if (!publish || b.topic) return;
  if (software(b) ? b.reuse.trim().length < 20 : !split(b.materials).length || ![b.source, b.original, b.use].every((x) => x.trim()))
    fail("Provide a title, description and complete reuse details with valid numbers.");
}

const dataImage = (photo: string) => /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo);
/** Ends an uploaded file's name, so a repeated submission can be recognised by its pictures. */
const fingerprint = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex").slice(0, 24);

/** Upload new data-URL images to Storage; keep existing Storage URLs and bundled assets. */
async function storeImages(ctx: Ctx, photos: string[], uploaded: string[]) {
  const uid = ctx.viewer!.id, out: { url: string; path?: string }[] = [];
  for (const photo of photos) {
    const data = dataImage(photo);
    if (data) {
      const bytes = Buffer.from(data[2], "base64");
      if (bytes.length > 5_000_000) fail("Each image must be under 5 MB.");
      const path = uid + "/" + randomUUID() + "-" + fingerprint(bytes) + "." + (data[1] === "jpeg" ? "jpg" : data[1]);
      check(await ctx.sb.storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType: "image/" + data[1], upsert: false }), "Image upload failed. Try a smaller image.");
      uploaded.push(path);
      out.push({ url: ctx.sb.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl, path });
    } else if (photo.startsWith(publicPrefix())) {
      // Checked after decoding, so an encoded "%2e%2e" is caught here with a clear message.
      const path = safeDecode(photo.slice(publicPrefix().length));
      if (!path || path.includes("..")) fail("Unsupported image. Use JPEG, PNG or WebP.");
      out.push({ url: photo, path });
    } else if (/^\/\d+\.webp$/.test(photo)) {
      out.push({ url: photo });
    } else fail("Unsupported image. Use JPEG, PNG or WebP.");
  }
  return out;
}

/**
 * Remove Storage objects in the caller's own folder that no post still uses. Others' files are never
 * touched, and a file another of the caller's posts still shows (e.g. one a maintainer reused) is kept.
 */
async function removeOwnFiles(ctx: Ctx, paths: (string | null | undefined)[]) {
  const own = [...new Set(paths.filter((p): p is string => !!p && p.startsWith(ctx.viewer!.id + "/")))];
  if (!own.length) return;
  const { data: used, error } = await ctx.sb.from("project_images").select("storage_path").in("storage_path", own);
  if (error) throw new Error("Storage lookup failed");
  const keep = new Set((used || []).map((r) => r.storage_path));
  const unused = own.filter((p) => !keep.has(p));
  if (unused.length) check(await ctx.sb.storage.from(IMAGE_BUCKET).remove(unused));
}

/** Create or edit a post. Returns the post id. */
async function save(ctx: Ctx, raw: unknown, visibility: "draft" | "published") {
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) fail("Check fields and photos.");
  const b = { ...blank, ...(parsed.data as unknown as Item) };
  validate(b, visibility === "published");
  if (b.repo && software(b) && (!b.license || /unknown|noassertion|proprietary/i.test(b.license))) b.permission = "Ask first";
  if (b.id && !isUuid(b.id)) fail("Unknown post.");
  const sources = parents(b);
  if (sources.length > 10 || sources.some((k) => !isUuid(k)) || new Set(sources).size !== sources.length) fail("Invalid edit or parent.");

  // Samples have no row to reference, so their credit is recorded separately (save_remake). Sources and
  // credit are fixed once a post exists. Discussions carry no credit, like projects_prepare() for real ones.
  // Decided by the id alone, so posts that credit a sample stay editable after the samples are removed.
  const credit = !b.id && !b.topic && samplePost(b.credit) ? b.credit : null;
  if (b.topic || isSample(b.credit)) b.credit = "";
  const samples = b.id ? [] : sources.flatMap((id) => samplePost(id) ?? []);
  if (!b.id && sources.filter(isSample).length > samples.length) fail("That sample project is no longer available.");
  const blocked = samples.find((x) => !allowed(x));
  if (blocked) fail("The creator of " + blocked.title + " does not allow remakes.");

  type Existing = { visibility: string; owner_id: string; license: string; permission: string; images: { storage_path: string | null }[] };
  let old: Existing | null = null;
  if (b.id) {
    const { data } = await ctx.sb.from("projects").select("visibility, owner_id, license, permission, images:project_images(storage_path)").eq("id", b.id).maybeSingle().throwOnError();
    if (!data) fail("You cannot edit this post.");
    old = data as unknown as Existing;
    // Only the creator sets license and remake permission; a maintainer's edit keeps the creator's terms.
    if (old.owner_id !== ctx.viewer!.id) Object.assign(b, { license: old.license, permission: old.permission });
  }
  if (!b.id) {
    const repeated = await justSaved(ctx, b, visibility, sources, credit);
    if (repeated) return repeated;
  }
  const uploaded: string[] = [];
  try {
    const images = await storeImages(ctx, b.photos, uploaded);
    // A published post stays published when edited; "Save draft" only applies to new or draft posts.
    const target = (old as Existing | null)?.visibility === "published" ? "published" : visibility;
    const shared = { p: toColumns(b, target), p_kind: relationshipKind(b.relationship), p_images: images, p_change: b.change };
    const { data } = check(await (samples.length || credit
      ? ctx.sb.rpc("save_remake", { ...shared, p_sources: sources, p_credit: credit })
      : ctx.sb.rpc("save_project", { ...shared, p_parents: b.id ? [] : sources })), "Not published. Check the fields and try again.");
    if (!isUuid(data)) throw new Error("Missing saved project");
    const kept = new Set(images.map((i) => i.path));
    const previous = old as Existing | null;
    if (previous) await tidyFiles(ctx, previous.images.map((i) => i.storage_path).filter((p) => !kept.has(p ?? undefined)));
    return data as string;
  } catch (e) {
    await tidyFiles(ctx, uploaded);
    throw e;
  }
}

/**
 * The post that this same submission created moments ago: a retry after a lost reply then opens it instead of
 * publishing a copy. Everything the member can change must match, or their changes would be dropped silently.
 * Compared here, not in the query, because long text does not fit in a request address.
 */
async function justSaved(ctx: Ctx, b: Item, visibility: "draft" | "published", sources: string[], credit: string | null) {
  type Recent = Record<string, unknown> & { id: string; images: { url: string; position: number }[]; sources: { parent_id: string; position: number }[] };
  const { data } = await ctx.sb.from("projects")
    .select("*, images:project_images(url,position), sources:project_relationships!project_relationships_child_id_fkey(parent_id,position)")
    .eq("owner_id", ctx.viewer!.id).eq("community", b.community).eq("kind", b.topic ? "discussion" : "project").eq("visibility", visibility)
    .gte("created_at", new Date(Date.now() - 120_000).toISOString()).order("created_at", { ascending: false }).limit(5).throwOnError();
  const text = (v: unknown) => String(v ?? "");
  const columns = Object.entries(toColumns(b, visibility));
  const alike = ((data || []) as unknown as Recent[]).filter((row) =>
    columns.every(([k, v]) => (typeof v === "number" ? row[k] !== null && Number(row[k]) === v : text(row[k]) === text(v))) &&
    row.images.length === b.photos.length &&
    row.images.sort((x, y) => x.position - y.position).every(({ url }, i) => {
      const upload = dataImage(b.photos[i]);
      return upload ? url.includes("-" + fingerprint(Buffer.from(upload[2], "base64")) + ".") : url === b.photos[i];
    }));
  if (!alike.length) return;
  const links = await sampleLinks(ctx.sb, alike.map((row) => row.id));
  return alike.find((row) => {
    const own = links.filter((l) => l.child_id === row.id);
    const from = [...row.sources.map((s) => ({ id: s.parent_id, position: s.position })), ...own.filter((l) => l.kind !== "credit").map((l) => ({ id: l.sample_id, position: l.position }))]
      .sort((x, y) => x.position - y.position).map((s) => s.id);
    return from.join() === sources.join() && (own.find((l) => l.kind === "credit")?.sample_id ?? null) === credit;
  })?.id;
}

/**
 * Cleanup once a write has been decided: the post is already saved, deleted or rejected, so a storage
 * error here is logged and leaves an orphaned file rather than reporting the write as failed.
 */
function tidyFiles(ctx: Ctx, paths: (string | null | undefined)[]) {
  return bestEffort("Could not remove unused images", () => removeOwnFiles(ctx, paths));
}

async function remove(ctx: Ctx, id: unknown) {
  if (!isUuid(id)) fail("Unknown post.");
  const { data } = await ctx.sb.from("projects").select("owner_id, images:project_images(storage_path)").eq("id", id).maybeSingle().throwOnError();
  const row = data as unknown as { owner_id: string; images: { storage_path: string | null }[] } | null;
  if (!row || row.owner_id !== ctx.viewer!.id) fail("Only the creator can delete this post.");
  const { data: gone } = check(await ctx.sb.from("projects").delete().eq("id", id).select("id"));
  if (!gone?.length) fail("Only the creator can delete this post.");
  await tidyFiles(ctx, row!.images.map((i) => i.storage_path));
}

async function profileId(ctx: Ctx, username: string) {
  if (!USERNAME_PATTERN.test(username)) fail("Unknown member.");
  const { data } = await ctx.sb.from("profiles").select("id").ilike("username", username.replace(/[\\%_]/g, (c) => "\\" + c)).maybeSingle().throwOnError();
  if (!data) fail(isSampleName(username) ? sampleNote.maker : "This member doesn't exist or has left Remade.");
  return data!.id as string;
}

/** Insert the row, or delete it when it already exists (votes, saves, follows, mutes…). */
async function toggle(ctx: Ctx, table: string, row: Record<string, unknown>, selected?: boolean) {
  // A stale tab can submit the same intention twice. Use the unique keys
  // instead of reading, inverting and writing the current state.
  if (selected === true) {
    check(await ctx.sb.from(table).upsert(row, { ignoreDuplicates: true }));
    return;
  }
  if (selected === false) {
    let remove = ctx.sb.from(table).delete();
    for (const [key, value] of Object.entries(row)) remove = remove.eq(key, value);
    check(await remove);
    return;
  }
  let q = ctx.sb.from(table).select("*", { count: "exact", head: true });
  for (const [k, v] of Object.entries(row)) q = q.eq(k, v);
  const { count } = await q.throwOnError();
  if (count) {
    let d = ctx.sb.from(table).delete();
    for (const [k, v] of Object.entries(row)) d = d.eq(k, v);
    check(await d.select().single());
  } else check(await ctx.sb.from(table).insert(row));
}

const profileSchema = z.object({
  username: z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$/, "Usernames use 2–25 letters, numbers, dots, dashes or underscores.").optional(),
  displayName: z.string().trim().max(80).optional(),
  bio: z.string().max(2000).optional(),
  website: z.union([z.literal(""), z.string().max(200).regex(/^https?:\/\/\S+$/, "Use a full https:// website address.")]).optional(),
  github: z.union([z.literal(""), z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, "Enter a GitHub username.")]).optional(),
  location: z.string().trim().max(80).optional(),
  interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  communities: z.array(z.enum(["software", "hardware"])).max(2).optional(),
  avatar: z.union([z.literal(""), z.string().max(500).regex(/^https:\/\//)]).optional(),
  onboarded: z.boolean().optional(),
});

async function updateProfile(ctx: Ctx, input: unknown) {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) fail(parsed.error.issues[0]?.message || "Check your profile details.");
  const p = parsed.data!, v = ctx.viewer!;
  const patch: Record<string, unknown> = {};
  if (p.username !== undefined) {
    if (p.username.toLowerCase() !== v.username.toLowerCase()) {
      const { data: ok } = await ctx.sb.rpc("username_available", { name: p.username }).throwOnError();
      if (!ok) fail("That username is taken or reserved.");
    }
    patch.username = p.username;
    patch.username_confirmed = true;
  }
  if (p.displayName !== undefined) patch.display_name = p.displayName;
  if (p.bio !== undefined) patch.bio = p.bio;
  if (p.website !== undefined) patch.website_url = p.website;
  if (p.github !== undefined) patch.github_username = p.github;
  if (p.location !== undefined) patch.location = p.location;
  if (p.interests !== undefined) patch.interests = [...new Set(p.interests)];
  if (p.communities !== undefined) patch.communities = p.communities;
  if (p.onboarded !== undefined) patch.onboarded = p.onboarded;
  const avatarPrefix = supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/avatars/" + v.id + "/";
  function ownedAvatar(url: string) {
    if (!url.startsWith(avatarPrefix)) return;
    const name = url.slice(avatarPrefix.length);
    if (name.endsWith(".jpg") && isUuid(name.slice(0, -4))) return v.id + "/" + name;
  }
  const oldPath = ownedAvatar(v.avatar);
  if (p.avatar !== undefined && p.avatar !== v.avatar) {
    if (p.avatar && !ownedAvatar(p.avatar)) fail("Upload your picture through Remade.");
    patch.avatar_url = p.avatar;
  }
  if (Object.keys(patch).length) check(await ctx.sb.from("profiles").update(patch).eq("id", v.id).select("id").single(), "Could not save your profile.");
  // An abandoned or rejected replacement must leave the old file intact.
  if (oldPath && patch.avatar_url !== undefined)
    await bestEffort("Could not remove old avatar", async () => {
      check(await ctx.sb.storage.from("avatars").remove([oldPath]));
    });
  Object.assign(v, p);
  if (p.username !== undefined) v.usernameConfirmed = true;
  if (p.interests) v.interests = [...new Set(p.interests)];
  // Preferred communities double as memberships so the Following view and For You use them.
  if (p.communities) {
    const remove = ctx.sb.from("community_memberships").delete().eq("user_id", v.id);
    check(await (p.communities.length ? remove.not("community", "in", "(" + p.communities.join(",") + ")") : remove));
    if (p.communities.length) check(await ctx.sb.from("community_memberships").upsert(p.communities.map((c) => ({ user_id: v.id, community: c })), { ignoreDuplicates: true }));
  }
}

const eventSchema = z.object({
  kind: z.enum(["join", "mute", "interest", "quiet", "silence", "preference", "accepted", "poll", "vote", "save", "follow", "message", "comment", "inventory", "use", "bio", "done", "block", "report"]),
  selected: z.boolean().optional(),
  target: z.string().max(300),
  body: z.string().max(4000),
  ref: z.string().max(300),
});

async function event(ctx: Ctx, input: unknown) {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) fail("Invalid entry");
  const { kind, target, body, ref, selected } = parsed.data!, v = ctx.viewer!, sb = ctx.sb;
  switch (kind) {
    case "vote": {
      if (!isUuid(target)) fail("Unknown post.");
      const { count } = await sb.from("projects").select("id", { count: "exact", head: true }).eq("id", target).throwOnError();
      return count ? toggle(ctx, "project_votes", { project_id: target, user_id: v.id }, selected) : toggle(ctx, "comment_votes", { comment_id: target, user_id: v.id }, selected);
    }
    case "save": {
      if (!isUuid(target)) fail("Unknown post.");
      if (samplePost(target)) return toggle(ctx, "sample_bookmarks", { sample_id: target, user_id: v.id }, selected);
      const { count } = await sb.from("projects").select("id", { count: "exact", head: true }).eq("id", target).throwOnError();
      if (!count) fail("Only posts can be saved.");
      return toggle(ctx, "bookmarks", { project_id: target, user_id: v.id }, selected);
    }
    case "follow": {
      const id = await profileId(ctx, target);
      if (id === v.id) fail("You can't follow yourself.");
      return toggle(ctx, "follows", { follower_id: v.id, followee_id: id }, selected);
    }
    case "quiet":
      return toggle(ctx, "user_mutes", { user_id: v.id, target_id: await profileId(ctx, target) });
    case "block":
      return toggle(ctx, "user_blocks", { user_id: v.id, target_id: await profileId(ctx, target) });
    case "join":
    case "mute":
      if (target !== "software" && target !== "hardware") fail("Unknown community.");
      return toggle(ctx, kind === "join" ? "community_memberships" : "community_mutes", { user_id: v.id, community: target });
    case "silence":
      return toggle(ctx, "muted_threads", { user_id: v.id, thread_key: threadKey(target) });
    case "preference": {
      if (!isNoticeType(target)) fail("Unknown notification type");
      const { data } = await sb.from("user_preferences").select("muted_notification_types").eq("user_id", v.id).maybeSingle().throwOnError();
      const muted: string[] = data?.muted_notification_types || [];
      const next = muted.includes(target) ? muted.filter((t) => t !== target) : [...muted, target];
      // Update, not upsert: an upsert would also write user_id, which members may not update.
      const { data: updated } = check(await sb.from("user_preferences").update({ muted_notification_types: next }).eq("user_id", v.id).select("user_id"));
      if (!updated?.length) check(await sb.from("user_preferences").insert({ user_id: v.id, muted_notification_types: next }));
      return;
    }
    case "interest":
      return toggle(ctx, "task_interests", { project_id: target, user_id: v.id, task: body });
    case "poll": {
      const { data } = await sb.from("poll_votes").select("option").eq("project_id", target).eq("user_id", v.id).maybeSingle().throwOnError();
      if (data?.option === body) check(await sb.from("poll_votes").delete().eq("project_id", target).eq("user_id", v.id).select("project_id").single());
      else if (data) check(await sb.from("poll_votes").update({ option: body }).eq("project_id", target).eq("user_id", v.id).select("project_id").single());
      else check(await sb.from("poll_votes").insert({ project_id: target, user_id: v.id, option: body }));
      return;
    }
    case "accepted": {
      if (!isUuid(target) || !isUuid(body)) fail("Only the author can select an answer.");
      const { data } = await sb.from("projects").select("accepted_comment_id, owner_id").eq("id", target).maybeSingle().throwOnError();
      if (!data || data.owner_id !== v.id) fail("Only the author can select an answer.");
      check(await sb.from("projects").update({ accepted_comment_id: data!.accepted_comment_id === body ? null : body }).eq("id", target).select("id").single());
      return;
    }
    case "done": {
      const step = splitStepTarget(target);
      if (!step) fail("Unknown step.");
      return toggle(ctx, "step_progress", { user_id: v.id, project_id: step!.project, step: step!.step });
    }
    case "comment":
      if (!body.trim()) fail("Enter a message.");
      if (!isUuid(target) || (ref && !isUuid(ref))) fail("Unknown discussion.");
      check(await sb.from("comments").insert({ project_id: target, author_id: v.id, body, parent_id: ref || null }));
      return;
    case "message": {
      if (!body.trim()) fail("Enter a message.");
      if (ref && !isUuid(ref)) fail("Unknown project.");
      const other = await profileId(ctx, target);
      const { data: conversation } = check(await sb.rpc("start_direct_conversation", { p_other: other }), "Cannot send message.");
      check(await sb.from("messages").insert({ conversation_id: conversation, sender_id: v.id, body, project_id: ref || null }), "Message not sent.");
      return;
    }
    case "inventory": {
      if (!isUuid(target)) fail("Unknown inventory entry.");
      if (!body.trim()) {
        check(await sb.from("inventory_items").delete().eq("id", target).select("id").single());
        return;
      }
      if (!/^\d{1,6}$/.test(ref) || +ref < 1 || +ref > 100000) fail("Enter a whole quantity.");
      check(await sb.from("inventory_items").insert({ id: target, owner_id: v.id, name: body.trim().slice(0, 500), quantity: +ref }));
      return;
    }
    case "use":
      if (!isUuid(target) || !isUuid(ref) || !/^\d{1,6}$/.test(body) || +body < 1) fail("Check quantity and completed build. Each entry can be deducted once per build.");
      check(await sb.from("inventory_uses").insert({ item_id: target, project_id: ref, quantity: +body }), "Check quantity and completed build. Each entry can be deducted once per build.");
      return;
    case "bio":
      return updateProfile(ctx, { bio: body });
    case "report": {
      if (!(reportReasons as readonly string[]).includes(body)) fail("Choose a report reason.");
      let type = "user", id = target;
      if (isUuid(target)) {
        const { count } = await sb.from("projects").select("id", { count: "exact", head: true }).eq("id", target).throwOnError();
        type = count ? "project" : "comment";
      } else id = await profileId(ctx, target);
      check(await sb.from("reports").insert({ reporter_id: v.id, target_type: type, target_id: id, reason: body, link: ref.startsWith("/") ? ref.slice(0, 300) : "" }));
      return;
    }
  }
}

/** Run a mutation. Returns a path whose view should be sent back (e.g. the newly published post). */
export async function mutate(ctx: Ctx, p: Record<string, unknown>): Promise<string | undefined> {
  if (!ctx.viewer) fail("Please sign in.");
  const sb = ctx.sb, a = p.action;
  switch (a) {
    case "publish":
    case "draft": {
      const id = await save(ctx, p.item, a === "draft" ? "draft" : "published");
      const topic = !!(p.item as Item | undefined)?.topic;
      return (topic ? "/workshop/" : "/build/") + id;
    }
    case "delete":
      await remove(ctx, p.target);
      return "/profile/" + ctx.viewer!.username;
    case "read": {
      const ids = Array.isArray(p.target) ? p.target : [p.target];
      if (p.target !== undefined && (!ids.length || ids.length > 100 || !ids.every(isUuid)))
        fail("Unknown notification.");
      const mark = sb.from("notifications").update({ read_at: new Date().toISOString() })
        .eq("recipient_id", ctx.viewer!.id).is("read_at", null);
      check(await (p.target === undefined ? mark : mark.in("id", ids)));
      return;
    }
    case "clear":
      check(await sb.from("notifications").delete().eq("recipient_id", ctx.viewer!.id).not("read_at", "is", null));
      return;
    case "profile":
      await updateProfile(ctx, p.profile);
      return;
    case "editComment":
    case "deleteComment": {
      if (!isUuid(p.target)) fail("Unknown comment.");
      const patch = a === "deleteComment" ? { deleted_at: new Date().toISOString() } : { body: String(p.body || "").slice(0, 4000) };
      if (a === "editComment" && !String(p.body || "").trim()) fail("Enter a message.");
      const { data } = check(await sb.from("comments").update(patch).eq("id", p.target).select("id"));
      if (!data?.length) fail("You can only change your own comments.");
      return;
    }
    case "adopt":
      if (!isUuid(p.target) || typeof p.body !== "string" || p.body.trim().length < 20 || p.body.length > 4000) fail("Invalid or pending application.");
      check(await sb.from("adoption_requests").insert({ project_id: p.target, applicant_id: ctx.viewer!.id, body: p.body }), "Invalid or pending application.");
      return;
    case "decision":
      if (!isUuid(p.ref) || !["Accept", "Decline"].includes(String(p.body))) fail("Invalid adoption decision.");
      check(await sb.rpc("decide_adoption", { p_request: p.ref, p_accept: p.body === "Accept" }), "Invalid adoption decision.");
      return;
    case "resume":
      if (!isUuid(p.target)) fail("Unknown software project.");
      check(await sb.rpc("resume_adoption", { p_project: p.target }), "Only the adopted maintainer can resume.");
      return;
    case "analyze": return fail("Analysis unavailable.");
    case "event":
      await event(ctx, p);
      return;
    default:
      fail("Unknown action.");
  }
}
