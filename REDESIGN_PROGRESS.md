# Remade redesign — progress tracker

Source of truth for resuming the UI/UX redesign. Statuses: COMPLETE · PARTIAL · NOT STARTED · BROKEN · BLOCKED.
Statuses are based on running the app (production build, Playwright screenshots at 320–1920px, axe), not on the presence of files.

## Checkpoint log

### Checkpoint 1 — audit (2026-12-18)

Repository state at the start of this continuation: branch `main`, last commit `a16469b`. The redesign is uncommitted. Modified: `app/{api/route.ts,community.tsx,editor.tsx,layout.tsx,model.ts,page.tsx,style.css,tree.tsx}`, `integration.mjs`, `package*.json`. New: `app/{art,board,board-data,discussion,inbox,social}.tsx|ts`, `app/icon.svg`, `public/mark.svg`, `redesign.mjs` (cross-browser visual/a11y QA script).

Baseline checks (before any change in this session):

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | pass |
| Lint | `npm run lint` (targeted Biome rules) | pass |
| Unit | `npm test` | 10/10 pass |
| Build | `npm run build` | pass |
| Integration | `CHROME=<chromium> TEST_URL=<fresh server> node integration.mjs` | pass on a fresh DB |
| Redesign QA | `TEST_URL=<fresh server> node redesign.mjs` | Chromium, Firefox, WebKit: no horizontal overflow at 320–1920px. Axe: light 0 violations; dark 1 (`color-contrast` on `.hardware.community`, 2.03:1) |

Notes: a stale server from an earlier session was already listening on port 3018, which made integration look broken. Always start the test server on a free port with a fresh `REMADE_LOCAL_DB`. `redesign.mjs` now reads `TEST_URL`.

Estimated completion at checkpoint 1: **~68%** overall.
Phase 1 Foundation ~90% · Phase 2 Main experience ~85% · Phase 3 Community interaction ~60% · Phase 4 Differentiating features ~50% · Phase 5 Quality ~55%.

## Requirement checklist (updated at each checkpoint)

See the section table at the bottom for current status. The *Next task* line is always the exact place to resume.

## Section status (checkpoint 1 — before implementation)

