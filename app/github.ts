/**
 * Import public metadata for a GitHub repository. A token typed by the member is used for this request
 * only and is never stored or logged; the optional server GITHUB_TOKEN only raises public rate limits.
 * Private repositories are always refused.
 */
export async function repository(input: string, userToken?: string) {
  const token = userToken || process.env.GITHUB_TOKEN || "";
  let limited = false;
  const parts = String(input).match(
    /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/,
  );
  if (!parts || parts.slice(1).some((x) => /^\.+$/.test(x)))
    return Response.json({
      error: "Enter a public https://github.com/owner/repository URL.",
    });
  let base = "/repos/" + parts[1] + "/" + parts[2];
  async function get(path: string) {
    let res = await fetch("https://api.github.com" + path, {
      redirect: "error",
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") limited = true;
    return res.ok ? res.json() : null;
  }
  try {
    let r = await get(base);
    if (limited)
      return Response.json({ error: "GitHub's rate limit was reached. Try again in a few minutes or enter details manually." });
    if (!r || r.private)
      return Response.json({
        error:
          "Public repository unavailable. Check the URL or document manually.",
      });
    let [languages, doc, contributors, commits, account] = await Promise.all([
      get(base + "/languages"),
      get(base + "/readme"),
      get(base + "/contributors?per_page=100"),
      get(base + "/commits?per_page=1"),
      userToken ? get("/user") : null,
    ]);
    return Response.json({
      account: account?.login,
      project: {
        title: r.name,
        summary: (r.description || "").slice(0, 6000),
        repo: r.html_url,
        stack: Object.keys(languages || {}).join(", "),
        license: r.license?.spdx_id || "Unknown",
        permission: "Ask first",
        readme: doc?.content
          ? Buffer.from(doc.content, "base64").toString().slice(0, 5900)
          : "",
        activity: [
          r.owner.login,
          r.archived && "archived",
          r.pushed_at && "last push " + String(r.pushed_at).slice(0, 10),
          r.stargazers_count + " stars",
          r.forks_count + " forks",
          r.open_issues_count + " open issues incl. PRs",
          commits?.[0]?.commit?.author?.date,
          contributors &&
            contributors.length +
              (contributors.length === 100 ? "+" : "") +
              " contributors",
          r.topics?.join(", "),
          Object.entries(languages || {})
            .map(([k, v]) => k + " " + v + " bytes")
            .join(" · "),
        ]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 5900),
      },
    });
  } catch {
    return Response.json({
      error: "GitHub unavailable. Enter project details manually.",
    });
  }
}
