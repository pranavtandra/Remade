import { useEffect, useState } from "react";
import type { Result } from "../lib/matching/rank";
import { allowed, messageHref, type Item } from "./model";
import type { Actions } from "./social";
export function Recommendations({
  project,
  draft,
  actions,
}: {
  project?: Item;
  draft?: Item;
  actions?: Actions;
}) {
  const [result, set] = useState<Result[]>([]);
  const [dismissed, hide] = useState(false);
  const query = JSON.stringify(
    draft
      ? { ...draft, photos: undefined, vector: undefined, analysis: undefined }
      : project?.id || "home",
  );
  const ready =
    !draft ||
    new Set(
      [
        draft.title,
        draft.summary,
        draft.stack,
        draft.materials,
        draft.hardware,
        draft.tools,
        draft.use,
      ]
        .join(" ")
        .toLowerCase()
        .match(/[\w+#.]{2,}/g),
    ).size >= 2;
  useEffect(() => {
    // Keep a draft's results until new ones arrive, so the page doesn't jump while typing.
    if (!draft || !ready) set([]);
    if (dismissed || !ready) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        let data: unknown;
        try {
          const response = await fetch("/api", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              recommend: JSON.parse(query),
              expectedViewer: actions?.account,
            }),
            signal: controller.signal,
          });
          if (response.ok) data = await response.json();
        } catch {
          /* Optional discovery must never interrupt editing. */
        }
        if (!controller.signal.aborted) set(Array.isArray(data) ? data : []);
      },
      draft ? 500 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, ready, dismissed, !!draft, actions?.account]);
  if (dismissed || (!result.length && !project)) return null;
  const target = draft ? "_blank" : undefined;
  return (
    <section className="side recommended" id={project ? "matches" : undefined}>
      <div className="row">
        <h2>
          {project
            ? "Related Projects"
            : draft
              ? "Projects to explore"
              : "For you"}
        </h2>
        {!project && (
          <button type="button" onClick={() => hide(true)}>
            Dismiss
          </button>
        )}
      </div>
      {!result.length && <p className="note">No close matches yet.</p>}
      {result.map((r) => {
        const url = "/build/" + r.id;
        return (
          <article key={r.id}>
            <small>
              {r.kind} · @{r.user}
              {r.kind === "Similar" &&
                project &&
                " · " + Math.round(r.value * 100) + "% similarity · " + r.label}
            </small>
            <a className="matchtitle" href={url} target={target} rel="noopener">
              {r.title}
            </a>
            {project && <p>{r.summary}</p>}
            <p className="why">
              {r.why}
              {r.technology &&
                !r.why.includes(r.technology) &&
                " Shared technology includes " + r.technology + "."}
            </p>
            <div className="matchactions">
              {r.remake && (project || draft || r.kind === "Build upon") && (
                <a
                  target={target}
                  rel="noopener"
                  href={actions?.auth(url + "/remake") || url + "/remake"}
                >
                  Remake
                </a>
              )}
              {project && (
                <a href={"/compare/" + project.id + "?q=" + r.id}>Compare</a>
              )}
              {actions &&
                (project || r.kind === "Collaborate") &&
                actions.me !== r.user && (
                  <>
                    <a
                      href={actions.auth(
                        messageHref(r.user, project?.id || r.id),
                      )}
                    >
                      Message
                    </a>
                    <a
                      href={actions.auth(
                        messageHref(r.user, project?.id || r.id, true),
                      )}
                    >
                      Collaborate
                    </a>
                  </>
                )}
              {project && allowed(project) && r.remake && (
                <a href={"/combine?parents=" + project.id + "," + r.id}>
                  Combine
                </a>
              )}
            </div>
          </article>
        );
      })}
      {project && (
        <details>
          <summary>How matching works</summary>
          <p className="note">
            Similarity compares wording, technology, purpose, titles, tags and
            category. Parts and reuse suggestions use separate criteria. Scores
            do not verify compatibility.
          </p>
        </details>
      )}
    </section>
  );
}