| # | Section | Status | Evidence / files | Remaining |
|---|---|---|---|---|
| 1 | Product identity | COMPLETE | Two communities, environmental purpose kept (`/impact`, reuse fields) | — |
| 2 | Design direction | PARTIAL | Feed is content-first, no gradients/glass. Detail page is cluttered | Detail page hierarchy |
| 3 | Color system | PARTIAL | Tokens in `app/style.css :root`/`body.dark` match spec | Dark `.hardware` contrast fails axe; lineage nodes use hard-coded light colors |
| 4 | Typography | COMPLETE | Geist Sans/Mono via `geist` in `layout.tsx`; 30px wordmark, 22px titles, 12px mono tags | — |
| 5 | Branding & illustrations | COMPLETE | `public/mark.svg`, `app/icon.svg` (favicon), loading uses mark; `app/art.tsx` pixel PC/terminal/phone/keyboard/server, photos take priority | — |
| 6 | Global layout | COMPLETE | `.columns` 1fr + 305px, width 1124px, no left sidebar | — |
| 7 | Global header | COMPLETE | Logo, search, New post, messages, saved, notifications, avatar; `/` shortcut, recent searches, suggestions, clear, arrow keys | — |
| 8 | Community navigation | COMPLETE | `/`, `/software`, `/hardware` URLs; underline active state; sort preserved across tabs | — |
| 9 | Sorting & filtering | COMPLETE | Hot (decay), New (strict date), Top + period, Needs help; filters dialog; server-side in `board-data.ts` | — |
| 10 | Feed cards | COMPLETE | `Post` in `board.tsx`: metadata row, title, clamp + Read more, tags, thumb 154px, toolbar | — |
| 11 | Density modes | PARTIAL | Standard/compact/gallery persisted in localStorage | Compact row: overflow menu floats mid-row |
| 12 | Right sidebar | PARTIAL | Home: challenge, popular tags with counts, resources. Software: trending tech, adoption | Software contributors/repos, hardware devices/inventory, detail sidebar is full cards |
| 13 | Project detail | BROKEN | `page.tsx` build view | Mobile tab labels overlap; discussion hidden behind tabs; action row has ~12 controls; info is flat text; no creator follow in header |
| 14 | Threaded comments | PARTIAL | `discussion.tsx`: thread lines, collapse, depth cap + Continue thread, markdown, code copy, accepted answer, sorts, new-reply banner | Edited indicator (no comment editing exists); mobile depth 2 |
| 15 | Comment composer | COMPLETE | Expands on focus, toolbar, preview, Replying to @user, cancel keeps text, localStorage drafts survive reload/auth/network | Image attachments not supported by comment model (documented) |
| 16 | New post | PARTIAL | `editor.tsx`: community/type selectors, GitHub import, progressive `<details>`, drafts, preview, reorder, progress, reminder, matches after publish | Publish confirmation; validation messages use `alert()` |
| 17 | Voting | COMPLETE | `Reaction` with aria-pressed, 170ms pop, busy guard, server toggles one vote per user, persists (verified in `redesign.mjs`) | Hidden-count experiment intentionally not enabled |
| 18 | Remakes & lineage | PARTIAL | Remake panel dialog in `board.tsx`; React Flow lineage with filter, collapse, compare | “Remade from X by @creator” + change block on detail; node theming/dark; selected highlight |
| 19 | Matching | PARTIAL | `model.ts match()` preserved; `Explanation` shows shared items and “Suggested, unverified” | Compact MatchCard; score secondary |
| 20 | Messaging | PARTIAL | `inbox.tsx` two-panel, mobile list/thread switch, context card, mute/block/report | Active conversation missing from list; header lacks profile/project actions; composer layout |
| 21 | Search | COMPLETE | Grouped suggestions (Projects, Makers, Tags, Discussions, Materials, Repositories), results reuse feed, chips + reset, empty recovery | — |
| 22 | Mobile | PARTIAL | Header, search row, tabs, cards verified 320–430px | Detail page tabs overlap (see 13) |
| 23 | Accessibility | PARTIAL | Labels, aria-pressed/expanded, focus ring, dialogs with Escape, reduced motion | Dark contrast; detail tabs not exposed as pressed |
| 24 | Moderation | COMPLETE | Overflow: copy link, save, edit (owner), mute, block, report with categories; hidden-content reveal | — |
| 25 | Notifications | PARTIAL | Grouped upvotes, mark all read, preferences, mute discussion | Visual polish, unread styling |
| 26 | Loading/empty/error | PARTIAL | Pixel empty states, error banner with retry | Skeleton does not match card dimensions |
| 27 | Performance | PARTIAL | Server-side feed slicing (12 + Load more), lazy images, dynamic Tree/Discussion, scroll restore, debounced search | Offset (not cursor) pagination; CWV not yet measured |
| 28 | Component architecture | PARTIAL | `social.tsx`, `board.tsx`, `discussion.tsx`, `inbox.tsx`, `art.tsx` extracted | Detail page still inline in `page.tsx` |
| 29 | Preserve functionality | COMPLETE | Integration suite passes: auth, publishing, messaging privacy, adoption, combine, lineage, GitHub import, inventory | — |
| 30 | Implementation order | — | Tracking only | — |
| 31 | Visual review | PARTIAL | `redesign.mjs` screenshots | Re-run after changes |
| 32 | Final standard | PARTIAL | — | Depends on above |

Not applicable or blocked: Supabase realtime (repository has none; messaging polls), live Supabase/Vercel verification (needs credentials), OpenAI identification/analysis (needs `OPENAI_API_KEY`).

### Checkpoint 2 — implementation and verification (2026-12-18)

Changes in this session:

