/**
 * A post-sign-in destination. Only same-site relative paths are allowed, which prevents open redirects
 * through ?next= (e.g. "//evil.example", "/\\evil.example" or "https://evil.example").
 */
export function safeNext(value: string | null | undefined, fallback = "/") {
  const v = (value || "").trim();
  // A backslash is refused in the path (browsers treat "/\host" like "//host"); in the query or hash it
  // is harmless, e.g. a search for "a\b".
  const pathPart = v.split(/[?#]/, 1)[0];
  if (!v.startsWith("/") || pathPart.includes("\\") || /[\u0000-\u001f]/.test(v)) return fallback;
  try {
    const url = new URL(v, "https://remade.invalid");
    const out = url.pathname + url.search + url.hash;
    // Check the normalized result too: "/.//evil.example" normalizes to the protocol-relative "//evil.example".
    if (url.origin !== "https://remade.invalid" || !out.startsWith("/") || out.startsWith("//")) return fallback;
    return out;
  } catch {
    return fallback;
  }
}

/**
 * The destination carried by an auth email or OAuth return. Besides a relative path, Supabase may hand
 * back the full redirect URL ({{ .RedirectTo }}); a same-origin URL is reduced to its path, and a link
 * back through /auth/callback or /auth/confirm is unwrapped to its own `next`. Anything else is refused.
 */
export function authNext(value: string | null | undefined, origin: string, fallback = "/") {
  let v = (value || "").trim();
  // At most one level of /auth/callback wrapping is expected (Supabase's {{ .RedirectTo }}); allow two.
  for (let i = 0; i < 2 && /^https?:\/\//i.test(v); i++) {
    let url: URL;
    try {
      url = new URL(v);
    } catch {
      return fallback;
    }
    if (url.origin !== origin) return fallback;
    v = url.pathname === "/auth/callback" || url.pathname === "/auth/confirm" ? url.searchParams.get("next") || fallback : url.pathname + url.search + url.hash;
  }
  return safeNext(v, fallback);
}
