/** Browser-side helpers shared by the client views. */

/** POST a JSON payload to the single API route and parse the JSON reply. */
export async function api<T = any>(body: object, init: RequestInit = {}): Promise<T> {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });
  return res.json();
}

/** Copy text to the clipboard. Resolves false when the browser refuses. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
