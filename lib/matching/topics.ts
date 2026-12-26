// What a title says a project is about. One shared topic is enough to suggest a project,
// so use whole words that rarely mean anything else. purpose.ts has the broader scoring rules.
// Matched against words from tokens(), which drops common words and most plurals and -ing endings.
const titles: Record<string, RegExp> = {
  accessibility:
    /\b(accessible|screen reader|braille|sign language|wheelchair|step free (route|rout|access|entrance))\b/,
  garden: /\b(garden|greenhouse(?! gas)|irrigation|hydroponic|seedl)\b/,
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
    /\b(bus track(er)?|public transit|wayfind|offline maps?|step free route)\b/,
  "local AI":
    /\b(local (artificial intelligence|large language model)|artificial intelligence server)\b/,
};
// Categories that say too little to be a topic, or that the editor fills in (see defaultProjectCategory).
const vague = new Set(
  "electronics,automation,home,developer tools,software,hardware,technology,tools,dev tools,app,web,project,projects,diy,general,misc,miscellaneous,other,others,uncategorized,none,n a".split(
    ",",
  ),
);
/** What a project says it is about, from its title words and category. */
export function topics(title: string[], category = "") {
  const text = title.join(" ");
  const found = new Set(
    Object.keys(titles).filter((k) => titles[k].test(text)),
  );
  const name = category.trim().toLowerCase().replace(/\s+/g, " ");
  const words = name.replace(/[^\p{L}\d+#]+/gu, " ").trim();
  if (words && !vague.has(words))
    found.add(
      Object.keys(titles).find((k) => k.toLowerCase() === name) ?? name,
    );
  return found;
}
