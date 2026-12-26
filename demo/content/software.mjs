// Twenty fictional m/software posts. No repository links: these projects do not exist on GitHub.
export const software = [
  {
    key: "reader", user: "hannahbrandt", days: 78.2, votes: 236, photos: [116],
    title: "I revived the lightweight screen reader I learned to code with",
    summary: `Murmur was a small open-source screen reader for Linux that ran well on machines with 1 GB of RAM. Its last release was in 2017. It was also the program that made me want to become a developer, so when a distribution upgrade finally broke it I decided I'd rather fix it than say goodbye.

Where it stands after four months:

The Python 2 to 3 port is done. The speech queue is rewritten, so key echo went from around 180 ms to 35 ms on a 2010 netbook. Interrupting speech works properly, which the old version never managed. Twelve old bug reports are closed, including one that I filed myself in 2015.

What isn't done: browser support is limited to simple pages, and braille output is untested because I only have one display.

The original author replied to my email, gave their blessing and pointed me at two unpublished patches. Always write to the original author.`,
    stack: "Python, Rust, AT-SPI, eSpeak NG", requirements: "Linux, 1 GB RAM, Speaker", skills: "Python, Linux desktop accessibility, braille",
    category: "Accessibility", status: "Revived", license: "GPL-3.0", completion: "70", level: "Advanced",
    tasks: `Test braille output on a display other than a 40-cell Focus
Add table navigation in the browser module
Write a packaging script for Debian`,
    history: "Original development stopped in 2017 after the Python 2 to 3 split. The port is complete and the core reads native applications reliably. Browser support is where I stopped last.",
    reuse: "The speech queue is a separate Rust library with a small C interface. Anything that needs fast, interruptible speech can use it.",
    notes: "Accessibility events arrive out of order when a window closes. The current fix is a 20 ms delay and I'm not proud of it.",
    readme: `# Murmur

A small screen reader for Linux on older computers.

## Status
Native applications: usable daily. Browser: simple pages only. Braille: untested beyond one display.

## Run
1. Install Python 3.10+, eSpeak NG and the AT-SPI bindings
2. python -m murmur --check
3. python -m murmur

Insert+Q quits. Insert+S stops speech.

Original author credited in AUTHORS. Licensed GPL-3.0.`,
    steps: "Install Python 3.10 or later, eSpeak NG and the AT-SPI bindings\nRun the --check command, it speaks each result\nStart with the core profile before enabling the browser module",
  },
  {
    key: "prod", user: "chidinma.dev", days: 29.4, votes: 31, photos: [], topic: true, status: "Discussion", category: "Open Source",
    title: "We put a hackathon project into production. Here's the list of things we had to undo.",
    summary: `Our 36-hour shift-swap app for a care home is now used by 48 real people. Getting there took 11 weeks, and most of it was removing things.

What had to go: the hard-coded admin password (yes), dates stored as strings, an AI feature nobody asked for, three CSS frameworks, and a websocket server doing the job of a page refresh.

What survived: the data model and the one screen we tested with an actual nurse on the Sunday morning.

If you've done this, what did you wish you'd fixed first? We left backups until week nine and I still think about that.`,
    stack: "TypeScript, PostgreSQL, React",
  },
  {
    key: "localai", user: "okonkwo_j", days: 52.3, votes: 157, photos: [117],
    title: "A local AI assistant that's actually usable on a 10-year-old laptop",
    summary: `Most "runs locally" projects assume a recent GPU. My cousin has a 2013 laptop with 8 GB of RAM, so that's my target machine.

The approach is boring on purpose. A 1.5B model quantized to 4-bit, a 2,048 token context, and retrieval over a folder of the user's own documents using plain keyword search first and embeddings only to re-rank the top 30 results. Skipping full embedding search cut indexing time from 50 minutes to 6 for my 800 test documents.

Numbers on the target (i5-3230M, no GPU): 6.8 tokens per second, first token in about 3 seconds, 2.1 GB peak memory.

It's good at "where in these files does it say X". It's bad at arithmetic and long summaries, and the interface says so. I would like help from anyone who has a machine with 4 GB, since I can only simulate that.`,
    stack: "Python, llama.cpp, SQLite", requirements: "Linux, 4 GB RAM", skills: "Python, profiling, low-memory testing",
    category: "Machine Learning", status: "Looking for Contributors", license: "Apache-2.0", completion: "80", level: "Intermediate",
    tasks: `Benchmark on a machine with 4 GB of RAM
Add OCR for scanned PDFs as an optional step
Make indexing resume after the lid is closed`,
    history: "Works on my target laptop. The memory limiter and the citation view are the most recent parts. I paused before OCR because it doubles the install size.",
    reuse: "The keyword-first retrieval step runs without any model and can be dropped into other offline search tools.",
    notes: "Context above 2,048 tokens pushes 8 GB machines into swap.",
    readme: `# Lowlight

Question answering over your own files, on old laptops, offline.

- Peak memory 2.1 GB with the default model
- No telemetry, no network access after setup
- Every answer lists the files it used

Not suitable for medical, legal or financial decisions.`,
    steps: "Create a Python 3.11 environment\nDownload one supported model file\nPoint the indexer at a folder, start with fewer than 100 documents",
  },
  {
    key: "signlite", user: "okonkwo_j", days: 1.25, votes: 17, photos: [118], parents: ["sign"],
    title: "Got the sign recognition model running at 24 fps on a Moto G5",
    change: "Optimized Jun's model for low-end phones: pruned the landmark features, quantized to int8 and exported to TensorFlow Lite.",
    summary: `Jun's model needs a laptop. I wanted to see if it could run on the kind of phone people in my department actually have.

18.4 MB down to 2.1 MB, 9 fps up to 24 fps on a 2017 Moto G5. Accuracy on Jun's held-out signers dropped from 71.3% to 69.8%, which I think is an acceptable trade but that isn't really my call to make.

What did the work:
• Dropped the face landmarks except eyebrows and mouth corners (478 points to 14)
• Replaced the GRU with a small temporal convolution, it quantizes far better
• int8 with 300 calibration clips from all signers. Calibrating on one signer cost 6 points!

Numbers are from one phone, so if you have an old Android please run the benchmark and post the result.`,
    stack: "Python, TensorFlow Lite, MediaPipe, Kotlin", requirements: "Android, Camera, 2 GB RAM", skills: "Android testing, quantization",
    category: "Machine Learning", status: "Work in Progress", license: "MIT", completion: "55", level: "Advanced",
    tasks: `Run the benchmark on phones with 2 GB of RAM
Check accuracy for left-handed signers after quantization`,
    history: "Export and benchmark app work. Camera orientation is wrong on two devices.",
    reuse: "The calibration sampler and the landmark pruning script work with any MediaPipe landmark model.",
    notes: "Left-handed signing lost more accuracy than right-handed after quantization. I don't yet know why.",
  },
  {
    key: "waste", user: "samir_h", days: 48.1, votes: 89, photos: [119],
    title: "Predicting cafeteria leftovers with three years of till receipts",
    summary: `Our university canteen cooks for a guess. I got permission to use three years of anonymous till data and built a forecast of portions per dish for the next day.

Features that mattered: weekday, exam calendar, rain before 11:00 and what was served yesterday (nobody wants pasta twice). Features that didn't: temperature, football, almost everything else I was excited about.

A gradient boosted model beats "same as last Tuesday" by 23% on mean absolute error. In the six-week trial the kitchen's weighed leftovers went down by about 31 kg a week. I'd treat that number carefully because the trial included a holiday week.

The most useful part turned out not to be the model. It's a printed A4 sheet with a range, for example "curry: 85 to 110", which the head cook marks up in pencil. Those pencil notes are now my best training data.`,
    stack: "Python, LightGBM, PostgreSQL, FastAPI", requirements: "Linux, 2 GB RAM", skills: "Python, forecasting, working with kitchens",
    category: "Food", status: "Completed", license: "MIT", completion: "100", level: "Intermediate",
    tasks: "Try it with data from a kitchen that does not use tills",
    history: "Running every weekday at 15:00. The only maintenance so far was a menu rename that split one dish into two.",
    reuse: "The forecast API takes any list of items with daily counts. It isn't specific to canteens.",
    notes: "New dishes have no history. For now I borrow from the most similar dish by hand.",
    readme: `# Tomorrow's Portions

Forecasts how many portions of each dish will sell tomorrow, as a range.

Input: date, item, quantity.
Output: low and high estimate per item, plus a printable sheet.

Compare against the "same weekday last week" baseline before trusting it. The script prints both.`,
    steps: "Export at least one year of daily counts as CSV\nRun the baseline comparison\nPrint the sheet and ask the kitchen to correct it for two weeks",
  },
  {
    key: "abandoned", user: "nettle", days: 36.2, votes: 124, photos: [],
    title: "I built a tool that finds abandoned repos worth saving",
    summary: `Started because I kept beginning projects and then finding a dead one that was 80% there.

You give it a topic. It looks for repositories with no commits in 18+ months and scores them on whether they'd be worth picking up: does it have tests, does it still build, is the license clear, are people still opening issues, did the maintainer say goodbye or just vanish.

The "are people still opening issues" one is the best signal by far. Unanswered issues from this year on a repo from 2019 means somebody still needs it.

Right now it's a CLI that prints a table and burns through the API rate limit in about 40 searches. I need someone who's good at frontend to make the results browsable, and somebody who knows more about licenses than me to check that logic. If there's no license file, it currently says "ask first", which I hope is right.`,
    stack: "TypeScript, Node.js, SQLite, GitHub API", requirements: "Node.js 22", skills: "React or similar, API caching, open-source licensing",
    category: "Developer Tools", status: "Looking for Contributors", license: "MIT", completion: "60", level: "Intermediate",
    tasks: `Design a results page that explains each score
Cache API responses so repeat searches are free
Review the license detection rules`,
    history: "The scoring works and I use it weekly. I stopped at the web interface because every version I made looked like a spreadsheet.",
    reuse: "The scoring module takes plain JSON, so it can rank any list of projects and not only GitHub search results.",
    notes: "Forks with real activity are missed. The original looks dead while a fork is doing fine.",
    readme: `# secondwind

Find unmaintained projects that are worth continuing.

  secondwind search "transit tracker" --idle 18

Scores: builds, tests, license, open demand, handover notes.

Please contact the maintainer before announcing a revival.`,
  },
  {
    key: "budget", user: "ledgerlee", days: 64.3, votes: 27, photos: [120],
    title: "Added shared envelopes to the open-source budgeting app I've used for years",
    summary: `Three of us split a house. The app I use handles one person's envelopes perfectly, and we had been keeping the shared ones in a group chat.

I nearly wrote my own app. Then I counted: the existing one already had imports, recurring payments and seven years of edge cases. Adding shared envelopes took 900 lines. Starting again would have taken me a year and been worse.

It syncs through a file in a shared folder, no server. If two people edit the same envelope the later entry wins and the earlier one is kept in a visible "conflicts" list.

I've offered it upstream. The maintainer wants it split into smaller patches, which is fair.`,
    stack: "TypeScript, SQLite, Electron", requirements: "Linux or Windows, 2 GB RAM", skills: "TypeScript, SQLite",
    category: "Finance", status: "Work in Progress", license: "AGPL-3.0", completion: "85", level: "Intermediate",
    tasks: "Split the change into four reviewable patches\nTest syncing over a slow network drive",
    history: "Feature complete for our house. Now breaking it into patches for the upstream project.",
    reuse: "The file-based sync layer works for any small SQLite app with a handful of users.",
    notes: "Clocks that disagree by more than a minute pick the wrong winner. Looking at logical timestamps.",
  },
  {
    key: "uniext", user: "yuki_t", days: 21.2, votes: 58, photos: [121], parents: ["reader"],
    title: "Browser extension that fixes my university's website for keyboard users",
    change: "Reused the reading-order logic from Hannah's screen reader to repair focus order and headings in a browser extension.",
    summary: `Our course portal has 41 unlabelled buttons on the enrolment page. I reported it in March. It's still 41.

So this extension patches the pages in your own browser: adds the missing labels, puts focus order back in reading order, makes the skip link work and stops the timetable from trapping the Tab key. The logic for working out reading order comes from Hannah's screen reader project, translated from Python to TypeScript.

Fixes live in small rule files, one per site, so adding your university doesn't need any code.

It is a plaster, not a cure. Every fix also exports a short report you can send to the web team. Ours has now fixed 6 of the 41 themselves!`,
    stack: "TypeScript, WebExtensions, CSS", requirements: "Chromium or Firefox", skills: "Accessibility testing, writing rule files",
    category: "Accessibility", status: "Looking for Contributors", license: "GPL-3.0", completion: "65", level: "Beginner",
    tasks: `Write rules for a university portal other than mine
Test with JAWS and VoiceOver
Check the high-contrast option on Windows`,
    history: "Stable on two portals. I test with NVDA and keyboard only, so other screen readers are unknown.",
    reuse: "The rule format and page patcher work on any website whose markup you can't change yourself.",
    notes: "Portals change their markup without notice and rules silently stop matching.",
  },
  {
    key: "toolshare", user: "ledgerlee", days: 6.2, votes: 14, photos: [], topic: true, status: "Help request", category: "Debugging Help",
    title: "Tool-sharing map takes 4 seconds to load. Where is my Postgres query going wrong?",
    summary: `I maintain a small tool-sharing site for our neighbourhood: 212 members, about 1,900 drills, ladders and one cement mixer. The "tools near me" page has gone from fine to 4.1 seconds.

The query filters with ST_DWithin(location::geography, $1, 3000), joins the bookings table to hide anything on loan, then sorts by distance. There's a GiST index on location (it's a geometry column) and EXPLAIN shows a sequential scan anyway. Bookings has about 60,000 rows, mostly old ones.

What should I look at first? I'd rather understand it than throw a cache in front.`,
    stack: "PostgreSQL, PostGIS, Python",
  },
  {
    key: "transit", user: "ana_osm", days: 41.3, votes: 46, photos: [122],
    title: "Our city's bus tracker was abandoned in 2019. It works again.",
    summary: `The old tracker scraped HTML from the bus company's website. The site was redesigned, the scraper died and the student who wrote it had graduated.

Since then the city has published a proper realtime feed (GTFS), so I removed 2,300 lines of scraping and replaced them with 240 lines that read the feed. The original map and stop search were good and they're still there. The first commit in the changelog is still theirs, and they've been in touch to say hello.

New: a "last bus" warning, and stop pages that work without JavaScript for older phones.

Known problem: the feed reports ghost buses, trips that are announced and never run. I flag a bus as doubtful if it hasn't moved for 6 minutes. About 1 in 9 flags is wrong.`,
    stack: "Python, PostgreSQL, Leaflet, GTFS", requirements: "Linux, 1 GB RAM", skills: "Python, transit data, Spanish or Valencian for translations",
    category: "Civic Tech", status: "Revived", license: "MIT", completion: "90", level: "Intermediate",
    tasks: "Improve detection of trips that never run\nAdd the tram feed",
    history: "Live since autumn. The scraper code has been removed and the original interface kept.",
    reuse: "The feed reader works for any city that publishes GTFS realtime. Change two URLs and a bounding box.",
    notes: "Ghost buses. If you know a better signal than 'has not moved', I'm listening.",
    readme: `# Next Bus, again

Realtime bus arrivals from a public GTFS feed.

To use it for another city, set STATIC_FEED, REALTIME_FEED and BBOX.

First version written by students in 2016 to 2019. See CHANGELOG for credits.`,
  },
  {
    key: "carbon", user: "quietfan", days: 0.13, votes: 1, photos: [], topic: true, status: "Question", category: "Technical Questions",
    title: "Carbon tracker for developers: is measuring CI minutes honest or just easy?",
    summary: `I'm building a small tool that estimates the footprint of a dev team's work. Laptops I can measure at the wall. For CI, all I have is minutes and a runner type, so I'd be multiplying by an assumed wattage and a regional grid factor.

My worry: the result looks precise and could be off by a factor of three. Meanwhile keeping a laptop two more years probably outweighs all of it.

Would you show CI at all? As a range? Only as a trend against your own baseline? Interested in how others have handled this without fooling themselves.`,
    stack: "Go, SQLite",
  },
  {
    key: "saas", user: "chidinma.dev", days: 14.2, votes: 108, photos: [123],
    title: "Replacing a $1,900/year volunteer scheduler with something we can own",
    summary: `Three nonprofits I work with each pay about $1,900 a year for volunteer scheduling. They use maybe four screens of it. So we compared notes, found out all three wanted the same four screens, and are building one tool together.

It does shifts, sign-up links without accounts, SMS or email reminders, and a printable rota for the wall. It doesn't do gamification, engagement scores or anything with the word "journey" in it.

One charity has fully moved over (130 volunteers), the second starts next month. Hosting is about $6 a month for all of them.

Honest gaps: recurring shifts across daylight saving changes are wrong twice a year, and I am the only person who can deploy it. The second one worries me more.`,
    stack: "TypeScript, React, PostgreSQL", requirements: "Linux, 1 GB RAM", skills: "DevOps documentation, PostgreSQL, date handling",
    category: "Nonprofit", status: "Looking for Contributors", license: "AGPL-3.0", completion: "75", level: "Intermediate",
    tasks: `Fix recurring shifts across daylight saving changes
Write a deployment guide someone else can follow
Import volunteers from CSV with duplicate detection`,
    history: "In production for one charity since the start of last month. Import and recurring shifts need work before the second one joins.",
    reuse: "The no-account sign-up link flow is a separate package. It's useful anywhere asking people to register is too much.",
    notes: "Bus factor of one. I'd value a co-maintainer over any feature.",
    readme: `# Rota

Volunteer scheduling for small organisations.

Four screens: shifts, sign-up, reminders, printable rota.

Self-host with one container and one Postgres database. Back up the database. Really.`,
    steps: "Create a PostgreSQL 16 database\nSet DATABASE_URL and a mail sender\nRun the migrations and open /setup",
  },
  {
    key: "sign", user: "jun.park", days: 31.4, votes: 92, photos: [124],
    title: "Reviving my unfinished ASL recognition project. Stuck at 71%.",
    summary: `I started this in college and stopped when the numbers wouldn't move. I'm Deaf and I've seen a lot of sign language demos that work for exactly one hearing engineer in front of a white wall. I would like this one not to be that.

Current state: 120 isolated signs, 23 signers, all of whom agreed in writing to how their videos are used. Hand and upper-body landmarks go into a small recurrent network. Tested only on signers the model has never seen: 71.3% top-1, 89% top-5.

Most errors are pairs that differ by movement or facial expression, not handshape. MOTHER and FATHER are fine. SIT and CHAIR are a coin toss, because the difference is a repeated movement and my clips are cut too tightly to show it.

I'm looking for computer vision help on the temporal side, and I would especially like to work with other Deaf developers. This recognises single signs. It does not translate ASL and I won't merge anything that claims it does.`,
    stack: "Python, PyTorch, MediaPipe", requirements: "Linux, Camera, 8 GB RAM", skills: "Computer vision, sequence models, ASL fluency welcome",
    category: "Machine Learning", status: "Looking for Contributors", license: "MIT", completion: "45", level: "Advanced",
    tasks: `Improve accuracy on pairs that differ only by movement
Re-cut clips with half a second of padding
Add an evaluation split by skin tone and lighting`,
    history: "Paused for two years. Restarted by throwing out the old random split, which had the same people in training and test and claimed 94%.",
    reuse: "The signer-independent evaluation script works with any landmark dataset and will probably lower your score. That's the point.",
    notes: "Accuracy is limited by temporal modelling and tight clips. Video data is shared only with the signers' consent.",
  },
  {
    key: "surplus", user: "foodbank_fern", days: 0.46, votes: 4, photos: [125], parents: ["waste"],
    title: "Using Samir's leftovers forecast to route surplus food before it's surplus",
    change: "Connected the portion forecast to a list of nonprofits, so expected surplus is offered the afternoon before instead of at closing time.",
    summary: `I coordinate pickups for a food bank. The usual call comes at 20:30: "we have 40 meals, can you come now?" We usually can't.

Samir's forecast says the afternoon before when a kitchen is likely to have extra. This takes that estimate and offers it to nonprofits that can use it: right food type, fridge space, a driver, within 20 minutes. First to confirm gets it. If the surplus doesn't appear, nobody has cooked around it, because we only ever promise the low end of the range.

I'm not a developer by trade. Samir helped with the API and I built the rest in the evenings. Two kitchens and five nonprofits have been testing it on paper for a week. The first real pickup is Thursday.`,
    stack: "Python, FastAPI, PostgreSQL, React", requirements: "Linux, 2 GB RAM", skills: "React, SMS delivery, food safety knowledge",
    category: "Food", status: "Work in Progress", license: "MIT", completion: "40", level: "Intermediate",
    tasks: `Make the confirmation screen usable on a small phone in a van
Add allergen labels to every offer`,
    history: "Matching works on test data. No live pickups yet.",
    reuse: "The matching rules (type, capacity, distance, time window) are plain settings and could match any perishable donation.",
    notes: "Cold-chain rules differ by county. At the moment a person approves every match.",
  },
  {
    key: "olddash", user: "oldthinkpads", days: 8.4, votes: 24, photos: [126],
    title: "Tiny system dashboard for old machines (9 MB of RAM, one file)",
    summary: `I look after a cart of 30 donated laptops at a school. The usual monitoring tools use more memory than the lessons do.

This is one binary. It serves a single page with disk health, battery wear, temperature and whether updates are pending. 9 MB of memory, no JavaScript framework, readable on a ten-year-old phone. The page for the whole cart refreshes once a minute.

It has already earned its keep: it spotted two disks with climbing reallocated sectors before they failed and a laptop whose fan was full of what I believe is glitter.

I have only 64-bit Intel machines. I need testers with 32-bit x86, ARM boards and anything odd. Post the output of the --probe command, even if it crashes. Especially if it crashes.`,
    stack: "Go, HTML", requirements: "Linux, 256 MB RAM", skills: "Access to unusual or very old hardware",
    category: "Developer Tools", status: "Looking for Contributors", license: "MIT", completion: "70", level: "Beginner",
    tasks: `Test on 32-bit x86 and ARM boards
Read battery wear on machines that report charge instead of energy
Add a one-page printout for the whole cart`,
    history: "Used daily on 30 laptops. Battery wear shows as 0% on some older models, which is a units problem.",
    reuse: "The hardware probe prints plain JSON, so it can feed any other dashboard.",
    notes: "Hardware compatibility is the open question. Temperature sensors are named differently on nearly every model.",
  },
  {
    key: "campus", user: "nettle", days: 88.1, votes: 41, photos: [127],
    title: "Hackathon leftovers: step-free routes across campus. Free to a good home.",
    summary: `Made this at a hackathon last semester and never touched it again. You pick two buildings and it finds a route without stairs, using ramp and lift data that we collected by walking around for five hours with a tape measure.

The routing is honestly good. The frontend is a disaster. There's a file called final_final_map.js. The colour scheme was chosen at 4 am.

The data is the valuable bit: 63 ramps with slopes, 41 lifts, 118 doors with widths. It took a wheelchair user on our team, Sam, about ten minutes to show us that half of the "accessible" entrances on the official map aren't.

I'm graduating soon and I'd love somebody to take it further. Take the data, take the routing, burn the CSS.`,
    stack: "JavaScript, Leaflet, GeoJSON", requirements: "Any modern browser", skills: "Frontend development, maps, accessibility testing",
    category: "Accessibility", status: "Open for Adoption", license: "MIT", completion: "50", level: "Beginner",
    tasks: `Rebuild the interface so it works with a keyboard and screen reader
Show when a lift is out of service
Write down how to survey a new campus`,
    history: "The demo worked, we came third, everybody went to sleep. Routing and data are solid. The interface only works in a wide window with a mouse.",
    reuse: "The survey data and the slope-aware routing function are independent of the interface.",
    notes: "The survey is a snapshot from one weekend. Construction has already closed one ramp.",
    readme: `# RampRoute

Step-free routes between campus buildings.

data/ramps.geojson    slope, width, handrails
data/lifts.geojson    door width, buttons, hours
data/doors.geojson    width, automatic or not

Made in 36 hours. Judge accordingly.`,
  },
  {
    key: "campus-i18n", user: "nadia_k", days: 55.1, votes: 19, photos: [128], parents: ["campus"],
    title: "RampRoute in Arabic, French and Spanish (and what broke right-to-left)",
    change: "Added multilingual support: all text moved to message files, right-to-left layout, and translated route directions.",
    summary: `A third of our international students read Arabic more comfortably than English, so I took Wren's step-free routing app and made it speak four languages.

Moving 74 strings into message files was an afternoon. The directions were the real work. "Turn left at the library, then take the ramp" was built by gluing fragments together, and that falls apart in Arabic, where word order and gender agreement change. Each instruction is now a full sentence with named placeholders.

Right-to-left layout found two bugs that also existed in English: the arrows were images pointing the wrong way after a U-turn, and distances like "120 m" were rendered backwards next to Arabic text.

Checked by two native speakers per language. If you speak something else, a translation is one file of 74 lines.`,
    stack: "JavaScript, Leaflet, ICU MessageFormat", requirements: "Any modern browser", skills: "Translation, right-to-left layout",
    category: "Accessibility", status: "Completed", license: "MIT", completion: "100", level: "Beginner",
    tasks: "Add a language you speak",
    history: "Complete for four languages. Building names stay in English because the signs are in English.",
    reuse: "The sentence templates for walking directions can be used in any routing app.",
    notes: "Screen readers switch voice only if every translated element carries its own lang attribute.",
  },
  {
    key: "campus-offline", user: "ana_osm", days: 34.1, votes: 34, photos: [129], parents: ["campus"],
    title: "RampRoute without a signal: offline maps and routing",
    change: "Implemented offline support: bundled map tiles, routing in the browser and a service worker that updates survey data when there's a connection.",
    summary: `The lift lobby in the engineering building has no reception. That is exactly where you find out that the lift is broken.

This version works with no connection after the first visit. The campus map is one 3.8 MB file, the routing graph is 60 KB and everything runs in the browser. When a connection comes back, only changed survey data is downloaded, usually under 2 KB.

I also moved the ramp and door data to OpenStreetMap tagging where the tags exist, so other maps benefit from the five hours Wren's team spent with a tape measure.

I left the interface almost untouched. It needs somebody who's better at that than I am.`,
    stack: "TypeScript, Leaflet, PWA, OpenStreetMap", requirements: "Any modern browser, 50 MB storage", skills: "Frontend development, service workers",
    category: "Accessibility", status: "Completed", license: "MIT", completion: "90", level: "Intermediate",
    tasks: "Redesign the route screen for phones\nLet people report a broken lift while offline",
    history: "Offline routing is stable. The interface is still the hackathon one with a few labels fixed.",
    reuse: "The offline bundle script accepts any bounding box and routing graph.",
    notes: "Some browsers clear storage after seven days without a visit, so the map can disappear.",
  },
  {
    key: "campus-mobile", user: "yuki_t", days: 0.92, votes: 8, photos: [130], parents: ["campus-offline"],
    title: "RampRoute finally works on a phone, one-handed",
    change: "Built a mobile-friendly interface on top of Ana's offline version: bottom sheet, large targets, list view for screen readers.",
    summary: `Third remake in the chain. Wren did the routing, Ana made it work offline, and I've replaced the interface that both of them apologised for.

One-handed use was the brief, since your other hand might be on a wheel, a cane or a coffee. All controls are in the bottom half of the screen, targets are at least 48 px, and the route is also a plain list, so you never need the map.

Not done: Nadia's translations need merging in, and landscape mode is ugly. Testing with real users starts on Monday.`,
    stack: "TypeScript, React, PWA, Leaflet", requirements: "Any modern browser", skills: "Accessibility testing, React",
    category: "Accessibility", status: "Work in Progress", license: "MIT", completion: "70", level: "Intermediate",
    tasks: `Merge the four languages from Nadia's version
Test with VoiceOver and TalkBack while walking a route`,
    history: "Core flow works on iOS and Android. Languages and landscape are missing.",
    reuse: "The bottom sheet with a matching list view is a standalone component for any map app.",
    notes: "Pinch zoom inside the bottom sheet still scrolls the page on older Safari versions.",
  },
  {
    key: "weather", user: "samir_h", days: 1.7, votes: 12, photos: [131], parents: ["water-esp"], cross: "Yes",
    title: "Skip watering when it's about to rain: a forecast layer for the ESP32 waterer",
    change: "Added weather-based watering predictions. The ESP32 firmware is unchanged; this listens to its MQTT messages and decides when to hold off.",
    summary: `Priya's ESP32 waterer publishes soil moisture over MQTT. I've been running a small service next to it that learns how fast each pot dries out and checks the rain forecast before letting the pump run.

It's a linear model with four inputs: current moisture, temperature, hours of sun and wind. I tried something fancier and it was worse, because two months of data from three pots isn't much.

Compared with the fixed threshold: 29% less water over 19 days, and no pot went below its limit. If the forecast service is unreachable it falls back to Priya's original rule, so the worst case is the version you already have.

Would love data from somebody whose climate isn't Montréal.`,
    stack: "Python, MQTT, SQLite", requirements: "WiFi, Moisture sensor, ESP32", skills: "Python, gardening data",
    category: "Garden", status: "Work in Progress", license: "MIT", completion: "60", level: "Intermediate",
    tasks: "Collect drying data from a hot, dry climate\nAdd a manual override for newly planted pots",
    history: "Running on three pots since last month. Needs data from other climates before I'd recommend it.",
    reuse: "Works with any soil sensor that publishes moisture over MQTT. The firmware does not need to change.",
    notes: "Wind matters more than I expected on a balcony, and forecasts don't know about my balcony.",
  },
];
