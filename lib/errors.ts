/**
 * Error helpers shared by the server and the browser. Nothing here imports server-only code.
 */

/**
 * Supabase Auth errors that mean the service could not answer (a network failure or a 5xx), as opposed to
 * an answer the caller can act on (bad input, an expired link, no session).
 */
export function isAuthOutage(error: { name?: string; status?: number } | null | undefined) {
  return !!error && error.name !== "AuthSessionMissingError" && (!error.status || error.status >= 500);
}

const MAX_CAUSES = 5;

/**
 * A one-line summary of an error and its causes for server logs: name, code, status and message, up to
 * five causes deep. It omits PostgREST `details` and `hint`, where row values usually appear, but a
 * database message can still repeat what the user typed, so keep it in server logs only.
 */
export function describeError(error: unknown, depth = 0): string {
  try {
    if (!error || typeof error !== "object") return String(error);
    const e = error as { name?: string; code?: string; status?: number; message?: string; cause?: unknown };
    const own = [e.name, e.code, e.status, e.message].filter((part) => part !== undefined && part !== "").join(" ");
    if (e.cause === undefined) return own;
    return own + " <- " + (depth + 1 >= MAX_CAUSES ? "…" : describeError(e.cause, depth + 1));
  } catch {
    return "(unreadable error)";
  }
}

/** Log a failure on the server in the one shared format. */
export function logFailure(label: string, error?: unknown) {
  console.error("[Remade] " + label + (error === undefined ? "" : ": " + describeError(error)));
}

/**
 * Run work that may fail without failing the request (an optional list, cleanup after a decided write).
 * On failure it logs under `label` and returns `fallback`.
 */
export async function bestEffort<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (e) {
    logFailure(label, e);
    return fallback;
  }
}
