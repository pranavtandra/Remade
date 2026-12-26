// What a title says a project is about. One shared topic is enough to suggest a project,
// so use whole words that rarely mean anything else. purpose.ts has the broader scoring rules.
const titles: Record<string, RegExp> = {
  accessibility:
    /\b(accessible|screen reader|braille|sign language|wheelchair|step free)\b/,
  garden: /\b(garden|greenhouse|irrigation|hydroponic|seedling)\b/,
  "air quality and weather":
    /\b(air quality|pollution|weather station|weather forecast)\b/,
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
    /\b(bus tracker|public transit|wayfinding|offline map|step free route)\b/,
  "local AI":
    /\b(local (artificial intelligence|large language model)|artificial intelligence server)\b/,
};
// Categories that say too little to be a topic, or that the editor fills in (see defaultProjectCategory).
const vague = new Set(
  "electronics,automation,home,developer tools,software,hardware,technology,tools,diy,general,misc,miscellaneous,other,none,n/a".split(
    ",",
  ),
);
/** What a project says it is about, from its title words and category. */
export function topics(title: string[], category = "") {
  const text = title.join(" ");
  const found = new Set(
    Object.keys(titles).filter((k) => titles[k].test(text)),
  );
  const name = category.toLowerCase().replace(/^[\s.]+|[\s.]+$/g, "");
  if (name && !vague.has(name)) found.add(name);
  return found;
}
