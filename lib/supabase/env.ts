/**
 * Public Supabase configuration. These values are safe in the browser: the publishable key only grants
 * what Row Level Security allows. Each variable is referenced literally so Next.js inlines it in client code.
 * The legacy anon key is accepted as a fallback for older projects.
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/** True when the app should use Supabase (real accounts and data) instead of the local demo store. */
export const supabaseConfigured = () => !!(supabaseUrl && supabaseKey);

/** OAuth providers that have been configured in the Supabase dashboard. Others are never shown. */
export const oauthProviders = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS || "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is "google" | "github" => p === "google" || p === "github");

export function requireSupabase() {
  if (!supabaseConfigured())
    throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see SUPABASE_SETUP.md).");
  return { url: supabaseUrl, key: supabaseKey };
}

const storagePrefix = (bucket: string) => supabaseUrl.replace(/\/$/, "") + "/storage/v1/object/public/" + bucket + "/";
/** Project photos are shown only from this project's Storage bucket or bundled /N.webp assets, so a post
 *  cannot embed a third-party image that tracks viewers. */
export const trustedImage = (url: string) => /^\/\d+\.webp$/.test(url) || (!!supabaseUrl && url.startsWith(storagePrefix("project-images")));
/** Avatars: uploaded to this project's Storage, or the picture from a Google/GitHub sign-in. */
export const trustedAvatar = (url: string) =>
  (!!supabaseUrl && url.startsWith(storagePrefix("avatars"))) ||
  /^https:\/\/(avatars\.githubusercontent\.com|lh3\.googleusercontent\.com)\//.test(url);
