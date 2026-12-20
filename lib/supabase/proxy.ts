import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAuthOutage } from "../errors";
import { runtimeBackend, unavailable } from "./runtime";

/**
 * Refreshes the Supabase session on each request and writes rotated cookies to both the request (for the
 * route that runs next) and the response (for the browser). Authorization is not decided here: the app is
 * public to browse, and protected operations are checked by the API and by RLS.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  let config;
  try {
    config = runtimeBackend();
  } catch (e) {
    return unavailable("configuration", e);
  }
  if (config.mode === "demo") return response;
  const { url: supabaseUrl, key: supabaseKey } = config;
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  // Nothing may run between creating the client and this call: it validates and refreshes the token.
  try {
    const { error } = await supabase.auth.getClaims();
    if (isAuthOutage(error)) return unavailable("session", error);
  } catch (e) {
    return unavailable("session", e);
  }
  return response;
}
