# Remade

**Pick up where another maker left off.**

[**Explore Remade**](https://remade-seven.vercel.app/) · [**Watch the demo**](https://youtu.be/W-tDViWE7cs) · [**Open a project family tree**](https://remade-seven.vercel.app/build/dec0de00-3114-89c6-8b9e-3da5d52a1edc/lineage)

![Next.js 16](https://img.shields.io/badge/Next.js-16-171717) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6) ![Supabase](https://img.shields.io/badge/Supabase-176448) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-336791)

Remade connects unfinished software and spare hardware with people who can use them. Describe a build and get suggestions **while you type**, see why each project fits, then adopt it or publish a remake that credits its sources.

**Try it in 30 seconds.** Open the family tree above, scroll to the graph and select the offline map. Follow its branch to the one-handed phone interface. Three generations of work trace back to a single unfinished campus routing demo.

[![RampRoute project lineage in Remade, with branches for offline routing and translation](docs/ramproute.png)](https://remade-seven.vercel.app/build/dec0de00-3114-89c6-8b9e-3da5d52a1edc/lineage)

> RampRoute is fictional. The live site mixes sample posts, marked with a **Sample** badge, with member content. Sample profiles, votes, comments and project outcomes are demonstrations. On the live site you can save and remake samples. Use the [local demo](#getting-started) to vote and comment on them too.

### Contents

[Problem](#the-problem) · [Solution](#the-solution) · [Features](#key-features) · [AI and recommendations](#ai-and-recommendations) · [Architecture](#system-architecture) · [Lineage](#project-lineage-and-remakes) · [Stack](#technology-stack) · [Backend](#database-and-backend) · [Tests](#testing-and-validation) · [Setup](#getting-started) · [Impact](#real-world-impact) · [Roadmap](#limitations-and-future-development) · [Author](#author)

## The problem

A hackathon team spends a weekend mapping step-free routes. The routing works, the interface needs help, and the team graduates. The next group can find the repository but has no easy way to tell which parts work, who can answer questions or whether anyone has already built a mobile version.

That missing context can mean another weekend surveying the same ramps. Hardware has a similar problem. A cracked phone might still have the camera and operating system another project needs, yet sit unused until it becomes electronic waste.

## The solution

Remade makes the handoff part of publishing. Creators describe what works, what they need and what others may reuse. A second maker can find a starting point through shared goals, compatible components or a request for their skills.

A project page keeps the next steps visible alongside the finished work. **Adoption** continues the original project. **Remaking** starts a separate branch. **Combining** credits several sources, even when one is software and another is a physical build.

## Key features

| Goal | What you can do |
| --- | --- |
| Find a starting point | Browse [m/software](https://remade-seven.vercel.app/software) and [m/hardware](https://remade-seven.vercel.app/hardware), search projects and makers, filter the feed, sort by popularity or recency, upvote and bookmark posts in a private Saved collection. |
| Document a handoff | Import a public GitHub repository’s README, languages and activity. Record requirements, outstanding tasks, reuse permissions and progress. Save drafts or publish. |
| Build with available parts | List materials, track inventory quantities and allocate parts to builds. Follow instructions and mark steps complete. |
| Discover related work | See **Projects to explore** in the editor, **Related Projects** on a build and personalized **For you** suggestions on the feed. Each suggestion includes a reason. |
| Work together | Follow maker profiles, express interest in tasks, send direct messages, receive notifications or request adoption of eligible software projects. |
| Ask the community | Start discussions, reply in threads, run polls and mark accepted answers. Mute, block or report where appropriate. |
| Trace reuse | Compare versions, explore an interactive family tree and see what each maker changed. |

## AI and recommendations

Remade uses **classical natural language processing (NLP)** and a content-based ranker written in TypeScript. A new project can receive a match before anyone votes on it. The matcher can distinguish a shared purpose from a shared tool and check concrete constraints such as available RAM. It uses explicit rules and corpus statistics with no neural training or external model call for ranking.

```mermaid
flowchart TD
  A["Draft, project page or home feed"] --> B["Choose source or personal seeds"]
  C["Visible published projects"] --> D["Normalize terms and extract fields"]
  B --> D
  D --> E["Index corpus terms and retrieve candidates"]
  E --> F["Check compatibility and score pairs"]
  D --> G["Home only · interests, skills and inventory"]
  F --> H["Keep strongest qualifying reason per project"]
  G --> H
  H --> I["Sort and remove repeated creators, families and titles"]
  I --> J["Return project, match type and explanation"]
```

### A match you can check

Irrigation is the goal. Does an extra programming language disqualify an otherwise useful build? Here is a run of [the actual ranker](lib/matching/rank.ts) with one draft and one published candidate.

| Field | Draft | Candidate |
| --- | --- | --- |
| Title | Garden irrigation | Garden irrigation |
| Summary | Monitor soil moisture | Monitor soil moisture |
| Stack | Arduino, Python | Arduino, Python, Rust |

The title, description and inferred purpose each score 1. Two of the three technologies overlap. Neither side supplies tags or a category, so the active weights sum to 0.85.

$$
S = \frac{0.10 + 0.30 + 0.25 + 0.20(2/3)}{0.85} \approx 0.92157
$$

**Rank 1 · Similar · Very strong match** (92% rounded). The engine returned “Shared focus on plant irrigation, agriculture, and environmental monitoring.” It also identified **Arduino and Python** as shared technology. The score measures overlap, not a probability of success. The UI shows percentages for Similar results on project pages.

<details>
<summary><strong>From text to a score · tokenization, TF-IDF and field weights</strong></summary>

[Tokenization](lib/matching/text.ts) lowercases and applies Unicode NFKC normalization, preserves technical punctuation in names like C++ and C#, then resolves the longest known alias of up to four words. Context distinguishes computer vision from a résumé when someone writes “CV”. Light suffix stripping, stop-word removal and deduplication reduce noise.

[Extraction](lib/matching/entities.ts) keeps up to 50 title terms and 160 description terms, using at most the first 3,000 README characters. It separates tools from prose, removes repeated title terms from the description and adds adjacent word pairs plus selected triples ending in a recognized name. [Purpose rules](lib/matching/purpose.ts) infer goals from the broader text. [Topic rules](lib/matching/topics.ts) use titles and categories for a separate fallback.

**Binary TF-IDF.** Each field is a set. For term $t$ in field $A$, term frequency is 1 when present and 0 otherwise. The [index](lib/matching/vector.ts) counts the number $df(t)$ of published documents containing the term across their indexed vocabulary. With $N$ documents, the weight is

$$
w_t = b_t \left(1 + \ln\frac{1+N}{1+df(t)}\right), \qquad x_{A,t}=\mathbf{1}_{t\in A}w_t
$$

The phrase multiplier $b_t$ is 1.3 for terms containing a space and 1 otherwise. Rare phrases carry more weight. Repeating a word cannot increase its term frequency.

**Title and description.** For fields $A$ and $B$, let $P$ contain exact matches and accepted one-to-one spelling pairs. A pair has credit $q_{tu}=1$ for equality or $0.78$ for a typo. The matcher considers single insertions, deletions, substitutions and adjacent swaps in lowercase English words of 6–24 letters. It checks at most the first 40 unmatched single terms on the candidate side.

$$
D=\sum_{(t,u)\in P} q_{tu}w_tw_u, \qquad I=\sum_{(t,u)\in P} q_{tu}\min(w_t,w_u)
$$

$$
C=\frac{D}{\lVert x_A\rVert_2\lVert x_B\rVert_2}, \qquad J_w=\frac{I}{\sum_{t\in A}w_t+\sum_{u\in B}w_u-I}
$$

$$
s_{\mathrm{text}}=0.75C+0.25J_w
$$

With exact pairs these are cosine similarity and weighted Jaccard. Cosine rewards alignment in important terms. Jaccard penalizes extra unmatched material. Typo pairs give partial credit in both numerators and in the union calculation.

**Other fields.** Purpose, tags and category use ordinary Jaccard $|A\cap B|/|A\cup B|$. For stack overlap $M$, exact matches count 1, remaining same-family matches 0.45 and other listed relatives 0.30. Each candidate tool can be used once. Similarity uses $M/(|A|+|B|-M)$. Reuse uses $M/|A|$, measuring coverage of the source stack.

| [Weights](lib/matching/config.ts) | Description | Stack | Purpose | Title | Tags | Category |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Similar | 30% | 20% | 25% | 10% | 10% | 5% |
| Build upon | 20% | 40% | 25% | 5% | 10% | 0% |

For fields $F$ populated on both sides, [scoring](lib/matching/similarity.ts) averages field scores $s_f$ with weights $a_f$. Zero active weight gives zero.

$$
S=\min\left(1,\frac{\sum_{f\in F} a_f s_f}{\sum_{f\in F}a_f}\right)
$$

</details>

<details>
<summary><strong>How a result earns its place · ranking, personalization and explanations</strong></summary>

1. **Choose the request.** The [editor](app/recommendations.tsx) waits for two distinct tokens and a 500 ms pause, cancels stale requests and sends draft fields to the server without photos. The [server](lib/server/recommend.ts) requires a signed-in viewer and two extracted terms for draft suggestions. Draft and home requests return up to three results. A published project gets up to five.
2. **Find candidates.** Through 150 documents, the ranker compares the whole corpus. Above that, it takes up to 150 hits by summed IDF of shared indexed terms across seeds. Direct home matches for interests, skills and inventory bypass this shortlist.
3. **Test the evidence.** Generic tool overlap alone is insufficient for Similar. The ranker checks shared narrative, tools and purpose. One distinct shared term or tool caps Similar at 0.69, two at 0.84, three or more at 1. The weighted Build upon path requires remake permission, shared technology and steps, reuse notes, a repository or a README.
4. **Check other routes.** Hardware can match on shared parts. Across communities, the matcher skips pair scoring for projects with recognized RAM or OS conflicts. If at least two software inputs appear in the device’s supply and the candidate allows remakes, it offers the fraction of required inputs covered. A direct parent, child or sibling with shared declared tools and matching narrative or purpose can earn 0.5 plus half the overlap fraction of the smaller declared set, subject to remake permission.
5. **Rank and diversify.** Ordinary offers need 0.58. Strong starts at 0.70 and Very strong at 0.85. Only published project pages allow a Same topic fallback, scored as $0.58(0.01+0.98S)$ using uncapped similarity. The [ranker](lib/matching/rank.ts) keeps the best offer per ID, sorts descending, breaks ties in favor of roots then by ID, and skips repeated creators, normalized titles or family keys (primary parent ID or own ID).
6. **Explain the winner.** [Templates](lib/matching/explain.ts) name up to three shared purposes, otherwise distinctive terms ordered by IDF, otherwise tools. Other routes cite concrete evidence such as inventory, help requests or a shared source.

**For you** uses up to 24 visible seeds drawn from the viewer’s projects, their primary sources, bookmarks and upvotes. Those known projects are excluded from results. Skills come from the viewer’s own listed stack and tools. Saving a project does not claim expertise. Additional offers score the fraction of an interest matched, recognized requested skills covered or required hardware parts available in inventory.

</details>

**Cost and privacy.** The server checks visibility, blocks and mutes, reuses [cached published features](lib/matching/cache.ts) and can reuse an unchanged index. Drafts and personal history stay out of that shared cache. Draft text still travels to Remade’s server. Candidate limits reduce pair comparisons, but hosted requests still page through published metadata.

**Why this approach?** Explicit rules make a recommendation reproducible for a fixed corpus and let makers inspect the evidence. Embeddings could recover paraphrases that share no vocabulary. An LLM could interpret less structured requirements. Either would add inference work and require evaluation, and a hosted model would introduce another data recipient. The current matcher can miss synonyms outside its dictionary or misread ambiguous specifications.

## System architecture

```mermaid
flowchart TB
  subgraph Browser
    UI["React feed, editor, inbox and lineage viewer"]
    SDK["Supabase browser client"]
    UI <--> SDK
  end
  subgraph Next["Next.js App Router"]
    API["POST /api"]
    Session["Proxy and auth routes"]
    Server["Views and mutations"]
    Match["TypeScript recommendation engine"]
    Local["Development demo · SQLite"]
    API --> Server
    API --> Local
    Local --> Match
    Server --> Match
  end
  subgraph Supabase
    Auth["Auth"]
    DB["PostgreSQL with RLS"]
    Files["Storage"]
    Live["Realtime"]
    DB --> Live
  end
  UI <--> API
  SDK <--> Auth
  Session <--> Auth
  Server --> Auth
  Server <--> DB
  Server <--> Files
  Live --> SDK
  API --> GH["Public GitHub import"]
  API --> Vision["Optional inventory photo recognition"]
```

[Next.js rewrites](next.config.mjs) serve the [client shell](app/page.tsx) for application paths. The [API route](app/api/route.ts) dispatches to the configured backend. Both modes use the same matching code. Hosted message and notification inserts trigger client refreshes through Realtime, with polling as a fallback.

## Project lineage and remakes

A remake is a new post with its own creator, a link to the source and a required note about what changed. The editor keeps a remake’s community fixed. Combinations can bring in additional sources across communities. The app requires a published source with permission set to **Allowed** and a license field other than **No remakes**. Check the actual license before reusing code or designs.

The [database](supabase/migrations/004_projects.sql) stores one relationship per child and parent, rejects cycles and preserves those links during edits. Publishing can notify the credited creators. The [interactive graph](app/tree.tsx) groups generations, lets you collapse branches, filter by community, zoom and pan, and preview or compare a selected project.

**One laptop, two branches, two communities.** These shortened titles follow the actual [hardware](demo/content/hardware.mjs) and [software](demo/content/software.mjs) fixtures. Arrows point from source to remake.

```mermaid
flowchart LR
  A["Hardware · EliteBook family NAS"] --> B["Automatic photo backups"]
  B --> C["Lower idle power"]
  A --> D["Local AI on the laptop server"]
  E["Software · Local AI assistant"] --> D
```

The combined laptop server credits both the laptop conversion and the software assistant. That second parent is why Remade stores a graph even though the interface calls it a family tree.

**Adoption follows a different path.** A maker can apply to maintain a software project marked **Open for Adoption**. The creator decides. An accepted maintainer can update the existing documentation while the original creator retains control of visibility, licensing and remake permission.

## Technology stack

<details>
<summary>Libraries and their roles</summary>

| Technology | Role and reason |
| --- | --- |
| Next.js 16, React 19, TypeScript | Serve the app and API together and share typed project fields between the editor and matcher. |
| React Flow | Render multiple parents, selectable nodes and navigable branches. |
| React Markdown and rehype-highlight | Display imported README content and highlight code examples. |
| Supabase JS and SSR, PostgreSQL | Carry sessions across browser and server and enforce access rules close to relational data. |
| Supabase Storage and Realtime | Serve uploaded images and refresh conversations and notifications. |
| Node.js SQLite | Persist an isolated local demonstration without cloud credentials. |
| Zod | Validate structured inputs such as recommendation drafts. |
| Node test runner, PGlite, Playwright, axe-core and Biome | Check ranking logic, database policies, browser workflows, accessibility and selected lint rules. |

</details>

## Database and backend

- **Identity.** [Server requests](lib/server/api.ts) derive the viewer from Supabase Auth claims and load the corresponding profile. Email authentication and optional GitHub or Google sign-in share the profile system. The API checks JSON content type and rejects mismatched hosts when an Origin header is present.
- **Persistence.** [Migrations](supabase/migrations) connect profiles to projects, images, history and lineage. Votes, bookmarks, comments, task interest and adoption requests reference projects. Inventory uses track committed quantities. Conversation membership governs message access.
- **Authorization.** PostgreSQL grants, row-level security (RLS), triggers and database functions enforce rules such as draft visibility and creator-only changes. The app uses a public Supabase key with the caller’s session. Keep privileged keys out of the app.
- **Files.** [Storage policies](supabase/migrations/008_storage_realtime.sql) restrict writes to user folders. Public buckets accept JPEG, PNG and WebP up to 2 MiB for avatars and 5 MiB for project images. Anyone with a public file URL can retrieve it, even if the associated post is a draft.
- **Sample content.** The current [mock overlay](lib/server/mock.ts) adds fictional records to hosted views and suggestions without inserting them into PostgreSQL. Members can save and remake them, and [one migration](supabase/migrations/012_sample_links.sql) stores the link from a member’s project to its sample source. Voting, commenting, following and messaging are switched off for samples. The local demo writes sample records to SQLite instead.

## Testing and validation

Local verification with Node.js 24.22.1. Run commands from the repository root.

| Command | Result | Scope |
| --- | --- | --- |
| `npm test` | 133 + 41 passed | Model and matching cases, server behavior, errors and mock content |
| `npm run test:db` | 37 passed | PostgreSQL policies, lineage, sample remakes, adoption, messaging and consistency in PGlite |
| `npm run test:demo` | 8 passed | Fixture integrity, recommendations, repeatable seeding and cleanup |
| `npm run test:qa` | Passed (63 workflow/model tests, 1 seeded demo test, 4 provider tests and browser checks) | Browser workflows, navigation, accessibility checks and simulated providers |
| `npm run test:e2e` | 14 scenarios passed | Signed-in browser journeys against the real migrations and policies on a throwaway local database |
| `npx tsc --noEmit --incremental false` | Passed | Strict TypeScript checking |
| `npm run lint` | Passed | Biome checks for unreachable code, duplicate object keys and unused imports |
| `npm run build` | Passed | Optimized production build with Supabase settings |

[Matching tests](tests/matching.test.mjs) cover typos, ambiguous “CV”, conflicting devices, rare terms in large corpora, cache invalidation, creator diversity and separation of topic-only results from close matches. These are controlled cases. They do not establish real-world recommendation accuracy.

The [database migration harness](tests/apply-migrations.mjs) uses Supabase stubs and migrations from 003 onward. The public RampRoute page was checked live. Production writes, email delivery, OAuth exchanges and external photo recognition were not verified against live services in this run.

## Getting started

### Run the interactive demo

Install Git and Node.js 24 with npm. From a clean checkout, no credentials are required.

```bash
git clone https://github.com/pranavtandra/Remade.git
cd Remade
npm ci
npm run demo
```

Open [127.0.0.1:3000](http://127.0.0.1:3000), create a local account and search for **RampRoute**. Try saving a project or starting a remake. The [demo CLI](demo/cli.mjs) seeds 40 posts, 25 maker profiles and 286 comments in `demo.sqlite`. It clears the Supabase connection settings for the child server. Use `npm run demo -- --port 3005` if port 3000 is occupied.

Stop the server before running `npm run demo:seed` to refresh the sample or `npm run demo:clean` to remove sample records. For the browser suite, install the test browsers with `npx playwright install chromium firefox webkit`, stop other Next.js dev servers in this checkout and run `npm run test:qa`.

<details>
<summary><strong>Use Supabase for development and production</strong></summary>

1. Create a Supabase project. In its SQL editor, run each complete file in [supabase/migrations](supabase/migrations) once in ascending filename order, **001 through 012**. Include `011_related_state.sql` for consistency after edits and deletions, and `012_sample_links.sql` so members can save and remake samples. The migrations include storage buckets and Realtime publication setup.
2. For a fresh checkout, run `cp .env.example .env.local`. If you already have a local file, edit it in place. Replace the example values below with the project URL and publishable key. Leave demo mode disabled.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
NEXT_PUBLIC_AUTH_PROVIDERS=
ENABLE_DEMO_MODE=false
```

3. In Supabase Auth, set the site URL to `http://localhost:3000` for development. Allow `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm`. Install the corresponding [email templates](supabase/templates) for token verification. For optional OAuth, enable each provider in Supabase, register the Supabase callback with that provider, then list enabled names in `NEXT_PUBLIC_AUTH_PROVIDERS` (for example `github,google`).
4. Run `npm run dev` and open [localhost:3000](http://localhost:3000). Sign up, confirm your email and complete onboarding. The hosted sample overlay needs no database seeding.
5. Optional server-only settings include `GITHUB_TOKEN` for public repository imports and `OPENAI_API_KEY` for [inventory photo recognition](app/identify.ts). Using that feature sends the selected photo to OpenAI. Neither credential is required for recommendations. Keep secrets out of Git and all `NEXT_PUBLIC_*` variables.

**Production.** With a hosted HTTPS Supabase URL and public key configured, run `npm run build`, then `npm start` to test the production server. SQLite demo mode and loopback Supabase URLs are unavailable in production.

To deploy on Vercel, import the repository as a Next.js project. Set the same public configuration at build and runtime for each environment, using separate Supabase projects for preview and production. Omit demo mode. Set the production Auth site URL and allow both auth paths on the deployed origin. Rebuild after changing public variables. Review the `MOCK_POSTS` setting in [next.config.mjs](next.config.mjs) before opening a community to real members. Sample posts and makers carry a “Sample” badge.

</details>

## Real-world impact

The following scenarios illustrate what makers **could** do with Remade. The [sample projects](demo/content) demonstrate workflows. They provide no evidence of user adoption, accessibility outcomes or waste diverted.

| Opportunity | A possible handoff |
| --- | --- |
| Assistive communication | Adapt a donated tablet into a communication board and invite people who use communication aids to test the controls. |
| Accessibility | Extend a step-free campus map with offline routing, translated directions or a one-handed interface. |
| Electronic waste | Reuse a laptop as a home server and document the parts and power measurements so another maker can assess the tradeoff. |
| Open-source maintenance | Adopt an inactive screen reader, document setup and invite contributors to tackle keyboard navigation. |
| Education | Have a class compare an Arduino watering system with its ESP32 and solar descendants, then publish what failed in low light. |
| Abandoned hackathons | Hand off a working route planner with its dataset, known interface problems and specific tasks for the next team. |

## Limitations and future development

- **Language coverage.** English rules miss some paraphrases. Evaluate multilingual and embedding-assisted retrieval against the existing test cases and maker feedback.
- **Scale.** Per-request metadata scans and in-process caches limit growth. Measure latency on larger catalogs before moving retrieval to a persistent index.
- **Trust.** Distinguish creator-reported outcomes from independently verified results. Hardware matches still need a manual compatibility check.

## Author

**Pranav Tandra**<br>
Electrical and Computer Engineering<br>
The Ohio State University
