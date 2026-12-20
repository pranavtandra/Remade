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
 * A one-line summary of an error and its causes for server logs: name, code, status and message for the
 * error and up to five causes beneath it, with "…" if the chain goes deeper. It omits PostgREST `details` and `hint`, where row
 * values usually appear, but a database message can still repeat what the user typed, so keep it in
 * server logs only. Never throws.
 */
export function describeError(error: unknown): string {
  const parts: string[] = [];
  let current = error;
  try {
    for (let depth = 0; ; depth++) {
      if (!current || typeof current !== "object") {
        parts.push(String(current));
        break;
      }
      const e = current as { name?: string; code?: string; status?: number; message?: string; cause?: unknown };
      parts.push([e.name, e.code, e.status, e.message].filter((part) => part !== undefined && part !== "").join(" "));
      if (e.cause === undefined) break;
      if (depth === MAX_CAUSES) {
        parts.push("…");
        break;
      }
      current = e.cause;
    }
  } catch {
    parts.push("(unreadable error)");
  }
  return parts.join(" <- ");
}

/** Log a failure on the server in the one shared format. */
export function logFailure(label: string, error?: unknown) {
  console.error("[Remade] " + label + (error === undefined ? "" : ": " + describeError(error)));
}

/**
 * Run work that may fail without failing the request (an optional list, cleanup after a decided write).
 * On failure it logs under `label` and returns `fallback` (nothing, for work that returns nothing).
 */
export async function bestEffort(label: string, run: () => Promise<void>): Promise<void>;
export async function bestEffort<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T>;
export async function bestEffort<T>(label: string, run: () => Promise<T>, fallback?: T): Promise<T | undefined> {
  try {
    return await run();
  } catch (e) {
    logFailure(label, e);
    return fallback;
  }
}
