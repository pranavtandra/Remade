import { recommendFor } from "./recommend";
/**
 * /api in Supabase mode. Identity comes only from the verified session (getClaims), never from the body.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { repository } from "../../app/github";
import { identify } from "../../app/identify";
import type { Viewer } from "../../app/model";
import { mockReplies, targetsMock, withMockPosts, withMockSuggestions } from "./mock";
import { oauthProviders, trustedAvatar } from "../supabase/env";
import { isAuthOutage } from "../errors";
import { unavailable } from "../supabase/runtime";
import { createClient } from "../supabase/server";
import { isUuid } from "./mapping";
import { mutate, UserError } from "./mutations";
import { buildView, suggest, type Ctx } from "./views";

async function loadViewer(sb: SupabaseClient): Promise<Viewer | null> {
  const { data, error } = await sb.auth.getClaims();
  if (isAuthOutage(error)) throw new Error("Session unavailable", { cause: error });
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const { data: p } = await sb.from("profiles").select("*").eq("id", claims.sub).maybeSingle().throwOnError();
  if (!p) return null;
  const providers = (claims.app_metadata as { providers?: string[] } | undefined)?.providers || [];
  return {
    id: p.id, email: typeof claims.email === "string" ? claims.email : "", username: p.username,
    usernameConfirmed: p.username_confirmed, onboarded: p.onboarded, displayName: p.display_name, avatar: p.avatar_url && trustedAvatar(p.avatar_url) ? p.avatar_url : "",
    bio: p.bio, website: p.website_url, github: p.github_username, location: p.location,
    interests: p.interests || [], communities: p.communities || [], providers,
  };
}

const error = (message: string, status = 400) => Response.json({ error: message }, { status });

export async function handleSupabase(p: Record<string, unknown>) {
  const sb = await createClient();
  const viewer = await loadViewer(sb);
  if (typeof p.expectedViewer === "string" && p.expectedViewer !== (viewer?.id || ""))
    return error("Account changed. Reload before continuing.", 409);
  const ctx: Ctx = { sb, viewer };
  if (p.recommend !== undefined) return recommendFor(ctx,p.recommend);
  const action = p.action;

  if (action === "logout") {
    const { error: signOutError } = await sb.auth.signOut({ scope: "local" });
    if (signOutError) throw new Error("Sign out failed");
    return Response.json({ ok: true });
  }
  if (action === "login" || action === "signup") return error("Use the sign-in form.");
  if (action === "github" || action === "identify") {
    if (!viewer) return error("Please sign in.", 401);
    return action === "github" ? repository(String(p.url || ""), typeof p.token === "string" ? p.token : undefined) : identify(p.photo);
  }
  if (typeof p.replyCount === "string") {
    if (!isUuid(p.replyCount)) return Response.json({ count: 0 });
    const mocked = mockReplies(p.replyCount);
    if (mocked !== undefined) return Response.json({ count: mocked });
    const { data } = await sb.from("projects").select("comment_count").eq("id", p.replyCount).maybeSingle().throwOnError();
    return Response.json({ count: data?.comment_count || 0 });
  }
  if (typeof p.suggest === "string") return Response.json(withMockSuggestions(await suggest(ctx, p.suggest), p.suggest));

  let path = typeof p.path === "string" ? p.path : typeof p.board === "string" ? p.board : "/";
  if (!path.startsWith("/") || path.startsWith("//")) path = "/";
  if (action) {
    if (viewer && targetsMock(p)) return error("That isn't available for this post or maker.");
    try {
      const next = await mutate(ctx, p);
      if (action === "analyze") return Response.json({ ok: true });
      if (next) path = next;
    } catch (e) {
      if (e instanceof UserError) return error(e.message, viewer ? 400 : 401);
      return unavailable("mutation", e);
    }
  }
  try {
    const view = withMockPosts(await buildView(ctx, path), path);
    return Response.json({ ...view, auth: { mode: "supabase", providers: oauthProviders, ...(viewer ? { viewer } : {}) } });
  } catch (e) {
    return unavailable(action ? "refresh" : "view", e);
  }
}
