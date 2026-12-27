import {Thumbnail} from "./art"
import { Code2, Cpu, } from "lucide-react";
import { useState } from "react";
import {
  type Item,
  type Data,
  match,
  allowed,
  software,
  parents,
  impact,
  isSample,
  sampleNote,
} from "./model";
import { MessageLink, SampleBadge, isClosed, refuse } from "./social";
export function Badge({ x }: { x: Item }) {
  return (
    <a className={"badge " + x.community} href={"/" + x.community}>
      {software(x) ? <Code2 /> : <Cpu />}m/{x.community}
    </a>
  );
}
export function Preview({x}:{x:Item}){return <div className="preview"><Thumbnail x={x}/></div>}
export function Explanation({ a, b }: { a: Item; b: Item }) {
  let m = match(a, b);
  return (
    <div className="explain">
      <strong>
        {m.hard
          ? "Conflicting requirements"
          : m.value +
            "% match · " +
            (m.cross ? "Suggested, unverified" : "Shared project signals")}
      </strong>
      <p>{!m.hard && m.idea}</p>
      {m.shared.length > 0 && <p>Shared · {m.shared.join(", ")}</p>}
      <p>
        Matching requirements · {m.have.join(", ") || "No exact overlap"}
        <br />
        Missing or unconfirmed · {m.missing.join(", ") || "None listed"}
      </p>
      {b.notes && <p>Challenge · {b.notes}</p>}
    </div>
  );
}
export function CombinePage({
  items,
  start,
  me,
  auth,
}: {
  items: Item[];
  start: string[];
  me: string;
  auth: (p: string) => string;
}) {
  let [ids, I] = useState(start),
    [community, C] = useState("hardware");
  let projects = items.filter((x) => allowed(x) && ids.includes(x.id));
  return (
    <>
      <h1>Combine projects</h1>
      <p>
        Choose at least two sources. Check their licenses and confirm
        permissions before publishing.
      </p>
      <select aria-label="Add another project" value="" onChange={(e) => I([...ids, e.target.value])}>
        <option disabled value="">
          Add another project
        </option>
        {items
          .filter((x) => allowed(x) && !ids.includes(x.id))
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} · m/{x.community}{isSample(x.id) ? " · Sample" : ""}
            </option>
          ))}
      </select>
      <div className="compare">
        {projects.map((x) => (
          <div key={x.id} className="panel">
            <Badge x={x} />{isSample(x.id) && <SampleBadge />}
            {x.photos[0] && (
              <img className="sourcePhoto" src={x.photos[0]} alt={x.title} />
            )}
            <h2>
              <a href={"/build/" + x.id}>{x.title} ↗</a>
            </h2>
            <p>{x.summary}</p>
            <b>{x.stack || x.materials}</b>
            <p>
              {x.specs} {x.requirements} · {x.license}
            </p>
            <MessageLink a={{ me, auth }} user={x.user} about={x.id} sample={isClosed(x.id)}>
              Message @{x.user}
            </MessageLink>{" "}
            <button onClick={() => I(ids.filter((i) => i !== x.id))}>
              Remove
            </button>
          </div>
        ))}
      </div>
      {projects.flatMap((source, i) =>
        projects
          .slice(i + 1)
          .map((x) => <Explanation key={source.id + x.id} a={source} b={x} />),
      )}
      <label>
        Primary community
        <select value={community} onChange={(e) => C(e.target.value)}>
          <option>hardware</option>
          <option>software</option>
        </select>
      </label>
      {projects.length > 1 && (
        <a
          className="primary"
          href={auth(
            "/create/" +
              community +
              "?parents=" +
              projects.map((x) => x.id).join(","),
          )}
        >
          Create combined draft →
        </a>
      )}
    </>
  );
}
export function Adoption({
  x,
  d,
  send,
  auth,
}: {
  x: Item;
  d: Data;
  send: (p: object) => Promise<unknown>;
  auth: (p: string) => string;
}) {
  let [open, O] = useState(false),
    [sending, S] = useState(false),
    apps = d.events.filter(
      (e) => e.kind === "application" && e.target === x.id && !e.ref,
    );
  if (x.maintainer)
    return (
      <p>
        Maintained by <a href={"/profile/" + x.maintainer}>@{x.maintainer}</a>{" "}
        on Remade.{" "}
        {d.me === x.maintainer && x.status !== "Revived" && (
          <button
            className="btn"
            onClick={() => send({ action: "resume", target: x.id })}
          >
            Confirm development resumed
          </button>
        )}
      </p>
    );
  if (d.me === x.user)
    return (
      <>
        {apps.map((a) => (
          <section key={a.id} className="panel">
            <b>Adoption request · @{a.user}</b>
            <p>{a.body}</p>
            <a href={"/messages/" + a.user + "?ref=" + x.id}>
              Message or ask for more information
            </a>
            {["Accept", "Decline"].map((body) => (
              <button
                key={body}
                onClick={() =>
                  send({ action: "decision", target: x.id, ref: a.id, body })
                }
              >
                {body}
              </button>
            ))}
          </section>
        ))}
      </>
    );
  if (x.status !== "Open for Adoption") return null;
  return apps.length ? (
    <p>Adoption request pending</p>
  ) : (
    <>
      <button
        className="btn"
        onClick={() =>
          d.me ? O(!open) : location.assign(auth("/build/" + x.id + "#adoption"))
        }
        {...(isClosed(x.id) ? refuse(sampleNote.post) : {})}
      >
        Request Adoption
      </button>
      {open && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (sending) return;
            S(true);
            await send({
              action: "adopt",
              target: x.id,
              body: Array.from(new FormData(e.currentTarget))
                .map(([k, v]) => k + " · " + String(v).trim())
                .join("\n"),
            });
            S(false);
          }}
        >
          <p>
            Remade adoption records stewardship only. GitHub permissions,
            ownership and intellectual property stay unchanged.
          </p>
          {[
            "Introduction",
            "Experience",
            "GitHub profile",
            "Motivation",
            "Plans",
            "Maintenance strategy",
          ].map((k) => (
            <label key={k}>
              {k}
              <input required pattern={".*\\S.*"} title="Enter a non-blank value" name={k} maxLength={500} />
            </label>
          ))}
          <button className="primary" disabled={sending}>{sending ? "Sending…" : "Submit request"}</button>
        </form>
      )}
    </>
  );
}
export function Totals({
  items,
  events,
}: {
  items: Item[];
  events: Data["events"];
}) {
  let sw = items.filter(software),
    hw = items.filter((x) => !software(x) && x.status === "Completed"),
    combined = items.filter((x) => x.extra && x.status === "Completed");
  return (
    <div className="grid">
      {[
        [
          "Software reuse",
          sw.length + " projects",
          sw.filter((x) => x.status === "Revived").length + " revived",
          sw.filter((x) => x.maintainer).length + " adopted",
          new Set(
            events
              .filter(
                (e) =>
                  e.kind === "interest" && sw.some((x) => x.id === e.target),
              )
              .map((e) => e.user),
          ).size + " interested contributors",
        ],
        [
          "Hardware reuse",
          hw.length + " completed builds",
          hw.reduce((n, x) => n + Number(x.devices || 0), 0) +
            " devices reported",
          impact(hw, "Measured") + " kg measured",
          impact(hw, "Estimated") + " kg estimated",
        ],
        [
          "Combined projects",
          combined.length + " completed",
          combined.filter((x) =>
            parents(x).some((id) =>
              items.some((y) => y.id === id && software(y) !== software(x)),
            ),
          ).length + " across communities",
        ],
      ].map(([t, ...rows]) => (
        <section className="panel" key={t}>
          <h3>{t}</h3>
          {rows.map((r) => (
            <p key={r}>{r}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
export function BeforeAfter({ photos }: { photos: string[] }) {
  let [position, P] = useState(50);
  return (
    <details>
      <summary>Compare before and after</summary>
      <div style={{ position: "relative", aspectRatio: "1.5" }}>
        {photos.slice(0, 2).map((p, i) => (
          <img
            key={i}
            alt={i ? "Before" : "After"}
            src={p}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              background: "var(--paper)",
              clipPath: i
                ? "inset(0 " + (100 - position) + "% 0 0)"
                : undefined,
            }}
          />
        ))}
      </div>
      <label>
        Before ↔ After
        <input
          type="range"
          value={position}
          onChange={(e) => P(+e.target.value)}
        />
      </label>
    </details>
  );
}
