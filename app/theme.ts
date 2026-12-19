/**
 * Light/dark theme. Dark is the default. A choice is stored in localStorage.theme:
 * "light", "dark" or "system" (follow the operating system). Absent means dark.
 * The page is dark unless <body> has the `light` class.
 */
export type ThemeChoice = "system" | "light" | "dark";

const QUERY = "(prefers-color-scheme: light)";

function stored(): ThemeChoice {
  try {
    const t = localStorage.theme;
    return t === "light" || t === "system" ? t : "dark";
  } catch {
    return "dark"; // storage blocked
  }
}

/** Apply the stored theme to the page. */
export function applyTheme() {
  const t = stored();
  document.body.classList.toggle("light", t === "system" ? matchMedia(QUERY).matches : t === "light");
}

/** Save a choice and apply it. */
export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "dark") localStorage.removeItem("theme");
    else localStorage.theme = choice;
  } catch {}
  applyTheme();
}

export const currentTheme = stored;

/** Follow system changes while the choice is "system". Returns an unsubscribe function. */
export function followSystemTheme() {
  const scheme = matchMedia(QUERY);
  scheme.addEventListener("change", applyTheme);
  return () => scheme.removeEventListener("change", applyTheme);
}

/** Inline script for the document body: applies the theme before first paint (no flash). Mirrors applyTheme. */
export const themeScript = `try{var t=localStorage.theme;if(t==='light'||(t==='system'&&matchMedia('${QUERY}').matches))document.body.classList.add('light')}catch(e){}`;
