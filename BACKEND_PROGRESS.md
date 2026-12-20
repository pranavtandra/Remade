# Remade backend (Supabase): progress tracker

Statuses: COMPLETE · PARTIAL · NOT STARTED · BROKEN · BLOCKED.

A feature is marked COMPLETE only when it has actually been exercised. "Verified (PGlite)" means it was exercised against the real migrations in an in-process Postgres with Supabase-like roles, not against a hosted Supabase project.

## Checkpoint 4: thermos review fixes (2026-12-18)
A two-pass review (bugs/security and code quality) found no critical issues. These bugs were fixed and each has a regression test:
- Open redirect after sign-in on `/login?next=//…`: now uses `safeNext` (`app/page.tsx`).
- An adopted maintainer could unpublish, re-license or change the remake permission through direct API calls. The `projects_prepare` trigger now restricts those three fields to the creator, and server edits by a maintainer keep the creator's terms.
- A remake saved as a draft never notified the source's creator when published. The new trigger `projects_published_notify` fixes this.
- Lineage rows revealed the id of an unpublished source. The policy now requires both projects to be visible.
- Moderators could rewrite comment text. They can now only remove comments.
- Removing a post or photo could delete a Storage file that another of the creator's posts still showed. Files still in use are now kept.
- Third-party image and avatar URLs written directly to the database were rendered. The app now shows only this project's Storage, bundled assets, and Google/GitHub sign-in avatars.
- `*` acted as a wildcard in username lookups. Usernames are now validated before lookup.
- Malformed URL encoding crashed the profile and materials pages (`safeDecode`).
- The inbox wasn't marked read when opened with `?ref=`.
- The confirmation email dropped the page the member started from. It now carries `{{ .RedirectTo }}`, which `authNext` unwraps safely.
- Accounts created before migration 003 had no profile. The migration now backfills them, verified with PGlite.

A second review of these fixes found three more bugs, now fixed and tested:
- `safeNext` could be bypassed with dot segments (`/.//evil.example` normalized to `//evil.example`). It now checks the normalized result.
- Republishing a remake re-sent the "remade" notification. It is now sent only on the first publish, through one shared helper, `notify_remade`.
- The confirmation email's `next` wasn't URL-encoded. It now uses `{{ .RedirectTo | urlquery }}`.
- Two minor fixes: admin (no-JWT) comment edits are allowed, consistent with projects, and a malformed photo URL returns a readable error instead of a 500.

Deferred code-quality refactors (not bugs):
- Give the demo backend the same actions so the `supa` branches and optional props can go.
- Generate Supabase types to remove the `as unknown as` casts.
- Share one route table between `page.tsx` and `views.ts`.
- Make toggle writes atomic RPCs.
- Feed scoring scales with the total number of published posts; add a materialized score if needed.

## Checkpoint 3: backend, auth and frontend wiring implemented (2026-12-18)

### Summary
- **Normalized schema.** Migrations `003`–`009` add RLS and explicit grants on every table. There are 19 behavioural and security tests (`npm run test:db`) that act as two members and an anonymous visitor.
- **Auth.** `@supabase/ssr` cookie sessions, `proxy.ts` session refresh, `/auth/callback` and `/auth/confirm` handlers, and the sign-in, sign-up, forgot/reset password, onboarding and settings screens.
- **Server data layer.** `lib/server/*` returns the existing `Data` contract per page from the normalized tables, using the member's own session. There is no service-role key anywhere.
- **Mode switch.** When `NEXT_PUBLIC_SUPABASE_URL` and the publishable key are set, `/api` runs in Supabase mode. Production and previews require Supabase. Only local development with ENABLE_DEMO_MODE=true and no Supabase settings can run the SQLite demo. The Blob adapter is retired. The demo integration suite still passes.
- **Removed.** The old single-row JSONB adapter (`app/cloud.ts`), which used the service-role key, and the Vercel Blob adapter (`app/hosted.ts`). `REMADE_MODE` is no longer read; missing or invalid Supabase variables fail the build with a configuration error.
- **Not tested live.** Nothing has been run against a hosted Supabase project, because none exists and no credentials are available (see "Required from the user").

