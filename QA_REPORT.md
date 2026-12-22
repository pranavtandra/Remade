# Remade QA report

**Local verdict** — Two consecutive full passes succeeded. 48 defect groups fixed and verified in the listed environments (5 P0, 12 P1, 24 P2, 7 P3). 80 feature groups and 270 source control sites inventoried. Each pass ran 140 named tests and 223 interaction scenarios, plus visual and accessibility checks. Hosted readiness is unverified. Migration 011 remains local.

## Scope and safety

Initial working tree clean. Node 24.22.1, Next 16.5.3, Playwright and the installed Next client and route-handler guides. Baseline production build, targeted Biome lint (41 files), TypeScript, 25 model tests, 14 backend/error tests and 21 database tests passed. No baseline browser pass assumed. After installing the matching Playwright engines, the original integration flow also passed, including a public read of octocat/Hello-World.

All application writes ran on loopback with fresh temporary SQLite demo files and disposable browser contexts, or in PGlite with fixture identities. Existing SQLite files, credentials and hosted data were left alone. A separate local Next instance tested the Supabase browser SDK against intercepted requests to a reserved .invalid origin. No hosted migration, push, deployment, real sign-in, email or AI call. The production build uses the repository's normal environment. Compilation does not prove hosted connectivity.

## Inventory and checklist

80 feature groups counted as 8 rows of 10 capabilities. This is an inventory of existing behavior, including alternate backend modes. It is not a pass count. [The source inventory](QA_CONTROLS.md) lists all 270 app-owned JSX control sites by file, line and component, including alternate branches. There are 114 anchors, 89 buttons, 34 inputs (including hidden ones), 12 selects, 7 textareas, 13 summaries and one clickable scrim. Each repeated template counts once. React Flow's generated controls, native dialog backdrops, shortcuts and every data-dependent instance are additional interactions, not additional JSX sites.

| Area | Ten feature groups |
|---|---|
| Identity | Registration, credential login, demo shortcut, GitHub login, Google login, email confirmation, recovery request, password reset, onboarding, sign out |
| Shell | Logo/home, primary nav, account menu, secondary destinations, mobile drawer, themes, keyboard shortcuts, search autocomplete, recent searches, back/forward navigation |
| Discovery | Community feeds, join, mute, rank, time window, field filters, list/grid view, pagination, trending topics/directory, needs-help questions |
| Editor | Create, local autosave, private server drafts, edit, delete, type/community switch, photo management, GitHub import, preview, publish |
| Project | Detail/facts, image gallery, before/after, README/download, step completion, comparison, remaking, combining, lineage graph, match recommendations |
| Community | Workshop, voting, saving, follow, sharing/copy, reports, mute/block creator, polls, task interest, adoption |
| Communication | Markdown comments, nested replies, edit reply, delete reply, sorting/collapse, accepted solution, messages, project attachment/proposal, notification groups, notification settings |
| Personal and reuse | Public profiles, profile editing/avatar, account settings, collections, material directory, inventory/use, manual coverage, photo identification, project analysis, reuse impact |

- [x] Route and component discovery. Next serves the root layout, icon and page, with a wildcard rewrite to the client router. Shell, search, menus, toasts, dialogs, avatars and common reactions wrap Board, Post, Project, Matches, Discussion, Tree, Editor, CombinePage, Inbox, Notifications, account forms and the remaining page-level views. The invalid-path view is client-rendered and can have HTTP status 200.
- [x] Route families inspected. Feed routes are /, /software, /hardware, /explore, /search, /topics. Content uses /build/:id, /workshop, /workshop/:id, /workshop/create, edit and remake suffixes, /build/:id/lineage, /new, /create, /create/:community, /matches/:id, /compare/:id and /combine. Personal and reuse routes are /profile, /profile/:name, /collections, /messages, /messages/:name, /notifications, /settings, /inventory, /discover, /materials, /materials/:name, /impact. Account routes are /login, /signup, /onboarding, /forgot-password and /reset-password. The last two require Supabase mode.
- [x] GET /auth/callback and /auth/confirm share session exchange/OTP logic. Proxy updates Supabase sessions. POST /api handles path and board views, suggest, replyCount, login/signup/logout, profile, publish/draft/delete, editComment/deleteComment, read/clear, adopt/decision/resume, github, identify, analyze and event. Event kinds are join, mute, quiet, block, silence, preference, follow, vote, save, message, comment, accepted, interest, poll, report, inventory, use, done and bio. The SDK also calls Auth, username availability, Storage and Realtime.
- [x] Data stores inspected. Demo has state, accounts and sessions. Hosted tables cover profiles, communities, memberships and mutes, follows, blocks, preferences, muted threads, moderators, notifications, projects, relationships, images, history, analysis, votes, bookmarks, comments, poll votes, task interest, step progress, adoption requests, conversations, members, messages, inventory items and uses, reports and Storage objects. Migrations 001–002 represent the old state store. PGlite applies 003–011 including actual grants, policies and triggers with fixture Auth and Storage schemas.
- [x] Permission levels exercised. Anonymous visitor, unconfirmed profile UI, authenticated maker, other maker, owner, applicant, adopted maintainer, conversation member/outsider and moderator. SQL setup uses an administrator for fixtures. Behavioral assertions run under the relevant roles. No auth or RLS bypasses added.

