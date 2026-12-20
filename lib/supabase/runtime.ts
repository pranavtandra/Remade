import { backend } from "./config";
import { supabaseKey, supabaseUrl } from "./env";
import { describe } from "./errors";

export function runtimeBackend() {
  const config = backend(process.env, process.env.NODE_ENV === "production");
  if (
    config.mode === "supabase" &&
    (config.url !== supabaseUrl || config.key !== supabaseKey)
  )
    throw new Error("Supabase configuration changed. Rebuild Remade.");
  return config;
}

export function unavailable(
  stage:
    "configuration" | "session" | "request" | "mutation" | "view" | "refresh",
  cause?: unknown,
) {
  // The cause goes to the server log only; the response body stays generic.
  console.error("[Remade] Supabase unavailable:", stage, cause === undefined ? "" : describe(cause));
  const error =
    stage === "refresh"
      ? "Could not refresh after saving. Reload before trying again."
      : stage === "mutation"
        ? "Could not confirm all changes. Reload to check before trying again."
        : "Service temporarily unavailable. Please try again shortly.";
  return Response.json({ error }, { status: 503 });
}