### Status
| Area | Status | Evidence / files |
|---|---|---|
| Repository audit | COMPLETE | Checkpoint 1 findings below |
| Identity schema: communities; profiles with no email and case-insensitive unique, reserved usernames; preferences, mutes, blocks, follows; moderators table; `notify()`; sign-up trigger for email, Google and GitHub | COMPLETE (verified, PGlite) | `003_identity.sql`; tests "profiles are created…", "usernames are unique…", "profiles: public read…" |
| Projects: draft/published visibility, column grants, immutable owner/community/kind, derived tags, FTS, images in own folder, lineage with permission and cycle checks, history, analysis, atomic `save_project` | COMPLETE (verified, PGlite) | `004_projects.sql`; tests "projects…", "images…", "lineage…" |
| Engagement: trigger-maintained votes, private bookmarks, threaded comments (soft delete, edit, mentions, rate limit), accepted answers, polls, task interest, step progress, adoption | COMPLETE (verified, PGlite) | `005_engagement.sql`; tests "votes…", "comments…", "adoption…" |
| Messaging: member-only conversations, de-duplicated direct pairs, block checks, rate limits, notifications | COMPLETE (verified, PGlite) | `006_messaging.sql`; test "messages…" |
| Private inventory and uses; reports with moderator review | COMPLETE (verified, PGlite) | `007_inventory_moderation.sql`; tests "inventory…", "moderation…" |
| Storage policies (own-folder writes, MIME and size limits) and Realtime publication | PARTIAL: policies verified against a stub `storage` schema; real Storage and Realtime services not exercised | `008_storage_realtime.sql`; test "storage…" |
| Feed and search RPCs (Hot, New, Top, Needs help, Most Remade, For You; views, filters, FTS, tags), family, match candidates | COMPLETE (verified, PGlite) | `009_feed_search.sql`; test "feed…" |
| Notification integrity: only triggers create notifications; recipients read, mark read and delete; preferences and thread mutes respected | COMPLETE (verified, PGlite) | tests "notifications cannot be forged…", "preferences and blocks…" |
| Grants audit: RLS on every public table; anon has no write grants; no SECURITY DEFINER function executable by anon | COMPLETE (verified, PGlite) | test "grants…" |
| Server write paths: onboarding profile update, preference update, analysis insert/update | COMPLETE (verified, PGlite at SQL level) | test "server write paths…" |
| SSR clients, `proxy.ts`, `/auth/callback`, `/auth/confirm` | PARTIAL: build passes; safe redirects and fixed error codes verified with curl; a real sign-in round trip is BLOCKED | `lib/supabase/*`, `proxy.ts`, `app/auth/*` |
| Open-redirect protection | COMPLETE (verified) | `lib/redirect.ts`; `/auth/callback?next=//evil.example` → `/login?error=invalid` |
| Auth UI: sign in (show/hide password, forgot, configured OAuth only), sign up (display name, live username check, confirm password, strength rule), check-email screen, forgot/reset, onboarding (username, avatar upload, bio, communities, interests, GitHub; skippable), settings (profile, email change, password change, connect GitHub, sign out everywhere) | PARTIAL: type-checks and builds; not exercised against Supabase Auth (BLOCKED) | `app/auth.tsx`, `app/page.tsx`, `app/style.css` |
| Server data layer: per-page views (feeds, project detail, matches, compare, profile, drafts, collections, inbox, notifications, inventory, impact, materials, workshop, combine, editor sources) and mutations for every existing `/api` action | PARTIAL: type-checks; every table, column, foreign-key embed name and RPC argument it uses was checked against the migrated schema; not run against PostgREST (BLOCKED) | `lib/server/{views,mutations,mapping,api}.ts` |
| `/api` safety in Supabase mode: Origin check, 401 for anonymous writes, readable failures | COMPLETE (verified with curl on a production build) | `app/api/route.ts`, `lib/server/api.ts` |
| Frontend wiring: server counts, avatar images, unread state with "Mark all as read" and "Clear read", Realtime refresh with slow-poll fallback, "Save draft" and "Delete" in the editor, Drafts profile tab and badge, comment edit/delete, onboarding redirect, sign-in redirect for protected pages | PARTIAL: type-checks; demo mode unaffected (integration suite passes); Supabase behaviour not exercised (BLOCKED) | `app/page.tsx`, `app/editor.tsx`, `app/inbox.tsx`, `app/discussion.tsx`, `app/social.tsx`, `app/board.tsx`, `app/project.tsx` |
| GitHub import: private repos refused, token never stored, rate-limit message, archived and last-push info, optional server `GITHUB_TOKEN` | COMPLETE (public import verified by the integration suite) | `app/github.ts` |
| Recommendations: deterministic matcher kept; candidates come from SQL; embeddings used only when stored; no fabricated scores | COMPLETE (matcher unit tests pass) | `app/model.ts`, `009_feed_search.sql` |
| Impact: reported values only (measured vs estimated); unknown weights excluded | COMPLETE (unchanged logic; unit tests pass) | `app/model.ts` |
| Docs: `SUPABASE_SETUP.md`, `.env.example`, `supabase/config.toml`, branded email templates | COMPLETE | `supabase/templates/*.html` |
| Live Supabase project tests (Auth, Storage, Realtime, PostgREST) | BLOCKED | Needs a project and env vars (see below) |

### Verification run (this checkpoint)
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` (now also covers `lib/` and `proxy.ts`) | pass |
| `npm test` | 23/23 pass (after checkpoint 4) |
| `npm run test:db` | 20/20 pass (after checkpoint 4) |
| `npm run build` | pass |
| Demo integration suite (`integration.mjs`, fresh SQLite DB, real Chrome) | pass |
| Supabase-mode production build with an unreachable backend: anonymous write → 401; cross-origin POST → 403; malicious `next` and provider error → `/login?error=<code>`; `/login` renders | pass |

### Known limitations and trade-offs
- Draft images are stored in the public `project-images` bucket under unguessable paths.
- Feed "Load more" uses a growing limit (up to 500), not a cursor.
- Collaboration requests use direct messages, and messages have no attachments.
- Matching considers about 60 SQL-selected candidates per project.
- The impact and materials pages use capped queries (2,000 and 500 rows).
- An adopted maintainer may re-save the creator's existing images; Storage still prevents them from deleting the creator's files.
- Supabase TypeScript types are hand-written (`lib/server/mapping.ts`). Generate them with `supabase gen types` once a project exists.

### Required from the user (not possible here)
1. Create a Supabase project, then set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` (and in Vercel if you choose to deploy).
2. Apply `supabase/migrations/` (`npx supabase db push`).
3. Configure the Auth URLs, email templates and SMTP. Optionally configure GitHub/Google OAuth and list them in `NEXT_PUBLIC_AUTH_PROVIDERS`.
4. Run the manual checklist in `SUPABASE_SETUP.md` §7.

### Checkpoint 1 audit findings (kept for reference)
- Next.js 16.5 App Router. The UI is one client component (`app/page.tsx`), served for every path by a rewrite. All data comes from `POST /api` as a `Data` object.
- Before this work, the only "Supabase" path was a single JSONB row accessed with the service-role key. It had no normalized schema, RLS model, OAuth, recovery, Storage, Realtime or server drafts.
- This machine has no Supabase CLI, Docker or Postgres. SQL is tested with PGlite and `tests/supabase-stubs.sql`.