## Test design and evidence

- [x] Real browser, demo and network tests. Chromium ran the deep workflows, screenshots, DOM/geometry, keyboard, touch emulation, reduced motion, clipboard, focus, back/forward, storage, console, page exceptions, network and API assertions. Integration used real HTTP and checked public GitHub import. Tests use independent sessions, multiple pages in one session and repeat API reads for persistence and privacy.
- [x] Model. A state consists of account, location and history, community, ranking, time, filters, density, scroll depth, overlay, draft, selected project, vote/save/follow flags, conversation and pending action. Each action must keep identity, counts, visible controls and stored state consistent. Four vote/save states are exercised through refresh. Three seeds (17, 8401, 72931) run 28 transitions each, checking browser and persisted state after every action. The logs record each sequence.
- [x] Three-way and pairwise coverage. Exhaustive 3 scopes × 6 sorts × 9 show options = 162 demo HTTP sequences, including all pairs within those dimensions. Five Top periods and all 16 field filters are checked separately. Synthetic model checks include an empty dataset, 801 items, fractional/negative/large limits and the existing 500-item cap. These checks do not assert arbitrary combinations of all fields or production-scale load.
- [x] Failure injection. Slow responses, offline mode, HTTP 503, a simulated transport timeout, cookies cleared during a session, simultaneous controls, stale account, duplicate submit, bad local JSON, unavailable parent, malformed images, duplicate choices, invalid URLs, whitespace, Unicode and long input. Manual material fallback and mocked recognition retry. GitHub import also has mocked delayed and failed responses.
- [x] Visual review. Screenshots sampled for the compact and desktop feeds, both themes, grid, detail, editor, lineage, discussions, inbox, search, combine, notifications and topics. Automated matrix uses Chromium, Firefox and WebKit at 320×568, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1280×720, 1440×900, 1920×1080 and 2560×1440. Thirteen routes per viewport cover home, both communities, two details, new software, remake, lineage, a conversation, search, combine, notifications and topics. Smoke tests add material discovery, workshop, impact and compare. Reflow at 200% is simulated with 640×360 CSS pixels for a 1280×720 viewport. Browser chrome zoom and physical devices were not directly driven.
- [x] Mocked coverage. SDK provider handoffs, delayed availability, signup and recovery requests, invalid login, callback codes and email OTP responses, hosted profile and avatar state, private drafts and deletion UI, comment edits/deletion, notification groups, view and mutation transport. These are distinct from live provider outcomes. PGlite independently exercises database behavior.
- [x] Two consecutive full runs passed, followed by diff and log review. See limitations below.

## Defect register

Grouped by root cause. The final column identifies the regression evidence, not a claim of hosted operation. N = navigation, P = projects, S = social, R = randomized model, A = axe, V = responsive/visual, I = integration, B = mocked backend/SDK, O = intercepted browser auth, D = PGlite. S and P rows explicitly marked fixture use an intercepted application response. Further defensive changes are listed separately.

### P0 — privacy, data loss or crashes

| ID | Reproduction | Cause and repair | Verification |
|---|---|---|---|
| 01 | Put malformed JSON under the current creation draft key, then open /create. | Unguarded parse took down the editor. Validate shape and recover into a clean form. | P |
| 02 | Put invalid JSON under reply:member:post, then reload the discussion. | Reply initialization threw. Read, write and remove drafts defensively. | S |
| 03 | Fill software and repo details, switch to a poll and publish. Inspect the saved fields. | Hidden inputs were serialized. Build the new post from fields relevant to its final type. | P |
| 04 | Search while signed in, sign out, then focus empty search on the same browser. | A shared recent list exposed prior queries. Scope search and draft keys by identity. | S |
| 05 | Leave a form in one tab, change the authenticated account in another, then submit the stale form. | The form could mutate the new account. Compare expected and verified identity before writing, refresh open tabs on session changes. | N + B |

