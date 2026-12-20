// Shared by Next configuration and the server. Read the runtime environment
// through the argument so public values cannot be replaced by build literals.
type Environment = Readonly<Record<string, string | undefined>>;
export type Backend =
  { mode: "demo" } | { mode: "supabase"; url: string; key: string };

function publicKey(key: string) {
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) return true;
  // Legacy anon JWTs are public. This only classifies the key, not a user session.
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;
  try {
    return (
      JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
        .role === "anon"
    );
  } catch {
    return false;
  }
}

export function backend(env: Environment, production = false): Backend {
  if (
    Object.keys(env).some(
      (name) =>
        /^NEXT_PUBLIC_SUPABASE_(SERVICE_ROLE|SECRET)/.test(name) && env[name],
    )
  )
    throw new Error(
      "Remove privileged Supabase credentials from public settings.",
    );
  const local =
    !production &&
    (env.NODE_ENV === "development" || env.NODE_ENV === "test") &&
    !env.VERCEL &&
    !env.VERCEL_ENV &&
    !env.VERCEL_TARGET_ENV &&
    !env.VERCEL_URL;
  const url = env.NEXT_PUBLIC_SUPABASE_URL || "";
  const publishable = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const key = publishable || anon || "";
  if (
    local &&
    env.ENABLE_DEMO_MODE === "true" &&
    !url &&
    !key &&
    env.REMADE_MODE !== "supabase"
  )
    return { mode: "demo" };

  const invalid = new Error(
    "Remade requires NEXT_PUBLIC_SUPABASE_URL and a public NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Check SUPABASE_SETUP.md.",
  );
  if (
    url.includes("your-project-ref") ||
    key.includes("REPLACE_WITH_PUBLIC_KEY")
  )
    throw invalid;
  if (!URL.canParse(url) || !publicKey(key) || (anon && !publicKey(anon)))
    throw invalid;
  const parsed = new URL(url);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(
    parsed.hostname,
  );
  if (
    (url !== parsed.origin && url !== parsed.origin + "/") ||
    (loopback
      ? !local || !["http:", "https:"].includes(parsed.protocol)
      : parsed.protocol !== "https:")
  )
    throw invalid;
  return { mode: "supabase", url, key };
}