- **New `app/project.tsx`** (ProjectDetail, MatchCard, Matches, Facts). Replaces the inline detail view and the `matches()`/`info()` helpers in `page.tsx`. The header has back, community, creator, time, Follow and overflow. The title, status/license/category line and a “Remade from / Combined from X by @creator” block with the change note come next, then the gallery with thumbnails and before/after. The single toolbar holds Upvote, Reply, Remakes panel, Combine, Share, Message and Save, with Remake/Adoption beneath it. Software and hardware sections are collapsible `<details>` (spec §13 lists). Lineage loads lazily in place. **Discussion is always visible.** Sidebar: remake relationships, project details, compact match cards with a secondary score.
- **`app/inbox.tsx`**: the active conversation is always listed, with avatars, previews, timestamps and unread dots. The header has back (mobile), profile link and an Options row (mute/block/report). Context card shows “Discussing: …”. Composer: Cmd/Ctrl+Enter, attach project, inline send error that keeps the text, pixel empty state. Notifications get avatars, “X and N others”, unread dot, per-discussion mute and a pixel empty state.
- **`app/tree.tsx`**: nodes are themed by CSS variables (purple software, green hardware, split top border for combined). Selected node outline, current node tint, filter buttons, legend, node preview that keeps graph position, pannable/zoomable minimap. Readable in dark mode.
- **`app/board.tsx` / `board-data.ts`**: Software sidebar adds Contributors needed and Popular repositories (with See all). Hardware adds Frequently repurposed and a What can I make? block with the inventory shortcut. The index payload carries `repo`, `original` and non-inline thumbnails.
- **`app/editor.tsx`**: the seven `alert()` calls became an inline `role="alert"` message. A failed publish keeps the draft and explains why. Community expectations sit near Publish.
- **`app/page.tsx`**: theme menu offers Match system / Light / Dark (a manual choice persists, otherwise it follows the OS). Publish confirmation panel sits above matches. The compare page uses Facts and pixel thumbnails. Dead code removed.
- **`app/social.tsx`**: `Avatar` export; avatar initials hidden from link names.
- **`app/style.css`**: detail, match, messaging, lineage, notification, skeleton and form-message styles. Mobile dialogs render as bottom sheets with 44px options. Card-shaped shimmer loading skeleton. Contrast fixes.
- **`redesign.mjs`** reads `TEST_URL` and waits 400ms after a theme switch so axe does not measure mid-transition colors.

Verification (all actually executed on a fresh DB, production build):

| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass |
| `npm test` | 10/10 pass |
| `npm run build` | pass |
| `integration.mjs` | pass (accounts, privacy, publish with photo, remake, lineage, adoption, combine, GitHub import) |
| `redesign.mjs` | Chromium/Firefox/WebKit: no overflow at 320, 375, 390, 430, 768, 1024, 1440, 1920. Axe home light 0 / dark 0. Vote persists after reload. Reply draft persists after reload |
| Axe (WCAG 2.0/2.1/2.2 A+AA) on `/build/s0`, `/build/1`, `/messages/liv`, `/new`, `/notifications`, `/search`, `/build/c0/lineage`, light and dark | 0 violations after fixes (fixed: lineage link target size, muted text on active thread) |
| Keyboard-only journey | Tab order header → tabs → sort → cards. Enter opens a post, Space votes, reply posts, Escape closes dialog, back returns to feed |
| Lab web vitals (local prod build, Chromium, unthrottled) | LCP 64–76 ms, CLS 0 on `/` 1440 & 390 and `/build/1`. Vote click → pressed 56–68 ms. **These are local lab numbers, not field p75.** |

Estimated completion at checkpoint 2: **~88%** overall.
Phase 1 ~95% · Phase 2 ~93% · Phase 3 ~88% · Phase 4 ~85% · Phase 5 ~82%.

### Section status changes since checkpoint 1