### P1 — broken core workflows

| ID | Reproduction | Cause and repair | Verification |
|---|---|---|---|
| 06 | Open another user's edit URL or edit/remake a missing post. | Generic creation fallback accepted missing or unauthorized targets. Validate target, owner/maintainer and remake permission before opening. | N + P |
| 07 | Hit Copy code inside a reply preview. | A button inside the form defaulted to submit and posted the reply. Use a non-submit button. | S |
| 08 | Press Ctrl+Enter twice while a message request is delayed, then type a new draft. | The shortcut ignored busy state and completion cleared newer text. Guard form and shortcut, clear only submitted text. | S |
| 09 | Fill a conversation until it overflows, then scroll to the earliest message. | End-aligned flex overflow trapped old messages. Use auto margin, follow new messages only when appropriate. | S |
| 10 | View a combined project's lineage after one parent becomes unavailable. | Layout waited forever for a missing ancestor. Topologically order the visible subset. | P fixture |
| 11 | Type during a delayed GitHub import. | The old draft snapshot replaced concurrent edits. Merge only still-unchanged fields, lock conflicting controls and clear the one-use token. | P fixture |
| 12 | Open an edit without typing, update the same record elsewhere and reload the editor. | Initial render wrote stale local data over the latest server version. Save only changed drafts. | P |
| 13 | Submit a hosted profile with its current provider avatar, or replace an avatar and fail the profile write. | Foreign URLs were rejected even when unchanged and the old file was removed too early. Retain trusted existing URLs, preview locally, remove only owned old files after a successful update. | B + S fixture |
| 14 | Enter a taken username, delay its lookup, enter a free one, then let the old response finish. | A stale result blocked registration. Abort obsolete availability requests and ignore their results. | O |
| 15 | Open an accepted answer and have its creator delete it. | A deleted comment remained the solution. The migration reopens the question, keeps replies, and the client omits invalid acceptance/vote actions. | D + S fixture |
| 16 | Save and engage with another user's project, then have the owner delete it. | Project-linked notification and mute rows could outlive the post. Clean those links in the delete trigger. | D |
| 17 | Consume inventory, then reduce its original quantity below total use. | Only insertion of uses checked the balance. Guard quantity reductions as well. | D |

### P2 — state, validation and consistency

