# Matching in Remade

The project editor, home feed and Related Projects use a JSON POST to the existing /api route. The recommend field takes a draft object, "home", or a published project ID. The server returns up to three draft or home suggestions and five related projects. Project links in the editor open another tab. The home list is independent of feed pagination and sorting.

The matcher runs in the Next.js server process. It needs no additional environment variables, dependencies, migrations, inference provider or scheduled job. The previous project analysis prompt and both paid project analysis routes have been disabled. Photo identification and explicit GitHub imports are separate existing tools.

## Ranking

The default provider uses binary term frequency to cap repetitions. IDF is 1 + ln((1 + document count) / (1 + document frequency)). Phrases get a 1.3 multiplier. Text similarity is 75% cosine and 25% weighted Jaccard, with partial credit for a single edit or adjacent transposition on long words. A word can match only once. Tags derived from stack or category are excluded from the independent tag score.

The similarity score is the weighted mean over nonempty field pairs.

| Field | Similar | Build upon |
| --- | ---: | ---: |
| Description | 30% | 20% |
| Stack and components | 20% | 40% |
| Purpose | 25% | 25% |
| Title | 10% | 5% |
| Tags | 10% | 10% |
| Category | 5% | 0% |

Stack uses a soft Jaccard, with exact aliases worth 1, family relationships 0.45 and related technologies 0.30 before normalization. Reuse uses directional coverage of the source stack. Purpose, category and tags use Jaccard. A sparse match with one shared signal tops out at 69%, two at 84%. A lone language is insufficient. Scores are descriptive similarity, never probabilities. The compare page retains its separate legacy requirements comparison.

A reuse recommendation requires permission. Matching at least two explicit device requirements can qualify via requirement coverage after OS and memory checks. A documented remake relationship with shared content and tools can qualify via an equal blend of lineage and declared tool overlap. Collaboration uses coverage of recognized requested skills by the viewer's published stacks and tools. Required skills on someone else's project are never attributed to the viewer. Component suggestions use overlap relative to the smaller parts list, or coverage of a project's parts by available inventory. Selected interests use direct term coverage. These rankings compete for one slot per project and are not displayed as similarity percentages.

A published project's page also lists "Same topic" suggestions: projects that share a topic in their title or an equal category, even when their descriptions have little wording in common. Passing mentions in the text do not count, and neither do catch-all categories or the editor's default ones. These always rank below every other suggestion and show no percentage. Drafts and the home feed do not use them. Pairs ruled out by the OS or memory checks are not suggested by topic either. The rules are in lib/matching/topics.ts, separate from the purpose rules, so changing them never affects the scores above.

## Tuning and evaluation

Edit lib/matching/config.ts for field weights, result thresholds and the detailed candidate limit. In lib/matching/dictionary.ts add a pipe-separated string with the canonical spelling first for an alias. Add technologies to tech or hardware for entity extraction. Use families or related for partial credit. Multiword aliases support up to four words. Edit lib/matching/purpose.ts for domain rules, and lib/matching/topics.ts for Same topic words and catch-all categories. An alternative SimilarityProvider can be passed to rank without changing retrieval or the UI.

Run npm test for unit and API coverage. Run TUNE=1 node tests/matching.test.mjs for calibration only, then node tests/matching.test.mjs for all sets. Set SHOW=1 for individual ranked results. Run npm run test:db for database policies and npm run test:qa for the disposable SQLite browser suite.

Each synthetic query has one labeled relevant candidate. Precision@5 counts missing slots as misses, so the maximum there is 20%. Recall@5 divides retrieved labeled items by all labeled items. MRR uses the first labeled item, and top-one accuracy counts queries with a relevant first result. Timings include ranking and index lookup or construction on preprocessed documents, excluding network, database I/O, initial extraction and editor debounce. The demo evaluation labels other projects in the same storage, irrigation or campus routing family as relevant. It is a development check, since explicit lineage is also a reuse signal. Labels are incomplete outside those families. The separate short held-out examples are easier than real descriptions.

## Operating limits

Supabase uses the viewer's session to page through published IDs and versions on each request. A cold process fetches full public rows in batches of 60. Updates, deletions and visibility changes are reflected on the next request. The cache is per process, and the inverted index is rebuilt when the visible document snapshot changes. The server still has linear metadata traffic and memory use. For large installations, persist versioned term postings and document frequencies with equivalent RLS checks. Only the top 150 candidates by shared IDF mass get detailed pairwise scoring above that corpus size, so projects that share only a topic can be missed there. Home uses up to 24 project seeds, 100 votes, 100 saves and 500 inventory records. SQLite retains its preexisting demo data loading behavior.

The dictionary and purpose rules are English-oriented. The matcher reads up to 3,000 README characters, caps the combined description at 160 distinct tokens, and can miss indirect paraphrases or misinterpret negation. A component name does not verify quantity, wiring or compatibility. The current profile has interests and no dedicated skills field. No project popularity enters scoring.

## Local evaluation snapshot

Measured with Node 24.22.1 via node tests/matching.test.mjs. The community set pairs each of five seeded software projects with its corresponding hardware and combined implementation. Only the synthetic held-out set was reserved from initial calibration.

| Set | Queries | Candidates in corpus | P@5 | R@5 | MRR | Top-one accuracy | Mean ranking time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Tuning | 30 | 60 | 20.0% | 100% | 0.983 | 96.7% | 0.353 ms |
| Held out | 10 | 20 | 20.0% | 100% | 1.000 | 100% | 0.048 ms |
| Community | 5 | 33 | 36.0% | 90% | 1.000 | 100% | 0.642 ms |
| Demo | 12 | 34 | 33.3% | 55.6% | 1.000 | 100% | 2.172 ms |

Initial tuning retrieved 30 labeled results in 39 suggestions. Moving five points of weight from stack to purpose, raising the cutoff from 55% to 58% and tightening the shared evidence checks retained 30 in 34. On the demo corpus, 20 of 32 returned items were labeled relevant. The other 12 are mostly topic suggestions from outside the labeled families, which the labels do not cover. The system missed 16 of 36 labeled connections, including alternatives suppressed by the one-per-family rule.

## Changed files

- Engine in lib/matching/ includes cache.ts, config.ts, dictionary.ts, entities.ts, explain.ts, purpose.ts, rank.ts, similarity.ts, text.ts, topics.ts and vector.ts.
- Server changes include app/api/route.ts, lib/server/api.ts, lib/server/mutations.ts, lib/server/recommend.ts and lib/server/views.ts.
- Interface changes include app/board.tsx, app/editor.tsx, app/page.tsx, app/project.tsx, app/recommendations.tsx and app/style.css.
- Tests and scripts include package.json, tests/backend.test.mjs, tests/matching-data.mjs, tests/matching.test.mjs, tests/qa-navigation.mjs, tests/qa-projects.mjs and tests/qa-social.mjs. The social QA selectors follow the current profile menus and empty state.
- This guide is MATCHING.md.