| # | Now | Note |
|---|---|---|
| 2 | COMPLETE | Detail page hierarchy fixed |
| 3 | COMPLETE | Dark contrast fixed and verified with axe; lineage themed |
| 11 | COMPLETE | Compact overflow tightened |
| 12 | COMPLETE | Software/hardware/detail sidebars per spec. Recommended makers on Home intentionally omitted: no follow-graph recommendation data exists |
| 13 | COMPLETE | `app/project.tsx` |
| 16 | PARTIAL | Inline errors done. No separate pre-publish confirmation step; the post-publish “Build published” panel with matches serves as confirmation |
| 18 | COMPLETE | Remade-from block, themed graph, zoom/fit (React Flow Controls), compare from node preview |
| 19 | COMPLETE | MatchCard; “suggested, unverified” vs “shared project signals”; explanations only from real fields |
| 20 | COMPLETE | Polling (8s) preserved; no realtime transport exists in this repo |
| 22 | COMPLETE | Detail page fixed; bottom-sheet dialogs |
| 23 | COMPLETE (measured) | 0 axe violations on audited pages; keyboard journey verified. Screen reader not manually tested |
| 25 | COMPLETE | Recommendation notifications are not generated by the backend, so a separate toggle is not needed |
| 26 | COMPLETE | Card-shaped skeletons, pixel empty states, inline errors keep input |
| 27 | PARTIAL | Measured lab vitals only. Pagination is offset-based (`limit`), not cursor. Upvote re-renders from a full state refresh |
| 28 | COMPLETE | Detail page extracted; remaining views in `page.tsx` are small |

### Checkpoint 3 — review fixes (2026-12-18)

A two-pass code review (bugs/security and code quality) found no security regressions. These correctness bugs are fixed:

- New post from m/software started with hardware defaults (Completed, Attribution, Home). `page.tsx` now derives the draft community from `/create/<c>` or `?community=<c>`.
- Discussions could be saved with category “Home”/“Developer Tools”. `editor.tsx` normalises on publish and when switching post type.
- The lineage “Compare with” label named the current project instead of the selected node.
- A non-numeric `?limit=` emptied the feed (`board-data.ts`).
- Notification preferences matched words in the notice text, and several types could not be turned off. `notice()` in `app/api/route.ts` now takes an explicit `NoticeType` (`noticeTypes` in `model.ts`, whose keys match old stored preferences). The settings list covers all ten types.
- “Mark all as read” deleted notifications. It is now “Clear all” with a confirmation, and the misleading per-item unread dot is gone. **Real read state is still not implemented.**
- “Mute conversation” muted the person everywhere. It now silences only `/messages/<user>`.
- The matches empty state told viewers of other people's projects to add details.
- Accessibility: the unread dot has `role="img"`. Search is a proper combobox/listbox with `aria-activedescendant`. The report `prompt()` became an inline form. Theme is applied before first paint (no dark flash), and the theme listener is cleaned up.

Integration has new regression checks for New post defaults, preference matching and conversation mute. All suites were re-run and pass: tsc, lint, unit 10/10, build, integration, redesign.mjs in three browsers, axe 0 violations on 14 page/theme combinations, keyboard journey.

### Checkpoint 4 — code-quality cleanup and second review (2026-12-18)

Every open item from the first review is done, plus the findings from a second review of the bug fixes.

- **Feed tables** (`board-data.ts`): `SORTS`, `VIEWS`/`VIEW_OPTIONS`, `PERIODS`, `FILTER_FIELDS`, `HIDDEN_PARAMS` drive both the server ranking and the feed UI. `boardData` returns typed `BoardMeta`/`IndexItem` (in `model.ts`), which removes the casts and the model↔board-data type cycle.
- **Model helpers**: `lineage()`, `rankMatches()`, `tally()`, `lines()`, `link()`, `messageHref()`, `conversationRef()`, `threadKey()`. The project page, feed lineage panel, matches and discussion use them instead of inline copies. Match cards receive their computed match instead of recomputing it.
- **Draft rules**: `draftDefaults()`, `postTypes()`, `postType()`, `topicCategories`, `projectStatuses`. This one rule sets new-post defaults, community switches and post-type switches. It fixes "Repository/Material showcase" saving an invisible status (they are now discussions). It also fixes custom categories leaking into discussions. "Ask the community" from an m/software feed now opens a software draft. The submit-time category patch is gone.
- **Notifications**: notices store their `type`. The inbox groups by it, and the server rejects unknown preference keys. `migrate()` backfills types on old notices and renames the old `sent a message` preference to `message`, non-destructively. `migrate()` runs on every load for all three storage adapters (fixed in checkpoint 5; before that it only ran for Supabase).
- **One `Avatar`**: the header and profile now use the same colours as the feed. **Shared `Moderation` controls** (mute/block/report, one `reportReasons` list) serve the options dialog and the inbox. Mute conversation no longer combines a changing label with `aria-pressed`.
- **`theme.ts`**: one implementation for the pre-paint script, the settings select and system changes, guarded against blocked storage. **`client.ts`**: `api()`/`copy()`.
- **Search**: `useId` ids, `role="group"` suggestion groups, and no dangling `aria-activedescendant` on an empty list.
- **CSS**: removed the `!important` overrides on threads and notices by fixing the base rule. Only the reduced-motion rule keeps one. The report form stays on one line with a "Report reason…" placeholder. The separate media-query blocks were deliberately not merged, because merging changes cascade order.
- **Tests**: 4 new unit tests (14 total). The integration regressions now check category defaults, the showcase type and reply-preference suppression by stored type. They reject unknown preference keys and drive the real "Mute conversation" button. They also check that other notices from that person still arrive, and they restore what they change.

