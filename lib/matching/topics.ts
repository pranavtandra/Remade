// What a title says a project is about. One shared topic is enough to suggest a project,
// so use whole words that rarely mean anything else. purpose.ts has the broader scoring rules.
// Matched against words from tokens(), which drops common words and most plurals and -ing endings
// ("seedlings" becomes "seedl", "routing" becomes "rout").
const titles: Record<string, RegExp> = {
  accessibility:
    /\b(accessible|screen reader|braille|sign language|wheelchair|step free (route?|access|entrance|station|path))\b/,
  garden: /\b(garden|greenhouse(?! gase?\b)|irrigation|hydroponic|seedl)\b/,
  "air quality and weather":
    /\b(air quality|(?<!light )pollution|weather station|weather forecast)\b/,
  robotics: /\b(robot|rover|drone)\b/,
  "computer vision":
    /\b(computer vision|object detection|image classification)\b/,
  "speech technology": /\b(speech synthesis|speech recognition)\b/,
  dashboards: /\b(dashboard|data visualization)\b/,
  education: /\b(classroom|homework)\b/,
  "community support": /\b(volunteer|food bank|surplus food|mutual aid)\b/,
  "home automation": /\bhome automation\b/,
  "network storage": /\b(network storage|file server|backup server)\b/,
  "maps and transit":
    /\b(bus track(er)?|public transit|wayfind(er)?|offline (maps?|mapp)|step free route?)\b/,
  "local AI":
    /\b(local (artificial intelligence|large language model)|artificial intelligence server)\b/,
};
// Words that say too little to be a topic on their own or together, such as "Other / misc" or "N/A".
// Include the categories that the editor fills in (see defaultProjectCategory).
const vague = new Set(
  "electronics automation home developer dev software hardware technology tech tool tools app apps web project projects diy general misc miscellaneous other others uncategorized none n a and".split(
    " ",
  ),
);
/** What a project says it is about, from its title words and category. */
export function topics(title: string[], category = "") {
  const text = title.join(" ");
  const found = new Set(
    Object.keys(titles).filter((k) => titles[k].test(text)),
  );
  const name = category
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{M}\d+#]+/gu, " ")
    .trim();
  // Checked first: "home automation" is a topic, though both its words are vague.
  const known = Object.keys(titles).find((k) => k.toLowerCase() === name);
  if (known) found.add(known);
  else if (/\p{L}/u.test(name) && !name.split(" ").every((w) => vague.has(w)))
    found.add(name);
  return found;
}
