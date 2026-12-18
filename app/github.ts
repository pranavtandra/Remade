export async function repository(input: string, token?: string) {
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
    return res.ok ? res.json() : null;
  }
  try {
    let r = await get(base);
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
      token ? get("/user") : null,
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
