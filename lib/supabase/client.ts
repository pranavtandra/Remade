import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabase } from "./env";

let browser: SupabaseClient | undefined;

/** Browser client. The session lives in cookies so the server sees the same signed-in user. */
export function createClient() {
  if (!browser) {
    const { url, key } = requireSupabase();
    browser = createBrowserClient(url, key);
  }
  return browser;
}
