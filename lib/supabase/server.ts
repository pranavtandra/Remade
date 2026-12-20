import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { runtimeBackend } from "./runtime";

/**
 * Server client for route handlers. Uses the publishable key and the caller's session cookies, so every
 * query runs under the caller's identity and Row Level Security. Create one per request.
 */
export async function createClient() {
  const store = await cookies();
  const config = runtimeBackend();
  if (config.mode !== "supabase") throw new Error("Supabase is disabled in local demo mode.");
  const { url, key } = config;
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Read-only context: the proxy refreshes sessions, so this is safe to ignore.
        }
      },
    },
  });
}
