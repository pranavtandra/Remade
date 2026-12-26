# Remade

Give good ideas a second life. Share unfinished code in m/software, document physical reuse in m/hardware, and combine projects across both communities.

## Local demo

Use Node 24 and npm. Run `npm ci`. To opt into fictional data, leave all Supabase settings empty and run `ENABLE_DEMO_MODE=true npm run dev -- -H 127.0.0.1`. Alternatively set that flag in a local, ignored `.env.local`. Open http://127.0.0.1:3000. Demo mode is off by default. Production builds, including local `npm start`, and Vercel previews require Supabase.

The first API request creates SQLite tables and loads fictional data from app/seed.ts. This includes 25 makers, 33 projects including five cross-community families, locally stored AI-generated photographs, nine single-parent remakes, 35 discussions and example comments and votes. Use test credentials only. Keep this mode on localhost. The guest shortcut creates a fresh local account with a random password. Use email registration for a reusable account.

Stop the server and run `ENABLE_DEMO_MODE=true npm run demo:reset` to archive the local database and reseed on the next visit after restarting. Backups in remade.sqlite.backup-* contain private demo data. Use a fresh browser context to clear local drafts and theme choices.

To show a full, realistic community instead, run `npm run demo`. It uses its own database file. See [demo/README.md](demo/README.md).

## Three-minute cross-community demo

1. Open /software and /hardware, then /build/s0. The classifier is a fictional manual project with a local README, history and tasks. It has no external repository. For a real public import, sign in and use Create → Software Project.
2. Click Matches to see the discarded Android phone. Camera and Android are listed. Runtime compatibility still needs testing. Message its creator or choose Combine.
3. Review both sources at /combine?parents=s0,h0. Choose Hardware, create a combined draft and use the judge shortcut if prompted. Enter AI Recycling Assistant, document what changed and the physical phone's source and purpose. Keep both-community sharing enabled. Use public/23.webp for a demo photo. Only confirm a completed implementation in the fictional demo or when genuinely completed.
4. Open the published project and Lineage. Both communities reference the same ID. /build/c0/lineage, /build/c1/lineage and /build/c2/lineage show existing examples. /impact separates digital activity and completed physical reports.
5. For adoption, publish your own Open for Adoption software and request it from another session. The creator reviews requests on the project. The accepted maintainer can confirm resumed development. This never grants GitHub rights or transfers code ownership.

## Existing material demo

1. Open /discover and enter “Two discarded laptop fans, one old USB cable, scrap wood, cardboard”. Coverage counts matched material names. Verify quantities and suitability yourself.
2. Click Create → Hardware Project and choose Try demo as a new maker. Publish “Reclaimed Laptop Fan Desk Cooler”. Use public/0.webp as a demo upload, list laptop fan, USB cable and wood, document their source and transformation and select a weight basis if known.
3. Compare the temperature-controlled fan with your build. Use Message to share your build with its maker. Seed makers cannot reply. For two-way chat, register a second account in a different browser context.
4. Open /build/11 and choose Remake this build. Explain your substitution and publish. Open the new build and select Lineage. Pan, zoom and click nodes to visit ancestors.
5. Vote, post a Workshop reply, and check /impact. Only completed builds count. Weight totals use one combined creator-reported value per build and separate measured and estimated values. A revision replaces its prior value.

## Architecture

Next.js App Router serves a responsive React client via path rewrites. app/page.tsx handles navigation and community views. app/editor.tsx handles draft storage and image compression. app/tree.tsx renders React Flow. app/api/route.ts validates mutations and filters private events for the signed-in user. app/local.ts stores scrypt credential hashes, HTTP-only cookie sessions and application state in SQLite. app/model.ts implements deterministic token-based weighted similarity, coverage, transaction checks and impact calculations. The inbox polls every two seconds.

## Required hosted configuration

Remade runs on Supabase when `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set. Accounts use Supabase Auth (email and password, optional Google and GitHub). Data lives in a normalized Postgres schema protected by Row Level Security, and images go to Supabase Storage. The app never uses a service-role key. Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md) to create the project, apply `supabase/migrations/`, and configure Auth URLs, email templates and OAuth. Database security tests run without a project: `npm run test:db`. Implementation status is tracked in [BACKEND_PROGRESS.md](BACKEND_PROGRESS.md). The Supabase path has not yet been tested against a live project.

For optional signed-in photo identification set OPENAI_API_KEY and OPENAI_MODEL. Choosing a photo sends it to OpenAI for candidate material names. Check them before saving. Matching runs without AI. For optional structured project analysis, consent after publishing with the same key configured. Set OPENAI_EMBEDDING_MODEL to request vectors as well. The server sends selected descriptive fields only, excluding the README, files and images. Embedding similarity supplements keyword matching when both projects have vectors. Match weights and simple RAM and OS conflict checks are in app/model.ts. Scores are suggestions, never verified compatibility.

GitHub import uses the public REST API. A read-only token is optional for a single request and is not saved. Only public repositories are supported. Imported metadata and license labels are unverified. No repository code runs. The README preview is truncated and contributor counts are limited to one page.

Existing SQLite records are upgraded on first access by app/communities.ts. Original IDs and events are retained. The same account, project and event records support both feeds. The first parent remains in parent, additional IDs are in extra. The route handler validates parent references and editor permissions. Supabase uses normalized tables without the fictional seed.

## Verification

Run `npm test`, `npx tsc --noEmit`, `npm run lint` (targeted Biome rules) and `npm run build`. With the app running locally, install Chromium with `npx playwright install chromium` or set CHROME to a compatible executable. Run `node smoke.mjs` to inspect desktop and phone widths and `node integration.mjs` for account, access control, publishing, messaging and lineage checks. Integration tests write demo data and assume a fresh seed. Start a second instance with ENABLE_DEMO_MODE=true REMADE_LOCAL_DB=/tmp/remade-test-unique.sqlite npm run dev -- -p 3018 -H 127.0.0.1 and run TEST_URL=http://127.0.0.1:3018 node integration.mjs. Use a new file for each run. The test requests public octocat/Hello-World metadata.

## Limitations

This is a local hackathon prototype. The Supabase backend needs live verification, token refresh, rate limiting, upload hardening, normalized storage, authorization review and load testing before public use. Public feed data and inline images are fetched together. In demo mode, drafts live in browser storage. Supabase mode adds server drafts, Storage, Realtime, OAuth and password recovery. There is no database vector index, private GitHub import or automated moderation. Hardware metadata is grouped per build. Task interest, activity histories, contribution counts, profile fields and impact metrics are simplified. Licenses and physical implementation claims require human verification. Public deployment needs additional work on storage, auditing and access controls.

## Deployment and verification

Set the public URL and publishable key in each environment before building. See [Supabase setup](SUPABASE_SETUP.md). The old Vercel Blob adapter is retired. Existing Blob objects and SQLite files are untouched and are not migrated. The app ignores Blob tokens for database selection.

`npm test` includes backend selection and API error tests using mocked authentication and database transport. `npm run test:db` exercises migrations in local PGlite. Neither command verifies a hosted project.