| ID | Reproduction | Cause and repair | Verification |
|---|---|---|---|
| 18 | Delay vote, save before it returns and compare the screen with stored events. | Whole-page replies arrived out of order. Serialize snapshots and coalesce pending repeats. | N + R |
| 19 | Open a project twice, vote in one tab, then press the still-unselected vote in the other. | Inverting current state undid the first vote. Send intended selection and use idempotent writes for vote, save and follow. | N + B |
| 20 | As a guest, directly open settings, inbox, collections or a creation route. | Only hosted mode enforced route redirects consistently. Use the same guard and return path in both modes. | N + S |
| 21 | Follow Needs Help → Reply while signed out and use the demo shortcut. | Demo redirect validation discarded the fragment. Use the shared same-origin destination helper. | N |
| 22 | Select Top → Today, open filters and switch to New. | Hidden days field kept restricting results. Clear it for other sorts and validate periods on both servers. | N + B |
| 23 | Scroll to Load more, fail that request, inspect URL and retry. | Depth was committed even after a failed fetch. Restore the previous URL on failure. | N |
| 24 | Submit demo interactions for missing records, mismatched reply parents, invalid attachments or self messages. | Several events lacked reference checks. Validate user, project and parent before storing. | N |
| 25 | Submit blank materials or an empty, fractional, negative or oversized quantity, then record the same use twice. | UI did not reflect valid quantities or prior deductions. Disable invalid submissions, filter eligible builds and remove spent actions. | N + I |
| 26 | Publish a GitHub link with dot-only path components or an incomplete HTTPS demo link. | Import, editor and API rules disagreed. Share repo parsing and validate HTTPS URLs. | P + B + model |
| 27 | Publish duplicate poll options, or vote on whitespace-padded options. | Inconsistent splitting caused duplicate keys and rejected selections. Normalize lines, enforce unique choices and respect DB length limits. | P + N + B |
| 28 | Remove an option, then re-add it after votes exist. | Obsolete votes could reappear. Reconcile poll votes when editing. | D |
| 29 | Check an instruction as another maker and replace that step. | Progress was keyed only by index. Invalidate changed steps, preserve unchanged ones. | D |
| 30 | Change software details and remove one task. | Analysis and task interests remained stale. Invalidate descriptive analysis and removed task interests selectively. | D |
| 31 | Rename a maker with old message links and muted threads. | Links were keyed by handle. Update actor links and move thread mutes on rename. | D |
| 32 | Apply for adoption with whitespace only. | Length tests counted spaces. Trim and require substantive text, including required form values. | D + P valid flow |
| 33 | Submit competing applications, accept one and check the rest. | Other requests were stranded pending. Close competing requests when a maintainer is assigned. | D |
| 34 | Load parent and child in the same ranked feed with an unpublished relative. | Overlapping relationship queries inflated metrics and included drafts. De-duplicate edges and require published endpoints. | B |
| 35 | Load a relative also used in matching, with non-string analysis values. | Partial cards shadowed full detail and malformed values reached rendering. Load full matches first and retain text analysis only. | B |
| 36 | Open a hosted conversation with an unread message notice. | View state predated read receipts. Update the returned events in the same response. | B |
| 37 | Open a grouped upvote notification with mixed read states. | Only one member of the group was marked. Update the unread IDs together and scope to recipient. | S fixture + B |
| 38 | Open own profile with saved cards or a community feed and inspect SDK requests. | Reactions were loaded twice and unused featured sections queried. Load once and omit unused calls. | B |
| 39 | Follow a nested comment hash below the initial three levels. | Target fell outside the rendered branch. Resolve its ancestor branch before displaying the thread. | S fixture |
| 40 | Save a private draft and open Drafts. | Public card controls offered actions unavailable on unpublished data. Link to edit, retain owner edit/delete, restrict public actions until published. | S fixture + D visibility |
| 41 | Fail material recognition, then select the same photo again. | File value and pending state prevented reliable retry. Reset input, bound work, handle failure and restore manual entry. | N fixture |

### P3 — layout and input

| ID | Reproduction | Cause and repair | Verification |
|---|---|---|---|
| 42 | At 320px choose Top. | Period and action controls left only 44px for ranking tabs. Wrap the toolbar at small widths. | N + V |
| 43 | Open the drawer, Shift+Tab twice, then open a nested menu and press Escape. | Focus reached obscured content and Escape could dismiss both layers. Make the background inert, wrap focus, handle resize and restore focus. | N |
| 44 | Open a post menu after scrolling its trigger into view, resize or close the report modal. | Delayed scroll events closed menus, resize passed a window instead of a Node, and modal focus was lost. Compare anchor position, guard target and restore focus. | P + S |
| 45 | Open /combine or tab through /impact. | Unlabelled select and non-focusable scrolling region. Add a name and keyboard focus. | A |
| 46 | Open a project or workshop at 320px and check Share, Message and Combine. | Hiding label spans removed accessible names. Name controls independently of the responsive text. | A |
| 47 | Open /impact at 390px. | Statistic panels used horizontal card layout and extended to 432px. Stack their text. | V + N |
| 48 | At 320px open a long search, a 200-character unbroken title and 6,000-character summary, then compare or combine. | Min-content sizing produced widths over 49,000px. Allow unbroken text to wrap. | N fixture |

Additional changes reviewed with adjacent tests include strict demo handle validation, same-site account redirects, safer non-JSON API handling, compare fallback without duplicate keys, profile tab persistence, independent heading IDs, material links, storage access guards and maintainer terms. These are not extra counted defects. Regression tests also caught test-harness issues such as using a Playwright single-page context for a second tab. Harness corrections are excluded from application defect totals.

## Final regression

The first combined run caught an impact overflow. After fixing it, expanding mobile accessibility checks and adding a hosted draft fixture, both final passes used fresh demo files. Counts exclude failed attempts, one-off probes and interim reruns.

| Check | Final run 1 | Final run 2 |
|---|---:|---:|
| Model and URL unit tests | 26/26 | 26/26 |
| Mocked backend, auth callback and error tests | 27/27 | 27/27 |
| Postgres policies and consistency in PGlite | 30/30 | 30/30 |
| Navigation, projects, social and model suites | 53/53 | 53/53 |
| Browser SDK with intercepted provider responses | 4/4 | 4/4 |
| Legacy integration including public GitHub import | Pass | Pass |
| Smoke route/width checks | 22/22 | 22/22 |
| Three-engine route/viewport matrix | 390/390 | 390/390 |
| Chromium axe scans including mobile, light and dark | 50 clean | 50 clean |
| Targeted lint, TypeScript and production build | Pass | Pass |

