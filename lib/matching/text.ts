import { aliases } from "./dictionary";
const stop = new Set(
  "the a an and or of is in to that this these it as by be has can you for my with was we our from on at into using use used uses project build built building make made system application app new old simple based are will help need looking want work your how i have which also some all more only gb mb ram existing prototype time after but just through would like also about".split(
    " ",
  ),
);
const phrases = new Map<string, string>();
const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\d+#.]+/gu, " ")
    .replace(/\.(?!\w)/g, " ")
    .trim();
for (const row of aliases)
  for (const word of row.split("|"))
    phrases.set(clean(word), row.split("|")[0]);
export const names = new Set(phrases.values());
export function tokens(s = "", context = s) {
  const parts = clean(s).split(/\s+/),
    out: string[] = [];
  let cv = ""; // Reads the whole context, so decide it at most once.
  for (let i = 0; i < parts.length;) {
    let word = parts[i],
      size = 1;
    for (let n = Math.min(4, parts.length - i); n > 0; n--) {
      const found = phrases.get(parts.slice(i, i + n).join(" "));
      if (found) {
        word = found;
        size = n;
        break;
      }
    }
    i += size;
    if (word === "cv")
      word = cv ||=
        /\b(image|vision|yolo|opencv|camera|detection|video|images)\b/i.test(
          context,
        ) && !/(resume|job|career)/i.test(context)
          ? "computer vision"
          : "resume";
    if (!names.has(word) && word.length > 4)
      word = word
        .replace(/ies$/, "y")
        .replace(/(ch|sh|x)es$/, "$1")
        .replace(/(?<![sui])s$/, "")
        .replace(/(?<=.{4})ing$/, "");
    if (
      word.length > 1 &&
      word.length < 65 &&
      !stop.has(word) &&
      !/^\d+$/.test(word)
    )
      out.push(word);
  }
  return [...new Set(out)];
}
export function grams(words: string[]) {
  const terms = [...words];
  for (let i = 1; i < words.length; i++) {
    terms.push(words[i - 1] + " " + words[i]);
    if (i > 1 && names.has(words[i]))
      terms.push(words.slice(i - 2, i + 1).join(" "));
  }
  return new Set(terms);
}