Re-run after the cleanup, all passing: tsc, lint, unit 14/14, build, integration, redesign.mjs in three browsers, axe 0 violations on 14 page/theme combinations, keyboard journey, theme-before-paint and combobox checks.

Still open: drafts saved in localStorage before these fixes can still override the new defaults until published or cleared (dev/testers only). Notifications still have no real read state ("Clear all" deletes).

### Checkpoint 5 — post-deploy review fixes (2026-12-18)

A review of the deployed cleanup found these regressions. All are fixed:

- `migrate()` only ran for Supabase, so local and Vercel Blob data never got notice types or the preference rename. It now runs, idempotently, on every load for all three adapters. It also merges old per-comment thread silences into one per-thread switch.
- `?sort=__proto__` or `?show=__proto__` crashed the feed request with a 500. Sort and view lookups now use own keys only.
- Changing post type reset the license, which could also change remake permission, and forgot an ordinary project status. `draftDefaults` now keeps the author's license and status.
- Switching community turned "Looking for Contributors" between a project and a discussion. `switchCommunity()` keeps the post's kind.
- Editing old seed discussions showed values that were not the stored ones. `normalizeDraft()` brings status and category into line when the editor opens. A published post keeps its kind on type change.

- Follow-up (checkpoint 5b): retyping a published software discussion to "Looking for Contributors" replaced its category with "Developer Tools". The type-change rule moved from the editor into `retype()` in `model.ts`, with one `kindLocked()` check and `typesFor()` list shared by the editor; it keeps the post's kind and category and ignores types of the other kind. Selects now show a saved value that is no longer listed, so what you see is what is saved. Opening the editor no longer resets an unlisted project status.

Same-community "Combine" on match cards was left as is (cross-community only) pending a product decision.

Tests: 22 unit after the follow-ups, plus an integration check for the inherited-name feed parameters. The full suite was re-run and passes.

## Known limitations and blockers

- **Comment editing / edited indicator (§14)**: the event model has no comment edit; not added to avoid a data-model change. Comment image attachments are also unsupported.
- **Cursor pagination & partial re-render (§27)**: still `limit`-based pagination. Every mutation reloads app state (one request), which re-renders the feed.
- **Field Core Web Vitals (§27)**: need real-user monitoring on a deployment. `web-vitals` is installed but not wired to a collector.
- **Hidden vote counts experiment (§17)**: not enabled, as the spec requires approval.
- **BLOCKED on credentials**: live Supabase verification, realtime messaging, OpenAI photo identification/analysis, Vercel Blob hosted mode.
- **Cross-browser**: Chromium, Firefox and WebKit via Playwright. Real Safari/iOS devices not tested.
- Test servers: a stale process may hold port 3018. Use a free port and a fresh `REMADE_LOCAL_DB`.

## Next task

1. Add comment editing with an “edited” indicator (new `edit` event kind validated in `app/api/route.ts`).
2. Switch the feed to cursor pagination (`after=<date,id>`) in `board-data.ts`.
3. Wire `web-vitals` to a reporting endpoint once deployed.