**Counting.** 140 named Node tests per run, 280 executions across the final pair. Standalone scripts are listed separately. The 223 scenarios per run comprise 13 navigation, 14 project, 18 social and 4 provider workflows, 3 random browser sessions, the integration journey, 3 browser-specific interaction sequences, 162 feed combinations and 5 period cases. This excludes pure diagnostic tests, synthetic boundary loops, static route loads and individual actions within sequences. Scenarios are nested within tests and should not be added to the test count. The 50 scans are 24 states at each of two sizes plus two theme scans. Axe used WCAG 2 A, AA and 2.1 AA tags. There was no manual screen-reader certification or screenshot pixel comparison.

Supplementary checks included Chromium visual scale 2, the skip link moving focus to main, React Flow zoom in/out, fit and interactivity controls, and a one-off mocked OpenAI analysis/embedding and identification probe checking README/photo exclusion from text analysis and failed-provider fallback. Public GitHub returned Hello-World on both runs. Production hosting was not exercised.

### Remaining risks and release decision

**Ready for continued local demo testing. Hold production sign-off.** No remaining failing application assertions in the automated scope. The following limits remain.

- Development server logs intermittently showed aborted connections (ECONNRESET), including uncaughtException entries during rapid navigation. The server continued serving requests, with no corresponding 500 response, browser exception or observed data inconsistency. The available stack only reported ignored frames. The cause was not isolated to application code. This remains an unresolved diagnostic, excluded from the 48 verified fixes.
- No dedicated hosted test project was identified. The existing local public Supabase settings were not treated as authorization to mutate an unknown remote database. Docker and the Supabase CLI were unavailable. The migration has only been exercised in PGlite. Validate 011 on a disposable Supabase project before any production rollout, including existing rows and managed service behavior.
- Real provider consent, email delivery, cross-device verification, recovery completion, session rotation, identity linking, account email/password changes, global sign-out, actual Storage uploads and Realtime delivery remain unverified. SDK interception, local cookies, policy tests and mocked hosted screens cover portions of those paths. No paid OpenAI calls, real private repositories, large-scale load or prolonged memory soak were attempted.
- The inventory includes conditional controls and repeated templates. No claim is made that every possible state, each outbound destination, every individual rendering of a control or every assistive technology was exercised. Deep workflow coverage is concentrated in Chromium. Demo drafts remain local to the originating device and editor path. Hosted drafts are separate. Existing bounded queries and the 500-item feed cap remain.

## Rerun

Use Node 24 from the repository root. Install dependencies with npm ci if needed. Stop another local Next dev instance in this checkout before the isolated runner starts. Production build requires standard public Supabase settings. The runner uses temporary ports and files, removes its temporary SQLite database on normal teardown, and prints the temporary screenshot and server log directory. It reads public GitHub metadata. No hosted keys are needed for the demo runner.

```sh
npx playwright install chromium firefox webkit
npm test
npm run test:db
npm run lint
npx tsc --noEmit
npm run test:qa
npm run build
git diff --check
```

## Files changed

- Client and demo — app/api/route.ts, app/auth.tsx, app/board-data.ts, app/board.tsx, app/community.tsx, app/discussion.tsx, app/editor.tsx, app/github.ts, app/identify.ts, app/inbox.tsx, app/local.ts, app/model.ts, app/page.tsx, app/project.tsx, app/shell.tsx, app/social.tsx, app/style.css, app/tree.tsx.
- Hosted backend — lib/server/api.ts, lib/server/mutations.ts, lib/server/views.ts, supabase/migrations/011_related_state.sql.
- Runner and tests — package.json, integration.mjs, redesign.mjs, smoke.mjs, tests.mjs, tests/backend.test.mjs, tests/db.test.mjs, tests/qa-a11y.mjs, tests/qa-model.mjs, tests/qa-navigation.mjs, tests/qa-projects.mjs, tests/qa-providers.mjs, tests/qa-social.mjs, tests/run-qa.mjs.
- Documentation — QA_REPORT.md and QA_CONTROLS.md.

Final diff review and whitespace check completed. Generated Next type paths returned to their initial values after production builds. No changes to installed dependencies, versioned environment files or existing demo databases.
