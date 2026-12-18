/** Light/dark theme. The choice is stored in localStorage.theme ("light" | "dark"); absent means follow the system. */
export type ThemeChoice = "system" | "light" | "dark";

const QUERY = "(prefers-color-scheme: dark)";

function stored(): ThemeChoice {
  try {
    const t = localStorage.theme;
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system"; // storage blocked
  }
}

/** Apply the stored (or system) theme to the page. */
export function applyTheme() {
  const t = stored();
  document.body.classList.toggle("dark", t === "system" ? matchMedia(QUERY).matches : t === "dark");
}

/** Save a choice and apply it. */
export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem("theme");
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

/** Inline script for the document body: applies the theme before first paint (no light flash). Mirrors applyTheme. */
export const themeScript = `try{var t=localStorage.theme;if(t==='dark'||(t!=='light'&&matchMedia('${QUERY}').matches))document.body.classList.add('dark')}catch(e){}`;
