/**
 * Supabase errors that mean the service could not answer (network failure or a 5xx), as opposed to an
 * answer the caller can act on (bad input, expired link, no session). Safe to import in the browser.
 */
export function isOutage(error: { name?: string; status?: number } | null | undefined) {
  return !!error && error.name !== "AuthSessionMissingError" && (!error.status || error.status >= 500);
}

/** A short, non-sensitive description of a failure for server logs. */
export function describe(error: unknown): string {
  if (!error || typeof error !== "object") return String(error);
  const e = error as { name?: string; code?: string; status?: number; message?: string; cause?: unknown };
  const own = [e.name, e.code, e.status, e.message].filter((part) => part !== undefined && part !== "").join(" ");
  return e.cause === undefined ? own : own + " <- " + describe(e.cause);
}
