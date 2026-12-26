// Fictional community members for the demo environment. None of them is a real person.
// Fields: display name, public bio, location, interests, communities they joined.
const both = ["software", "hardware"];
export const people = {
  tomasz_wrk: ["Tomasz Wierzbicki", "Sysadmin. My closet hums and my partner has stopped asking about it.", "Gdańsk", ["Home servers", "Linux", "Backups"], both],
  "priya.builds": ["Priya Raman", "Firmware engineer, mostly ESP32 and nRF. I grow chillies on a balcony and over-instrument them.", "Bengaluru", ["ESP32", "Low power", "Sensors"], both],
  lowrezlou: ["Lou Ferrante", "If it has a VGA port I probably own two. Retro computing, local-first software, bad puns.", "Buffalo, NY", ["Retro computing", "Local AI", "Linux"], both],
  mkovacs: ["Márta Kovács", "Mechanical engineer (packaging machines). Building arms and grippers at home from printer scrap.", "Győr", ["CAD", "Robotics", "3D printing"], ["hardware"]],
  dee_solders: ["Deandra Whitfield", "Volunteer at a monthly repair café. Bring me your broken screens.", "Baltimore", ["Repair", "Displays", "Batteries"], ["hardware"]],
  okonkwo_j: ["Jide Okonkwo", "MSc student. Interested in models that run on the hardware people already have.", "Lagos", ["Quantization", "Edge ML", "Python"], ["software"]],
  hannahbrandt: ["Hannah Brandt", "Accessibility engineer and full-time screen reader user. I file long bug reports.", "Leipzig", ["Screen readers", "WCAG", "Rust"], ["software"]],
  "rafa.mp4": ["Rafael Monteiro", "skateboards, rc cars, things with too many amps", "Porto", ["RC", "Motor control", "Skateboards"], ["hardware"]],
  greenhouse_gil: ["Gil Arden", "Coordinator at a 40-plot community garden. Learned Arduino at 58.", "Bristol", ["Gardening", "Composting", "Arduino"], ["hardware"]],
  yuki_t: ["Yuki Tanabe", "Frontend dev. Small screens, old tablets, large tap targets.", "Osaka", ["React", "PWAs", "Design systems"], both],
  samir_h: ["Samir Haddad", "Backend and data. Postgres for everything until proven otherwise.", "Montréal", ["PostgreSQL", "Forecasting", "APIs"], ["software"]],
  nettle: ["Wren Castillo", "CS undergrad. Four hackathons, one finished project.", "Tucson", ["Hackathons", "TypeScript", "Accessibility"], both],
  oldthinkpads: ["Pete Lindqvist", "I refurbish donated laptops for a secondary school. 212 so far.", "Umeå", ["Refurbishing", "Linux", "Schools"], both],
  ana_osm: ["Ana Belén Ruiz", "Maps, buses and open data. Contributes to OpenStreetMap on lunch breaks.", "Valencia", ["GIS", "GTFS", "Civic tech"], ["software"]],
  "chidinma.dev": ["Chidinma Eze", "Full-stack developer. I mostly build for nonprofits that can't pay per seat.", "Leeds", ["TypeScript", "Nonprofits", "Self-hosting"], ["software"]],
  bennyhex: ["Ben Hexter", "Keyboards. Just keyboards.", "Portland, OR", ["Mechanical keyboards", "QMK", "Soldering"], ["hardware"]],
  clara_slp: ["Clara Novak", "Speech-language pathologist who learned to solder out of frustration with $7,000 devices.", "Brno", ["AAC", "Accessibility", "Tablets"], both],
  quietfan: ["Dmitri Vale", "Chasing the last watt. Owner of three power meters.", "Tallinn", ["Power measurement", "Home servers", "Efficiency"], both],
  "marisol.q": ["Marisol Quispe", "Environmental science, particulate matter, cheap sensors and how they lie to you.", "Arequipa", ["Air quality", "Calibration", "Open data"], ["hardware"]],
  theo_cnc: ["Theo Baptiste", "Machinist, 14 years. Happy to talk backlash with anyone.", "Lyon", ["Machining", "Motion control", "Fixturing"], ["hardware"]],
  "jun.park": ["Jun Park", "Deaf software engineer. ASL first, Python second.", "Seattle", ["Sign language", "Computer vision", "Datasets"], ["software"]],
  kaiwen_l: ["Kaiwen Liu", "Run a high-school robotics club on a budget of roughly nothing.", "Tainan", ["Robotics", "Teaching", "Salvage"], ["hardware"]],
  foodbank_fern: ["Fern Adeyemi", "Logistics at a regional food bank. Spreadsheet survivor.", "Milwaukee", ["Food rescue", "Logistics", "No-code"], ["software"]],
  ledgerlee: ["Lee Sandoval", "Budgeting nerd, tool library treasurer, reluctant database person.", "Albuquerque", ["Personal finance", "SQLite", "Tool libraries"], both],
  nadia_k: ["Nadia Khalil", "Translator turned developer. Arabic, French, English, and strong feelings about string concatenation.", "Marseille", ["i18n", "RTL layout", "Accessibility"], ["software"]],
};

/** Accounts that exist only so demo upvotes are ordinary one-per-account votes. Named so nobody mistakes them for people. */
export const VOTERS = 470;
export const voterName = (i) => "demo-voter-" + String(i + 1).padStart(3, "0");

/** follower → followees */
export const follows = {
  tomasz_wrk: ["quietfan", "lowrezlou", "oldthinkpads"], "priya.builds": ["greenhouse_gil", "marisol.q", "quietfan", "theo_cnc"],
  lowrezlou: ["tomasz_wrk", "okonkwo_j", "bennyhex", "dee_solders"], mkovacs: ["theo_cnc", "kaiwen_l"],
  dee_solders: ["clara_slp", "priya.builds", "oldthinkpads"], okonkwo_j: ["jun.park", "lowrezlou", "samir_h"],
  hannahbrandt: ["clara_slp", "yuki_t", "nadia_k", "nettle"], "rafa.mp4": ["kaiwen_l", "dee_solders", "mkovacs"],
  greenhouse_gil: ["priya.builds", "marisol.q"], yuki_t: ["hannahbrandt", "clara_slp", "nettle"],
  samir_h: ["foodbank_fern", "ana_osm", "chidinma.dev"], nettle: ["hannahbrandt", "ana_osm", "yuki_t", "dee_solders", "chidinma.dev"],
  oldthinkpads: ["tomasz_wrk", "dee_solders", "lowrezlou"], ana_osm: ["nettle", "samir_h", "nadia_k"],
  "chidinma.dev": ["foodbank_fern", "samir_h", "hannahbrandt"], bennyhex: ["dee_solders", "lowrezlou"],
  clara_slp: ["hannahbrandt", "yuki_t", "dee_solders", "jun.park"], quietfan: ["tomasz_wrk", "priya.builds"],
  "marisol.q": ["priya.builds", "greenhouse_gil", "dee_solders"], theo_cnc: ["mkovacs", "kaiwen_l"],
  "jun.park": ["okonkwo_j", "hannahbrandt", "clara_slp"], kaiwen_l: ["mkovacs", "theo_cnc", "rafa.mp4", "dee_solders"],
  foodbank_fern: ["samir_h", "chidinma.dev"], ledgerlee: ["samir_h", "dee_solders"], nadia_k: ["nettle", "hannahbrandt"],
};
