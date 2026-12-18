"use client";
import { Code2, Cpu, Combine } from "lucide-react";
import { match, software, allowed, parents, tokens } from "./model";
import {
  BeforeAfter,
  Chooser,
  CombinePage,
  Explanation,
  Badge,
  Preview,
  Adoption,
  Totals,
} from "./community";
import { useState, useEffect, type ReactNode } from "react";
import {
  Search,
  Plus,
  MessageCircle,
  Bell,
  Bookmark,
  ArrowBigUp,
  GitFork,
  LayoutGrid,
  List,
  SlidersHorizontal,
  ArrowRight,
  Sparkles,
  Clock,
  ChartNoAxesColumn,
  ChevronDown,
  Home,
  Compass,
  User,
  Flame,
  Boxes,
  ArrowUpRight,
  Leaf,
} from "lucide-react";
import {
  blank,
  remaining,
  type Data,
  type Item,
  split,
  coverage,
  impact,
  trend,
} from "./model";
import Editor from "./editor";
import Tree from "./tree";
const url = (b: Item) => (b.topic ? "/workshop/" : "/build/") + b.id;
export default function Page() {
  let [data, set] = useState<Data>(),
    [tab, T] = useState("For You"),
    [detail, D] = useState("Overview"),
    [scope, G] = useState("All"),
    [section, H] = useState("Feed"),
    [choosing, J] = useState(false),
    [list, L] = useState(true),
    [menu, M] = useState(false),
    [filters, F] = useState(false),
    [quantity, U] = useState("1"),
    [project, B] = useState(""),
    [query, Q] = useState(""),
    [limit, N] = useState(9),
    [filter, A] = useState<Record<string, string>>({}),
    [photo, P] = useState(0),
    [reply, R] = useState(""),
    [share, S] = useState(""),
    [error, E] = useState("");
  async function request(payload: object = {}): Promise<Data | undefined> {
    try {
      let res = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        d = await res.json();
      if (d.error) {
        E(d.error);
        alert(d.error);
        return;
      }
      E("");
      set(d);
      return d;
    } catch {
      E("Connection failed. Reload to retry.");
    }
  }
  useEffect(() => {
    document.body.classList.toggle("dark", !!localStorage.dark);
    void request();
    if (location.pathname.startsWith("/messages")) {
      let t = setInterval(() => {
        if (!document.hidden) void request();
      }, 8000);
      return () => clearInterval(t);
    }
  }, []);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") J(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  if (!data) return <main>{error || "Loading builds…"}</main>;
  let { demo, me, items, users, events } = data,
    [, page, id = "", mode] = location.pathname.split("/"),
    params = new URLSearchParams(location.search),
    community = ["software", "hardware"].includes(page) ? page : "",
    sw = community === "software",
    sources = split(params.get("parents") || ""),
    q = params.get("q") || "",
    builds = items.filter((x) => !x.topic),
    topics = items.filter((x) => x.topic),
    b = items.find((i) => i.id === id),
    mine = events.filter((e) => e.user === me),
    notices = events.filter((e) => e.kind === "notice" && e.target === me);
  function go(path: string) {
    location.href = path;
  }
  function auth(path: string) {
    return me ? path : "/login?next=" + encodeURIComponent(path);
  }
  function act(kind: string, target: string, body = "", ref = "") {
    if (!me) {
      go(auth(location.pathname + location.search));
      return;
    }
    return request({ action: "event", kind, target, body, ref });
  }
  const count = (kind: string, target: string) =>
    events.filter((e) => e.kind === kind && e.target === target).length;
  const has = (kind: string, target: string) =>
    mine.some((e) => e.kind === kind && e.target === target);
  const children = (x: Item) => builds.filter((i) => parents(i).includes(x.id));
  const votes = (x: Item) => count("vote", x.id);
  function avatar(u: string) {
    return (
      <span
        className="avatar"
        style={{
          background: ["#ebc29d", "#accfc2", "#c0cce7", "#eed7a6"][
            Math.max(0, users.indexOf(u)) % 4
          ],
        }}
      >
        {u.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  function author(u: string) {
    return (
      <a className="row" href={"/profile/" + u}>
        {avatar(u)}
        {u}
      </a>
    );
  }
  function social(u: string, ref = "") {
    return u === me ? null : (
      <>
        <button onClick={() => act("follow", u)}>
          {has("follow", u) ? "Following" : "Follow"}
        </button>
        <a className="btn" href={auth("/messages/" + u + "?ref=" + ref)}>
          Message
        </a>
      </>
    );
  }
  function vote(i: string) {
    return (
      <button
        aria-label="Upvote"
        className={has("vote", i) ? "active" : ""}
        onClick={() => act("vote", i)}
      >
        <ArrowBigUp />
        {count("vote", i)}
      </button>
    );
  }
  function save(x: Item) {
    return (
      <button
        aria-label="Save"
        className="save"
        onClick={() => act("save", x.id)}
      >
        <Bookmark fill={has("save", x.id) ? "currentColor" : "none"} />
      </button>
    );
  }
  function tags(x: Item) {
    return (
      <div className="row tags">
        {split(software(x) ? x.stack : x.materials)
          .slice(0, 4)
          .map((m, i) => (
            <a
              key={i}
              href={
                (software(x) ? "/search?q=" : "/materials/") +
                encodeURIComponent(m)
              }
            >
              {m}
            </a>
          ))}
      </div>
    );
  }
  function card(x: Item, extra?: ReactNode) {
    let h = Math.max(1, Math.floor((Date.now() - x.date) / 3600000));
    return (
      <article key={x.id} className={x.community}>
        {!x.topic && (
          <div className="cover">
            <a href={url(x)}>
              {x.photos.length ? (
                <img src={x.photos[0]} alt={x.title} />
              ) : (
                <Preview x={x} />
              )}
            </a>
            {save(x)}
          </div>
        )}
        <div className="inside">
          <div className="row by">
            <Badge x={x} />
            {x.cross === "Yes" && <small>Cross-post</small>}
            {author(x.user)} · {h < 24 ? h + "h" : Math.floor(h / 24) + "d"} ago{" "}
            {x.topic && save(x)}
          </div>
          <h3>
            <a href={url(x)}>{x.title}</a>
          </h3>
          <p>{x.summary}</p>
          {tags(x)}
          {software(x) ? (
            <p className="technical">
              <b>{x.status}</b>{" "}
              {x.completion && x.completion + "% · creator estimate"}
            </p>
          ) : (
            !x.topic && (
              <div className="row meta">
                <ChartNoAxesColumn />
                {x.level}
                <Clock />
                {x.hours}h{" "}
                {x.devices && x.status === "Completed" && (
                  <>
                    {" "}
                    · {x.devices} device{+x.devices === 1 ? "" : "s"} repurposed
                  </>
                )}{" "}
                {x.kg && <> · {x.kg} kg</>}
              </div>
            )
          )}
          <div className="row stats">
            {vote(x.id)}
            <a href={url(x) + "?comments=1"}>
              <MessageCircle />
              {count("comment", x.id)}
            </a>
            {!x.topic && (
              <a href={url(x) + "/lineage"}>
                <GitFork />
                {children(x).length}
              </a>
            )}
          </div>
          {extra}
        </div>
      </article>
    );
  }
  function grid(arr: Item[]) {
    return arr.length ? (
      <>
        <div className={list || arr[0].topic ? "stack" : "grid"}>
          {arr.slice(0, limit).map((x) => card(x))}
        </div>
        {arr.length > limit && (
          <button onClick={() => N(limit + 9)}>Load more</button>
        )}
      </>
    ) : (
      <p className="panel">
        Nothing here yet. <a href="/explore">Explore all builds →</a>
      </p>
    );
  }
  function tabs(
    options: string[],
    selected: string,
    change: (v: string) => void,
  ) {
    return (
      <div className="tabs">
        {options.map((o) => (
          <button
            key={o}
            className={selected === o ? "selected" : ""}
            onClick={() => change(o)}
          >
            {o}
          </button>
        ))}
      </div>
    );
  }
  function matches(x: Item) {
    return (
      <section id="matches">
        <h2>Recommended matches</h2>
        <details>
          <summary>How matching works</summary>
          <p>
            Cross-community scores compare purpose (30%), listed requirements
            (25%), description similarity (20%), complementary technology (15%)
            and collaboration signals (10%). Explicit OS-only conflicts or
            insufficient reported RAM exclude a suggestion. A score does not
            verify compatibility.
          </p>
        </details>
        {[true, false].map((cross) => {
          let ranked = builds
            .filter(
              (y) =>
                y !== x &&
                (x.community !== y.community) === cross &&
                !parents(y).includes(x.id) &&
                !parents(x).includes(y.id),
            )
            .map((y) => ({ y, m: match(x, y) }))
            .filter(
              ({ m }) =>
                m.value > 0 && (!cross || m.shared.length || m.have.length),
            )
            .sort((a, b) => b.m.value - a.m.value)
            .slice(0, 3);
          return (
            <div key={String(cross)}>
              <h3>{cross ? "Across communities" : "Similar projects"}</h3>
              {!ranked.length && <p>No matching projects yet.</p>}
              <div className="grid">
                {ranked.map(({ y }) =>
                  card(
                    y,
                    <>
                      <Explanation a={x} b={y} />
                      <div className="row">
                        <a
                          className="btn"
                          href={"/compare/" + x.id + "?q=" + y.id}
                        >
                          Compare
                        </a>
                        {social(y.user, x.id)}
                        {allowed(x) && allowed(y) && (
                          <a
                            className="primary"
                            href={"/combine?parents=" + x.id + "," + y.id}
                          >
                            Combine
                          </a>
                        )}
                        <a
                          href={auth(
                            "/messages/" +
                              y.user +
                              "?ref=" +
                              x.id +
                              "&proposal=yes",
                          )}
                        >
                          Propose collaboration ↗
                        </a>
                      </div>
                    </>,
                  ),
                )}
              </div>
            </div>
          );
        })}
      </section>
    );
  }
  function compose(kind: string, target: string) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          let f = e.currentTarget;
          if (
            await act(
              kind,
              target,
              String(new FormData(f).get("body")),
              kind === "comment" ? reply : share || params.get("ref") || "",
            )
          ) {
            f.reset();
            R("");
          }
        }}
      >
        {reply && (
          <button type="button" onClick={() => R("")}>
            Replying to {events.find((e) => e.id === reply)?.user} ×
          </button>
        )}
        <input
          required
          name="body"
          defaultValue={
            kind === "message" && params.has("proposal")
              ? "Would you like to collaborate on combining our projects?"
              : ""
          }
          placeholder={
            kind === "message" ? "Write a message…" : "Add a comment…"
          }
        />
        <button className="primary">Send</button>
      </form>
    );
  }
  function comments(x: Item, parent = ""): ReactNode {
    return events
      .filter(
        (e) => e.kind === "comment" && e.target === x.id && e.ref === parent,
      )
      .map((e) => (
        <blockquote key={e.id}>
          {author(e.user)}
          <p>
            {e.body.split(/(\/build\/[a-zA-Z0-9-]+)/).map((t, i) =>
              t.startsWith("/build/") ? (
                <a key={i} href={t}>
                  {items.find((y) => url(y) === t)?.title || t} ↗
                </a>
              ) : (
                t
              ),
            )}
          </p>
          {events.some(
            (y) =>
              y.kind === "accepted" && y.target === x.id && y.body === e.id,
          ) ? (
            <b>Accepted answer</b>
          ) : (
            me === x.user && (
              <button onClick={() => act("accepted", x.id, e.id)}>
                Accept answer
              </button>
            )
          )}
          <a href={auth("/messages/" + e.user)}>Message</a>
          {vote(e.id)}
          <button
            onClick={() => {
              R(e.id);
              document.querySelector<HTMLInputElement>("[name=body]")?.focus();
            }}
          >
            Reply
          </button>
          {comments(x, e.id)}
        </blockquote>
      ));
  }
  function info(x: Item) {
    if (software(x))
      return (
        <>
          <p>{x.summary}</p>
          {tags(x)}
          <h3>Where I left off</h3>
          <p>{x.history}</p>
          <h3>How you can help</h3>
          <p>{x.tasks}</p>
          <p>{x.skills}</p>
          <h3>Reuse opportunity</h3>
          <p>{x.reuse}</p>
          <p>Requirements · {x.requirements}</p>
          <p>{x.notes}</p>
          <p>{x.activity}</p>
          {x.demoUrl && <a href={x.demoUrl}>Live demo ↗</a>}
        </>
      );

    return (
      <>
        <p>{x.summary}</p>
        {tags(x)}
        <p>
          {x.source} · {x.original} → {x.use}
        </p>
        <p>
          {x.level} · {x.hours}h · ${x.cost} ·{" "}
          {x.kg ? x.kg + " kg " + x.basis : "Unknown weight"} · {x.status}
        </p>
        <p>
          Tools · {x.tools || "Unspecified"}
          <br />
          Purchased · {x.purchased || "None listed"}
        </p>
        <b>{x.change}</b>
        <p>{x.notes}</p>
        <p>
          {x.disposal} {x.hardware} {x.specs} {x.requirements}
        </p>
        {x.license}
      </>
    );
  }
  function view(): ReactNode {
    if (page === "combine")
      return <CombinePage items={builds} start={sources} auth={auth} />;

    if (page === "login" || page === "signup") {
      let reg = page === "signup";
      return (
        <form
          className="panel narrow"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await request({
                action: page,
                ...Object.fromEntries(new FormData(e.currentTarget)),
              })
            ) {
              let path = params.get("next") || (reg ? "/onboarding" : "/");
              go(
                /^\/[a-z0-9_/?=&.,%-]*$/i.test(path) && !path.startsWith("//")
                  ? path
                  : "/",
              );
            }
          }}
        >
          <h1>{reg ? "Join Remade" : "Sign in"}</h1>
          <p>
            {demo
              ? "Demo · fictional community. Use test credentials."
              : "Sign in with your email."}
          </p>
          {demo && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                const name = "judge" + Date.now();
                if (
                  await request({
                    action: "signup",
                    name,
                    email: name + "@example.com",
                    password: crypto.randomUUID(),
                  })
                ) {
                  let path = params.get("next") || "/";
                  go(
                    /^\/[a-z0-9_/?=&.,%-]*$/i.test(path) &&
                      !path.startsWith("//")
                      ? path
                      : "/",
                  );
                }
              }}
            >
              Try demo as a new maker →
            </button>
          )}
          {reg && <input required name="name" placeholder="Username" />}
          <input required type="email" name="email" placeholder="Email" />
          <input
            required
            type="password"
            name="password"
            minLength={8}
            placeholder="Password (8+ characters)"
          />
          <button className="primary">
            {reg ? "Create account" : "Sign in"}
          </button>{" "}
          <a href={(reg ? "/login" : "/signup") + location.search}>
            {reg ? "Sign in" : "Create account"}
          </a>
        </form>
      );
    }
    if (
      page === "create" ||
      id === "create" ||
      mode === "remake" ||
      mode === "edit"
    )
      return me ? (
        <Editor
          sources={builds.filter((x) => sources.includes(x.id))}
          owner={me}
          initial={
            mode === "edit" && b
              ? b
              : mode === "remake" && b
                ? {
                    ...blank,
                    parent: id,
                    community: b.community,
                    stack: b.stack,
                    status: software(b) ? "Work in Progress" : "Completed",
                    materials: b.materials,
                    category: b.category,
                    tools: b.tools,
                  }
                : {
                    ...blank,
                    community:
                      id === "software" ||
                      params.get("community") === "software"
                        ? "software"
                        : "hardware",
                    status:
                      page === "workshop"
                        ? params.get("type") === "collaboration"
                          ? "Collaboration request"
                          : "Discussion"
                        : id === "software"
                          ? "Abandoned"
                          : "Completed",
                    category: id === "software" ? "Developer Tools" : "Home",
                    license: id === "software" ? "Unknown" : "Attribution",
                    materials:
                      id === "hardware"
                        ? builds
                            .filter(
                              (x) => sources.includes(x.id) && !software(x),
                            )
                            .map((x) => x.materials)
                            .join(", ")
                        : "",
                    stack:
                      id === "software"
                        ? builds
                            .filter(
                              (x) => sources.includes(x.id) && software(x),
                            )
                            .map((x) => x.stack)
                            .join(", ")
                        : "",
                    parent: sources[0] || "",
                    extra: sources.slice(1).join(","),
                    cross: sources.length > 1 ? "Yes" : "",
                    relationship:
                      sources.length > 1 ? "Combined with" : "Remade from",
                    credit: params.get("credit") || "",
                    topic: page === "workshop",
                    title: q,
                  }
          }
          save={async (item) => {
            let result = await request({ action: "publish", item });
            if (result) {
              let x = result.items[0];
              if (
                data?.vision &&
                !item.topic &&
                confirm(
                  "Analyze public project fields with OpenAI? Repository code, README and photos are excluded.",
                )
              ) {
                try {
                  let result = await fetch("/api", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "analyze", target: x.id }),
                  });
                  if (!result.ok)
                    alert(
                      "AI unavailable. Deterministic matching remains active.",
                    );
                } catch {
                  alert("Using keyword matching.");
                }
              }
              go(x.topic || item.id ? url(x) : "/matches/" + x.id);
            }
            return !!result;
          }}
        />
      ) : (
        <a href={auth(location.pathname + location.search)}>
          Sign in to publish
        </a>
      );
    if (page === "matches" && b)
      return (
        <>
          <h1>Build published</h1>
          <a href={url(b)}>{b.title} →</a>
          {matches(b)}
        </>
      );
    if (page === "compare" && b)
      return (
        <>
          <h1>Compare builds</h1>
          {builds
            .filter((y) => y.id === q)
            .map((y) => (
              <Explanation key={y.id} a={b!} b={y} />
            ))}
          <select
            value={q}
            onChange={(e) => go("/compare/" + id + "?q=" + e.target.value)}
          >
            {builds
              .filter((x) => x !== b)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
          </select>
          <div className="compare">
            {[
              b,
              builds.find((x) => x.id === q) ||
                builds.find((x) => x !== b) ||
                b,
            ].map((x) => (
              <section key={x.id} className="panel">
                <img width="100%" src={x.photos[0]} alt="" />
                <h2>
                  <a href={url(x)}>{x.title}</a>
                </h2>
                {author(x.user)}
                {info(x)}
                {social(x.user, id)}
              </section>
            ))}
          </div>
        </>
      );
    if ((page === "build" || page === "workshop") && b) {
      let active =
        b.topic || (params.has("comments") && detail === "Overview")
          ? "Discussions"
          : mode === "lineage" && detail === "Overview"
            ? "Lineage"
            : detail;
      return (
        <>
          <section className="panel">
            <div className="row">
              <Badge x={b} />
              <strong>{b.status}</strong> · {b.license}
              {b.repo && (
                <a className="btn" href={b.repo}>
                  GitHub · External repository ↗
                </a>
              )}
            </div>
            <h1>{b.title}</h1>
            {b.repo && (
              <p>
                Shared for reference. Posting on Remade does not establish
                repository ownership.
              </p>
            )}
            {b.credit && (
              <a href={"/workshop/" + b.credit}>
                Inspired by {topics.find((t) => t.id === b!.credit)?.title}
              </a>
            )}
            {parents(b).map((k) => {
              let source = items.find((i) => i.id === k)!;
              return (
                <p key={k}>
                  <a href={url(source)}>
                    {b!.extra ? "Combined with" : b!.relationship}{" "}
                    {source.title} by @{source.user} ↗
                  </a>
                </p>
              );
            })}
            {b.change && <p>{b.change}</p>}
            {b.analysis && (
              <details>
                <summary>AI analysis · unverified</summary>
                {Object.entries(b.analysis).map(([k, v]) => (
                  <p key={k}>
                    {k} · {v}
                  </p>
                ))}
              </details>
            )}
            {software(b) && !b.repo && (
              <p>Manually documented project · No linked GitHub repository</p>
            )}
            {software(b) && !b.topic && (
              <Adoption x={b} d={data!} send={request} auth={auth} />
            )}
            <div className="row actions">
              {author(b.user)}
              {social(b.user, b.id)}
              {vote(id)}
              {save(b)}
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(location.href)
                    .then(() => alert("Link copied"))
                }
              >
                Share
              </button>
              {(b.user === me || b.maintainer === me) && (
                <a href={url(b) + "/edit"}>Edit</a>
              )}
              {b.topic ? (
                <a href={auth("/create/" + b.community + "?credit=" + id)}>
                  Build from discussion
                </a>
              ) : (
                <a href="#matches">Matches ↓</a>
              )}
              {allowed(b) && (
                <a className="btn" href={"/combine?parents=" + id}>
                  <Combine />
                  Combine
                </a>
              )}
              {allowed(b) && (
                <a className="primary" href={auth(url(b) + "/remake")}>
                  <GitFork />
                  Remake this build
                </a>
              )}
            </div>
            {!b.topic ? (
              tabs(
                software(b)
                  ? [
                      "Overview",
                      "README",
                      "Tech Stack",
                      "Tasks",
                      "Discussions",
                      "Remakes",
                      "Lineage",
                      "Contributors",
                      "Updates",
                    ]
                  : [
                      "Overview",
                      "Instructions",
                      "Materials",
                      "Discussions",
                      "Remakes",
                      "Lineage",
                    ],
                active,
                (t) => {
                  history.replaceState(null, "", url(b!));
                  D(t);
                  P(0);
                  set({ ...data! });
                },
              )
            ) : (
              <>
                <p>{b.summary}</p>
                {b.photos.map((p, i) => (
                  <img key={i} width="300" src={p} alt="Discussion" />
                ))}
                {b.status === "Poll" &&
                  b.tasks.split("\n").map((t, i) => (
                    <button
                      className="btn"
                      key={i}
                      onClick={() => act("poll", b!.id, t)}
                    >
                      {t} ·{" "}
                      {
                        events.filter(
                          (e) =>
                            e.kind === "poll" &&
                            e.target === id &&
                            e.body === t,
                        ).length
                      }
                    </button>
                  ))}
              </>
            )}
            {active === "README" && (
              <>
                <pre>{b.readme || "No README supplied."}</pre>
                {b.readme && (
                  <a
                    download="README.md"
                    href={
                      "data:text/plain;charset=utf-8," +
                      encodeURIComponent(b.readme)
                    }
                  >
                    Download README
                  </a>
                )}
              </>
            )}
            {active === "Tech Stack" && (
              <>
                {tags(b)}
                <p>
                  {b.specs} {b.hardware} {b.requirements}
                </p>
                <p>{b.activity}</p>
                <h3>Installation</h3>
                <pre>{b.steps}</pre>
              </>
            )}
            {active === "Updates" && (
              <>
                <p>{b.history}</p>
                {events
                  .filter((e) => e.kind === "history" && e.target === id)
                  .map((e) => (
                    <p key={e.id}>
                      {new Date(e.date).toLocaleDateString()} · {e.body}
                    </p>
                  ))}
              </>
            )}
            {active === "Contributors" &&
              [
                ...new Set([
                  b.user,
                  b.maintainer,
                  ...events
                    .filter((e) => e.kind === "interest" && e.target === id)
                    .map((e) => e.user),
                ]),
              ]
                .filter(Boolean)
                .map((u) => (
                  <p key={u}>
                    {author(u)}{" "}
                    {u === b!.user
                      ? "Creator"
                      : u === b!.maintainer
                        ? "Maintainer"
                        : "Interested"}
                  </p>
                ))}
            {active === "Tasks" &&
              b.tasks
                .split("\n")
                .filter(Boolean)
                .map((t) => (
                  <blockquote key={t}>
                    <b>{t}</b>
                    <p>
                      {b!.skills} · {b!.level}
                    </p>
                    <button
                      className="btn"
                      onClick={() => act("interest", id, t)}
                    >
                      {mine.some(
                        (e) =>
                          e.kind === "interest" &&
                          e.target === id &&
                          e.body === t,
                      )
                        ? "Withdraw interest"
                        : "I'm interested"}
                    </button>
                    {events
                      .filter(
                        (e) =>
                          e.kind === "interest" &&
                          e.target === id &&
                          e.body === t,
                      )
                      .map((e) => (
                        <span key={e.id}>{author(e.user)}</span>
                      ))}
                  </blockquote>
                ))}
            {active === "Overview" && (
              <div className="compare">
                <div>
                  {!software(b) && b.photos.length > 1 && (
                    <BeforeAfter photos={b.photos} />
                  )}
                  {!b.photos.length && <Preview x={b} />}
                  <img
                    width="100%"
                    src={b.photos[photo] || b.photos[0]}
                    alt=""
                  />
                  {b.photos.map((p, i) => (
                    <button key={i} onClick={() => P(i)}>
                      <img width="60" src={p} alt={"Photo " + (i + 1)} />
                    </button>
                  ))}
                </div>
                <div>
                  {info(b)}
                  <a href={"/compare/" + id}>Compare builds →</a>
                </div>
              </div>
            )}
            {active === "Materials" && info(b)}
            {active === "Instructions" && (
              <>
                <p>Tools · {b.tools}</p>
                {b.steps
                  .split("\n")
                  .filter(Boolean)
                  .map((s, i) => (
                    <label key={i}>
                      <input
                        type="checkbox"
                        checked={has("done", id + i)}
                        onChange={() => act("done", id + i)}
                      />{" "}
                      {i + 1}. {s}
                    </label>
                  ))}
              </>
            )}
            {active === "Lineage" && <Tree items={builds} b={b} />}
            {active === "Remakes" && grid(children(b))}
            {active === "Discussions" && (
              <>
                {compose("comment", id)}
                {comments(b)}
              </>
            )}
          </section>
          {!b.topic && matches(b)}
        </>
      );
    }
    let inventory = mine.filter((e) => e.kind === "inventory"),
      left = (e: (typeof events)[number]) =>
        remaining(
          +e.ref,
          mine.filter((x) => x.kind === "use" && x.target === e.target),
        ),
      stock = inventory
        .filter((e) => left(e) > 0)
        .map((e) => e.body)
        .join(", ");
    if (page === "inventory" || page === "discover") {
      let s = query || stock;
      return (
        <>
          <div className="panel narrow">
            <h1>
              {page === "inventory" ? "My Materials" : "What can I make?"}
            </h1>
            <p>
              Enter discarded materials, separated by commas. Matches use
              material names, regardless of quantity.
            </p>
            {data?.vision && me ? (
              <label>
                Identify materials with OpenAI · Upload a photo for analysis,
                then review the suggested names before saving
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    let f = e.target.files?.[0];
                    if (!f) return;
                    if (f.size > 4000000)
                      return alert("Choose a photo under 4 MB");
                    let r = new FileReader();
                    r.onload = async () => {
                      try {
                        let res = await fetch("/api", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "identify",
                            photo: r.result,
                          }),
                        });
                        let result = await res.json();
                        if (result.names) Q(result.names);
                        else alert(result.error || "No materials identified.");
                      } catch {
                        alert("Enter materials manually.");
                      }
                    };
                    r.readAsDataURL(f);
                  }}
                />
              </label>
            ) : (
              <small>
                Manual matching · Photo analysis requires sign-in and a
                configured OpenAI key.
              </small>
            )}
            <textarea
              placeholder="Two laptop fans, USB cable, scrap wood, cardboard"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <label>
              Quantity of this item or bundle
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => U(e.target.value)}
              />
            </label>
            <div className="row">
              <button
                className="primary"
                disabled={!query.trim()}
                onClick={async () => {
                  if (
                    await act("inventory", crypto.randomUUID(), query, quantity)
                  )
                    Q("");
                }}
              >
                Add to My Materials
              </button>
              <a
                href={auth(
                  "/workshop/create?q=" +
                    encodeURIComponent("What can I make with " + s + "?"),
                )}
              >
                Ask Workshop ↗
              </a>
            </div>
            {inventory.length > 0 && (
              <select value={project} onChange={(e) => B(e.target.value)}>
                <option value="">Select a completed build to record use</option>
                {builds
                  .filter((x) => x.user === me && x.status === "Completed")
                  .map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            )}
            {inventory.map((e) => (
              <p key={e.id}>
                {left(e)} × {e.body}{" "}
                {project && left(e) > 0 && (
                  <button
                    onClick={() => {
                      let n = prompt("How many did you use?", "1");
                      if (n) act("use", e.target, n, project);
                    }}
                  >
                    Record use
                  </button>
                )}
                <button onClick={() => act("inventory", e.target, "", e.ref)}>
                  Remove
                </button>
              </p>
            ))}
          </div>
          {s && (
            <>
              <h2>Compatible builds</h2>
              <div className="grid">
                {builds
                  .filter((x) => !software(x))
                  .sort((a, b) => coverage(s, b).score - coverage(s, a).score)
                  .slice(0, 9)
                  .map((x) => {
                    let c = coverage(s, x);
                    return card(
                      x,
                      <>
                        <b>{c.score}% material coverage</b>
                        <p>
                          Have · {c.have.join(", ") || "None"}
                          <br />
                          Missing · {c.missing.join(", ") || "None"}
                        </p>
                      </>,
                    );
                  })}
              </div>
            </>
          )}
        </>
      );
    }
    if (page === "messages") {
      let threads = mine
          .filter((e) => e.kind === "message")
          .concat(
            events.filter((e) => e.kind === "message" && e.target === me),
          ),
        ref = params.get("ref");
      return (
        <div className="panel narrow">
          <h1>Messages</h1>
          {[
            ...new Set(threads.map((e) => (e.user === me ? e.target : e.user))),
          ].map((u) => (
            <a className="btn" key={u} href={"/messages/" + u}>
              {u}
            </a>
          ))}
          {id ? (
            <>
              <h2>{author(id)}</h2>
              {threads
                .filter((e) => e.target === id || e.user === id)
                .sort((a, b) => a.date - b.date)
                .map((e) => (
                  <blockquote key={e.id}>
                    {e.user} · {new Date(e.date).toLocaleTimeString()}
                    <p>{e.body}</p>
                    <a href={"/build/" + e.ref}>
                      {items.find((x) => x.id === e.ref)?.title}
                    </a>
                  </blockquote>
                ))}
              <select
                value={share || ref || ""}
                onChange={(e) => S(e.target.value)}
              >
                <option value="">Share a build</option>
                {builds.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </select>
              {compose("message", id)}
              <button onClick={() => act("block", id)}>
                {has("block", id) ? "Unblock" : "Block"}
              </button>
            </>
          ) : (
            <p>Open a maker profile to start a conversation.</p>
          )}
        </div>
      );
    }
    if (page === "notifications")
      return (
        <div className="panel">
          <h1>Notifications</h1>
          {notices.map((e) => (
            <p key={e.id}>
              <a href={e.ref}>
                {e.user} {e.body}
              </a>
            </p>
          ))}
          {notices.length ? (
            <button onClick={() => request({ action: "read" })}>
              Clear all
            </button>
          ) : (
            "You’re all caught up."
          )}
        </div>
      );
    if (page === "settings" || page === "onboarding")
      return (
        <form
          className="panel narrow"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await act(
                "bio",
                me,
                String(new FormData(e.currentTarget).get("bio")),
              )
            )
              go("/");
          }}
        >
          <h1>Your maker profile</h1>
          <label>
            Public bio · languages, frameworks, hardware, tools, interests,
            GitHub profile and collaboration
            <textarea
              name="bio"
              defaultValue={mine.find((e) => e.kind === "bio")?.body}
            />
          </label>
          <button className="primary">Save</button> <a href="/">Skip</a>
        </form>
      );
    if (page === "impact")
      return (
        <>
          <h1>Reuse impact</h1>
          <Totals items={builds} events={events} />
          <h2>Reported material reuse</h2>
          <p>
            {demo ? "Fictional demo · " : ""} Completed builds only. Unknown
            weights excluded from totals.
          </p>
          <div className="compare">
            {["Community", "Personal"].map((t, i) => {
              let arr = builds.filter(
                (x) =>
                  !software(x) &&
                  x.status === "Completed" &&
                  (!i || x.user === me),
              );
              return (
                <div className="panel" key={t}>
                  <h2>{t}</h2>
                  <h1>{impact(arr, "Measured")} kg measured</h1>
                  <h3>{impact(arr, "Estimated")} kg estimated</h3>
                  <p>
                    {arr.length} builds · {new Set(arr.map((x) => x.user)).size}{" "}
                    makers · {arr.filter((x) => x.parent).length} remakes
                  </p>
                  {[...new Set(arr.map((x) => x.category))].map((c) => (
                    <p key={c}>
                      {c} · {arr.filter((x) => x.category === c).length}
                      <progress
                        value={arr.filter((x) => x.category === c).length}
                        max={arr.length}
                      />
                    </p>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      );
    if (page === "profile") {
      let u = id || me,
        arr = builds.filter((x) => x.user === u);
      return (
        <>
          <section className="panel">
            <h1>
              {avatar(u)} {u}
            </h1>
            <p>{events.find((e) => e.kind === "bio" && e.user === u)?.body}</p>
            <p>
              {count("follow", u)} followers · {arr.length} builds ·{" "}
              {arr.reduce((v, x) => v + votes(x), 0)} upvotes
            </p>
            <p>
              {arr.filter(software).length} software ·{" "}
              {arr.filter((x) => !software(x)).length} hardware ·{" "}
              {arr.filter((x) => x.parent).length} iterations ·{" "}
              {builds.filter((x) => x.maintainer === u).length} adopted
            </p>
            {social(u)}
            {u === me && <a href="/settings">Edit profile</a>}
          </section>
          {tabs(
            [
              "Overview",
              "Software",
              "Hardware",
              "Discussions",
              "Remakes",
              "Collaborations",
              "Collections",
              "Impact",
            ],
            detail,
            D,
          )}
          {detail === "Impact" ? (
            <Totals items={arr} events={events} />
          ) : detail === "Collections" && u !== me ? (
            <p>Private collection</p>
          ) : (
            grid(
              detail === "Collections"
                ? items.filter((x) => has("save", x.id))
                : detail === "Overview"
                  ? items.filter((x) => x.user === u)
                  : detail === "Discussions"
                    ? topics.filter((x) => x.user === u)
                    : detail === "Collaborations"
                      ? builds.filter(
                          (x) =>
                            x.maintainer === u || (x.user === u && x.extra),
                        )
                      : arr.filter((x) =>
                          detail === "Remakes"
                            ? x.parent
                            : x.community === detail.toLowerCase(),
                        ),
            )
          )}
        </>
      );
    }
    if (page === "collections")
      return (
        <>
          <h1>Saved builds & discussions</h1>
          {grid(items.filter((x) => has("save", x.id)))}
        </>
      );
    if (page === "workshop")
      return (
        <>
          <h1>Workshop</h1>
          <a className="primary" href={auth("/workshop/create")}>
            Start discussion
          </a>
          {grid(topics)}
        </>
      );
    let materials = [...new Set(builds.flatMap((x) => split(x.materials)))];
    if (page === "materials" && !id)
      return (
        <>
          <h1>Materials</h1>
          <a className="primary" href={auth("/inventory")}>
            My Materials
          </a>
          <div className="grid">
            {materials.map((m) => (
              <a
                className="panel"
                key={m}
                href={"/materials/" + encodeURIComponent(m)}
              >
                <Boxes /> {m} ↗
              </a>
            ))}
          </div>
        </>
      );
    let term = (id ? decodeURIComponent(id) : q).toLowerCase(),
      arr = items.filter(
        (x) =>
          (community
            ? x.community === community || x.cross === "Yes"
            : page === "materials"
              ? !software(x) && !x.topic
              : page === "search" ||
                ((scope === "All" || x.community === scope.toLowerCase()) &&
                  !has("mute", x.community))) &&
          (section === "Discussions"
            ? x.topic
            : section === "Repositories"
              ? !x.topic && software(x) && !!(x.repo || x.readme)
              : section === "Projects"
                ? !x.topic
                : section === "Devices"
                  ? !!(x.specs || x.devices)
                  : section === "Revived Projects"
                    ? x.status === "Revived"
                    : [
                          "Open for Adoption",
                          "Looking for Contributors",
                        ].includes(section)
                      ? x.status === section
                      : true) &&
          Object.values({ ...x, photos: [] })
            .join(" ")
            .toLowerCase()
            .includes(term) &&
          Object.entries(filter).every(
            ([k, v]) =>
              !v ||
              String(x[k as keyof Item])
                .toLowerCase()
                .includes(v.toLowerCase()),
          ),
      );
    let hot = (x: Item) =>
      trend(
        votes(x) + count("comment", x.id) * 2 + children(x).length * 4,
        x.date,
      );
    if (tab === "Following")
      arr = arr.filter(
        (x) => has("follow", x.user) || has("join", x.community),
      );
    if (tab === "Top") arr.sort((a, b) => votes(b) - votes(a));
    if (tab === "Needs Contributors")
      arr = arr.filter(
        (x) =>
          !!x.tasks ||
          /contributor|collaborat|adoption|need help/i.test(
            x.status + x.license,
          ),
      );
    if (tab === "Hot") arr.sort((a, b) => hot(b) - hot(a));
    if (tab === "Most Remade")
      arr.sort((a, b) => children(b).length - children(a).length);
    if (tab === "New") arr.sort((a, b) => b.date - a.date);
    if (tab === "For You" && me) {
      let s = stock + (mine.find((e) => e.kind === "bio")?.body || "");
      const relevance = (x: Item) =>
        Number(has("join", x.community)) * 25 +
        coverage(s, x).score +
        tokens(x.stack + " " + x.category).filter((t) => tokens(s).includes(t))
          .length *
          12;
      arr.sort((a, b) => relevance(b) - relevance(a));
    }
    return (
      <>
        {community ? (
          <>
            <section className={"communityHead " + community}>
              <div>
                <h1>
                  {sw ? <Code2 /> : <Cpu />} m/{community}
                </h1>
                <p>
                  {sw
                    ? "Abandoned repositories, unfinished ideas, and reusable code deserve a second life."
                    : "Turn discarded devices, forgotten components, and unwanted materials into something useful."}
                </p>
                <small>
                  {builds.filter((x) => x.community === community).length}{" "}
                  projects ·{" "}
                  {topics.filter((x) => x.community === community).length}{" "}
                  discussions ·{" "}
                  {
                    new Set(
                      items
                        .filter((x) => x.community === community)
                        .map((x) => x.user),
                    ).size
                  }{" "}
                  makers
                </small>
              </div>
              <div className="row">
                <button
                  className="primary"
                  onClick={() => act("join", community)}
                >
                  {has("join", community) ? "Leave" : "Join"}
                </button>
                <button className="btn" onClick={() => act("mute", community)}>
                  {has("mute", community) ? "Unmute" : "Mute"}
                </button>
              </div>
            </section>
            {tabs(
              sw
                ? [
                    "Feed",
                    "Repositories",
                    "Open for Adoption",
                    "Looking for Contributors",
                    "Discussions",
                    "Trending",
                    "Revived Projects",
                  ]
                : [
                    "Feed",
                    "Projects",
                    "Materials",
                    "Devices",
                    "What Can I Make?",
                    "Discussions",
                    "Trending",
                    "Most Remade",
                  ],
              section,
              (k) => {
                if (k === "Materials") return go("/materials");
                if (k === "What Can I Make?") return go("/discover");
                H(k);
                T(
                  k === "Trending"
                    ? "Hot"
                    : k === "Most Remade"
                      ? k
                      : "For You",
                );
                A({});
              },
            )}
            {section === "Discussions" && (
              <a
                className="primary"
                href={auth("/workshop/create?community=" + community)}
              >
                Start discussion
              </a>
            )}
          </>
        ) : !page ? (
          <>
            <section className="hero compact">
              <div>
                <h1>
                  Give good ideas a second life<span>.</span>
                </h1>
                <p>
                  Revive abandoned code, repurpose old hardware, and build on
                  what others started.
                </p>
                <div className="row">
                  <a className="primary" href="/explore">
                    Explore projects <ArrowRight />
                  </a>
                  <a className="btn" href="/discover">
                    <Sparkles />
                    What can I make?
                  </a>
                </div>
              </div>
              <img src="/fan.webp" alt="A salvaged fan becomes a desk cooler" />
            </section>
            <div className="scope">
              {demo && (
                <small className="demoFlag">Demo · fictional projects</small>
              )}
              {["All", "Software", "Hardware"].map((k) => (
                <button
                  key={k}
                  className={scope === k ? "active" : ""}
                  onClick={() => {
                    G(k);
                    A({});
                  }}
                >
                  {k === "Software" ? (
                    <Code2 />
                  ) : k === "Hardware" ? (
                    <Cpu />
                  ) : (
                    <LayoutGrid />
                  )}
                  {k}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1>
              {page === "search"
                ? "Search · " + q
                : id
                  ? decodeURIComponent(id)
                  : "Explore builds"}
            </h1>
            {page === "search" && (
              <div className="row">
                {users
                  .filter((u) => u.includes(term))
                  .map((u) => (
                    <span key={u}>{author(u)}</span>
                  ))}
                {topics
                  .filter((x) => x.title.toLowerCase().includes(term))
                  .slice(0, 4)
                  .map((x) => (
                    <a key={x.id} href={url(x)}>
                      {x.title}
                    </a>
                  ))}
              </div>
            )}
            <a href="/discover">What can I make? →</a>
          </>
        )}
        <div className="toolbar">
          {tabs(
            [
              "For You",
              "Hot",
              "New",
              "Top",
              "Following",
              "Most Remade",
              "Needs Contributors",
            ],
            tab,
            T,
          )}
          <div className="row">
            <button className="btn" onClick={() => F(!filters)}>
              <SlidersHorizontal />
              Filters
            </button>
            <div className="switch">
              <button
                aria-label="Grid"
                className={!list ? "active" : ""}
                onClick={() => L(false)}
              >
                <LayoutGrid />
              </button>
              <button
                aria-label="List"
                className={list ? "active" : ""}
                onClick={() => L(true)}
              >
                <List />
              </button>
            </div>
          </div>
        </div>
        {filters && (
          <div className="row">
            {[
              "category",
              "level",
              "status",
              "license",
              ...(sw || !community
                ? ["stack", "activity", "skills", "completion", "requirements"]
                : []),
              ...(!sw
                ? [
                    "materials",
                    "hours",
                    "cost",
                    "kg",
                    "tools",
                    "specs",
                    "hardware",
                  ]
                : []),
            ].map((k) => (
              <input
                key={k}
                placeholder={k === "stack" ? "Language or stack" : k}
                value={filter[k] || ""}
                onChange={(e) => A({ ...filter, [k]: e.target.value })}
              />
            ))}
            <button onClick={() => A({})}>Clear</button>
          </div>
        )}
        <div className="feed">
          <div>{grid(arr)}</div>
          <aside>
            <section className="panel">
              <h3>Communities</h3>
              {["software", "hardware"].map((k) => (
                <a className={"badge " + k} key={k} href={"/" + k}>
                  {k === "software" ? <Code2 /> : <Cpu />} m/{k}
                  <small>
                    {builds.filter((x) => x.community === k).length} projects
                  </small>
                </a>
              ))}
            </section>
            <section className="panel">
              <h3>
                <Flame color="#dc7435" /> Trending projects
              </h3>
              {builds
                .filter((x) => !community || x.community === community)
                .sort((a, b) => hot(b) - hot(a))
                .slice(0, 4)
                .map((x) => (
                  <a href={url(x)} key={x.id}>
                    {x.title}
                    <ArrowUpRight />
                  </a>
                ))}
            </section>
            <section className="panel">
              <h3>Discussions</h3>
              {topics
                .filter((x) => !community || x.community === community)
                .slice(0, 3)
                .map((x) => (
                  <a href={url(x)} key={x.id}>
                    {x.title}
                  </a>
                ))}
            </section>
            <a className="btn" href="/workshop">
              Workshop
            </a>
            <a className="btn" href="/materials">
              Materials
            </a>
            <a className="btn" href="/impact">
              <Leaf />
              Community impact
            </a>
          </aside>
        </div>
      </>
    );
  }
  return (
    <>
      <header>
        <nav>
          <a className="logo" href="/">
            <svg width="33" height="34" viewBox="0 0 32 32">
              <path fill="#22563e" d="M2 30V12L12 2h18L20 12h-8v18z" />
              <path fill="#78a47c" d="M2 12h10v10L2 30zM15 15h12L15 27z" />
            </svg>
            remade
          </a>
          {["Home", "Software", "Hardware", "Explore"].map((n, i) => (
            <a
              className={
                "navlink " +
                (page === (i ? n.toLowerCase() : "") ? "current" : "")
              }
              key={n}
              href={i ? "/" + n.toLowerCase() : "/"}
            >
              {
                [
                  <Home key="h" />,
                  <Code2 key="s" />,
                  <Cpu key="c" />,
                  <Compass key="e" />,
                ][i]
              }
              {n}
            </a>
          ))}
          <form action="/search" className="search">
            <Search />
            <input
              name="q"
              placeholder="Search projects, makers…"
              defaultValue={q}
            />
          </form>
          <button className="primary create" onClick={() => J(true)}>
            <Plus />
            Create
          </button>
          <a aria-label="Messages" href={auth("/messages")}>
            <MessageCircle />
          </a>
          <a aria-label="Notifications" href={auth("/notifications")}>
            <Bell />
            {notices.length || ""}
          </a>
          <button aria-label="Account" onClick={() => M(!menu)}>
            {me ? avatar(me) : <User />}
            <ChevronDown size={14} />
          </button>
          {menu && (
            <div className="menu panel">
              {me ? (
                <>
                  <a href={"/profile/" + me}>My profile</a>
                  <a href="/settings">Settings</a>
                  <button
                    onClick={async () => {
                      await request({ action: "logout" });
                      go("/");
                    }}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <a href="/login">Sign in / Register</a>
              )}
              <a href="/materials">Materials</a>
              <a href="/workshop">Workshop</a>
              <a href={auth("/inventory")}>My Materials</a>
              <a href={auth("/collections")}>Saved</a>
              <a href="/impact">Impact</a>
              <button
                onClick={() => {
                  localStorage.dark = document.body.classList.toggle("dark")
                    ? "1"
                    : "";
                }}
              >
                Toggle theme
              </button>
              {demo ? "Demo · fictional data" : ""}
            </div>
          )}
        </nav>
      </header>
      <main>
        {error}
        {view()}
        <footer>
          Remade · Give good ideas a second life.{" "}
          {demo ? "· Local demo with fictional data" : ""}
        </footer>
      </main>
      {choosing && (
        <Chooser
          community={community || b?.community || ""}
          auth={auth}
          close={() => J(false)}
        />
      )}
      <div className="mobile">
        <a href="/">
          <Home />
        </a>
        <a href="/explore">
          <Compass />
        </a>
        <a aria-label="Software" href="/software">
          <Code2 />
        </a>
        <a aria-label="Hardware" href="/hardware">
          <Cpu />
        </a>
        <button aria-label="Create" onClick={() => J(true)}>
          <Plus />
        </button>
        <a href={auth("/messages")}>
          <MessageCircle />
        </a>
        <a href={me ? "/profile/" + me : "/login"}>
          <User />
        </a>
      </div>
    </>
  );
}
