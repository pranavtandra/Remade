# Darkroom redesign — progress

Monochrome dark redesign of Remade, matched to `reference.png`. This file is the resume point: read **Next steps** first.

Statuses: DONE · PARTIAL · TODO · BLOCKED.

## Starting state (2026-12-18)

- Branch `main`, last commit `33034f7`. A large earlier redesign and the whole Supabase backend are **uncommitted** (35 changed or new files). None of it was discarded. A tarball of the working tree before this redesign: `/private/tmp/claude-501/s/806098872556/scratchpad/remade-pre-darkroom.tgz` (temporary location).
- Stack: Next 16.5 (app router, but a single client page: every route rewrites to `/`, and `app/page.tsx` switches on the path). React 19, Geist Sans/Mono, lucide-react, React Flow. Data comes from `/api`, either the SQLite/Blob demo (`app/api/route.ts`, `app/board-data.ts`) or Supabase (`lib/server/*`, migrations `003`–`009`).
- Navigation is full page loads (`<a href>`). Feed pagination is `?limit=`.
- Previous look: green brand, warm off-white, pixel-art illustrations, purple software accents, sticky top header, 2 columns.

Baseline checks before any change:

| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` | 23/23 pass |
| `npm run test:db` | 20/20 pass |
| `npm run build` | pass |

## Backend added

- `supabase/migrations/010_discovery.sql`: `trending_topics(p_community, p_limit)`, a SECURITY INVOKER, read-only function returning the top tags of published projects for Today/This week/This month/All time in one call. Non-destructive (`create or replace function` only); no table, policy or RLS change. Covered by a new DB test. **Not yet applied to the hosted Supabase project.**
- `lib/server/views.ts`: board pages also return `trending` (one RPC) and `questions` (two small queries on `projects`: unresolved discussions, unanswered first, then newest; muted/blocked creators skipped). `/topics` is a board page so the directory gets up to 50 tags.
- `app/model.ts`: `BoardMeta.trending`, `BoardMeta.questions`, `Question`, `TREND_RANGES`, and the pure helpers `tagsFor`, `trendingTopics`, `openQuestions` (moved here from `board-data.ts` so the Node test runner can load them).
- `app/board-data.ts`: demo mode fills `trending` and `questions` with those helpers from the real demo data. Nothing is hardcoded.

## Status

| Area | Status | Notes |
|---|---|---|
| Tokens, typography | DONE | `app/style.css` tokens exactly as specified; Geist Sans, Geist Mono for code only. Light theme kept as an option. |
| App shell, independent scrolling | DONE | Only `.feed` scrolls at ≥768px; document never scrolls; position saved per path and restored on Back and after sign-in. |
| Left sidebar, account menu | DONE | `app/shell.tsx`. 224/220/210/200px by width; 76px icon rail ≤1199px; drawer ≤767px. |
| Search header | DONE | Placeholder, Ctrl/Cmd+K and `/`, suggestions with arrow keys. |
| Feed toolbar, list rows, grid | DONE | Hot/New/Top/Needs help, Top range, filters, list/grid saved in `localStorage.feedView`. |
| Trending topics, Needs help | DONE | Real data, range switch without navigation, Reply opens the composer focused. |
| Project page, discussion | DONE | Dedicated page, Back restores feed position, side rail with Creator/relationships/details. |
| Remaining pages | DONE | Inbox, notifications, editor, profile, collections, inventory, lineage, compare, combine, impact, materials, workshop, settings, auth, `/topics`. |
| Responsive | DONE | Checked 1920, 1672, 1536, 1440, 1280, 1024, 768, 390 (and 320–430 in the suite). No horizontal overflow. |
| QA | DONE | See below. |

## Checks run on the final code (2026-12-18)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` | 25/25 pass (2 new: trending topics, open questions) |
| `npm run test:db` | 21/21 pass (1 new: `trending_topics`) |
| `npm run build` | pass |
| `integration.mjs` (Chromium, fresh demo DB) | pass: integration, GitHub import, regression, community workflows |
| `redesign.mjs` (Chromium/Firefox/WebKit, 8 widths, axe in dark and light) | pass on the final run (0 overflow, 0 axe violations). Earlier runs on the same build failed 3 times on timing: once on my own Load more step racing infinite scroll (test fixed), once waiting 5.5s for the lineage graph (normally ready in ~0.8s), once on a WebKit Grid click. Steady-state probes found no layout or hit-testing fault; treat these as flaky and re-run if they recur. |
| axe WCAG 2.2 AA, 19 pages × dark and light | 0 violations (after fixing 2: inbox active-row contrast, compare select label) |

`redesign.mjs` was updated for the new UI: it waits on the top bar instead of the footer, checks that only the feed scrolls and the shell stays put, uses list/grid instead of the old density cycle, and drives the theme through `localStorage`. `integration.mjs` clicks `.newpost` instead of `.create`. Run them with `CHROME=<Chrome for Testing binary> TEST_URL=<server> node …`; the installed Playwright package expects newer browser builds than the cached ones, hence `CHROME`.

Behaviours checked by hand in Playwright (production build, demo DB): upvote and save change state without opening the post and persist after reload; a click anywhere else on a row opens the post; Cmd/Ctrl-click opens a new tab; username → profile; comments → `#discussion`; the in-page Back link and browser Back both restore the exact feed position, including after infinite loading to `?limit=48`; a signed-out upvote goes to sign-in and returns to the same position; menus open with focus on the first item, arrow keys move, Escape closes and returns focus; Copy link shows a toast; New/Top/Needs help reorder the feed; the Top range sets `days=`; the trending range changes without navigation; Needs help Reply focuses the composer; a posted comment persists after reload; the wheel over the sidebar does not scroll anything.

## Known limitations

- Supabase mode was not exercised against a live project (no credentials here). Its code paths are type-checked, and the new SQL is tested in PGlite.
- `/topics` lists the 50 most-used tags in Supabase mode (the `popular_tags` limit); demo mode lists all.
- Demo posts without images show a neutral icon tile instead of a photo, and avatars are initials; the reference's photos are sample content, deliberately not copied.
- Not committed. No push or deploy.

## Next steps

1. Apply `010_discovery.sql` to Supabase (`supabase db push` or the SQL editor), then load a board page signed in and signed out.
2. Review the diff and commit when satisfied.
