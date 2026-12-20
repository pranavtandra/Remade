"use client";
import {Reaction,Author,Avatar} from './social'
import Board,{Post,Empty,Labels,} from './board'
import Shell from './shell'
import {Inbox,Notifications} from './inbox'
import Project,{Matches,Facts} from './project'
import {Thumbnail} from './art'

import { software, asCommunity, draftDefaults, countOf, safeDecode, type Community } from "./model";
import { safeNext } from "../lib/redirect";
import { SignIn, SignUp, ForgotPassword, ResetPassword, ProfileForm, AccountSettings, signOut, type ProfileInput } from "./auth";
import { createClient } from "../lib/supabase/client";
import { setProfiles } from "./social";
import {
  CombinePage,
  Explanation,
  Totals,
} from "./community";
import { useState, useEffect, isValidElement, type ReactNode } from "react";
import { Boxes } from "lucide-react";
import {
  blank,
  remaining,
  type Data,
  type Item,
  split,
  coverage,
  impact,
} from "./model";
import Editor from "./editor";
import { applyTheme, followSystemTheme } from "./theme";

const url = (b: Item) => (b.topic ? "/workshop/" : "/build/") + b.id;
export default function Page() {
  let [data, set] = useState<Data>(),
    [detail,D]=useState(()=>typeof location==='undefined'?'Overview':new URLSearchParams(location.search).get('tab')||'Overview'),
    [quantity, U] = useState("1"),
    [project, B] = useState(""),
    [query, Q] = useState(""),
    [limit, N] = useState(9),

    [error, E] = useState("");
  async function request(payload: object = {}): Promise<Data | undefined> {
    try {
      let res = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({path:location.pathname+location.search,...payload,...(["/","/software","/hardware","/explore","/search","/topics"].includes(location.pathname)?{board:location.pathname+location.search}:{})}),
        }),
        d = await res.json();
      if (!res.ok || d.error) {
        E(d.error || "Service temporarily unavailable. Please try again.");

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
    applyTheme();
    return followSystemTheme();
  }, []);
  useEffect(() => {
    void request();
  }, []);
  // Live updates: Supabase Realtime for messages and notifications, polling as the demo fallback.
  const live = data?.auth?.viewer?.id;
  useEffect(() => {
    if (!data) return;
    const messages = location.pathname.startsWith("/messages");
    if (data.auth?.mode === "supabase") {
      if (!live) return;
      const sb = createClient();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const refresh = () => {
        clearTimeout(timer);
        timer = setTimeout(() => void request(), 300);
      };
      const channel = sb.channel("live:" + live)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: "recipient_id=eq." + live }, refresh);
      if (messages) channel.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, refresh);
      channel.subscribe();
      // A slow poll covers dropped Realtime connections.
      const poll = messages ? setInterval(() => { if (!document.hidden) void request(); }, 30000) : undefined;
      return () => { clearTimeout(timer); clearInterval(poll); void sb.removeChannel(channel); };
    }
    if (!messages) return;
    const poll = setInterval(() => {
      if (!document.hidden) void request();
    }, 8000);
    return () => clearInterval(poll);
  }, [!!data, live]);
  if(!data)return <Loading error={error} retry={()=>void request()}/>
  let { demo, me, items, events } = data,
    supa = data.auth?.mode === "supabase",
    viewer = data.auth?.viewer,
    [, page, id = "", mode] = location.pathname.split("/"),
    params = new URLSearchParams(location.search),
    // Community for a new draft: /create/<community> or /new?community=<community>
    draftCommunity: Community = asCommunity(id) ?? asCommunity(params.get("community")) ?? "hardware",
    community = ["software", "hardware"].includes(page) ? page : "",
    sources = split(params.get("parents") || ""),
    q = params.get("q") || "",
    builds = items.filter((x) => !x.topic),
    topics = items.filter((x) => x.topic),
    b = items.find((i) => i.id === id),
    mine = events.filter((e) => e.user === me),
    notices = events.filter((e) => e.kind === "notice" && e.target === me && !e.read);
  setProfiles(data.profiles);
  function go(path: string) {
    location.href = path;
  }
  function auth(path: string) {
    return me ? path : "/login?next=" + encodeURIComponent(path);
  }
  function act(kind: string, target: string, body = "", ref = "") {
    if (!me) {
      // Come back to the same feed position after signing in.
      try { sessionStorage.restoreFeed = location.pathname + location.search; } catch {}
      go(auth(location.pathname + location.search));
      return;
    }
    return request({ action: "event", kind, target, body, ref });
  }
  const count = (kind: string, target: string) => countOf(data!, kind, target);
  const has = (kind: string, target: string) =>
    mine.some((e) => e.kind === kind && e.target === target);
  const votes = (x: Item) => count("vote", x.id);
  const a={act,has,me,auth,...(supa?{request}:{})}
  function author(u:string){return <Author user={u}/>}
  function social(u: string, ref = "") {
    return u === me ? null : (
      <>
        <Reaction a={a} id={u} kind="follow"/>
        <a className="btn" href={auth("/messages/" + u + "?ref=" + ref)}>
          Message
        </a>
      </>
    );
  }
function card(x:Item,extra?:ReactNode){return <Post key={x.id} x={x} a={a} items={builds} votes={votes(x)} replies={count('comment',x.id)} extra={extra}/>}
  function grid(arr: Item[]) {
    return arr.length ? (
      <>
        <div className="posts list">
          {arr.slice(0, limit).map((x) => card(x))}
        </div>
        {arr.length > limit && (
          <button className="load" onClick={() => N(limit + 9)}>Load more</button>
        )}
      </>
    ) : (
      <Empty><p>{page==="collections"?"Nothing saved yet. Save a project to come back to it.":detail==="Remakes"?"Be the first to take this project further.":"Nothing here yet."}</p><a href="/explore">Explore projects →</a></Empty>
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
  function view(): ReactNode {
    const accountPages = ["login", "signup", "forgot-password", "reset-password", "onboarding"];
    if (supa && viewer && !viewer.usernameConfirmed && !accountPages.includes(page)) {
      go("/onboarding?next=" + encodeURIComponent(location.pathname + location.search));
      return null;
    }
    if (supa && !me && ["messages", "notifications", "collections", "inventory", "settings", "onboarding", "new", "create"].includes(page)) {
      go(auth(location.pathname + location.search));
      return null;
    }
    if (supa && (page === "login" || page === "signup") && me) {
      go(safeNext(params.get("next")));
      return null;
    }
    if (supa && page === "login") return <SignIn providers={data!.auth!.providers} />;
    if (supa && page === "signup") return <SignUp providers={data!.auth!.providers} />;
    if (supa && page === "forgot-password") return <ForgotPassword />;
    if (supa && page === "reset-password") return <ResetPassword signedIn={!!me} />;
    if (supa && viewer && (page === "settings" || page === "onboarding")) {
      const saveProfile = async (profile: ProfileInput) => !!(await request({ action: "profile", profile }));
      return page === "onboarding" ? (
        <ProfileForm viewer={viewer} providers={data!.auth!.providers} onboarding save={saveProfile} />
      ) : (
        <>
          <ProfileForm viewer={viewer} providers={data!.auth!.providers} onboarding={false} save={saveProfile} />
          <AccountSettings viewer={viewer} />
        </>
      );
    }
    if(page==="new"&&!me)return <a href={auth(location.pathname+location.search)}>Sign in</a>; if (page === "combine")
      return <CombinePage items={builds} start={sources} auth={auth} />;

    if (page === "login" || page === "signup") {
      let reg = page === "signup";
      return (
        <form
          className="panel narrow auth"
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
              className="btn wide"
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
          {demo && <div className="divider">or</div>}
          {reg && <input required name="name" placeholder="Username" />}
          <input required type="email" name="email" placeholder="Email" />
          <input
            required
            type="password"
            name="password"
            minLength={8}
            placeholder="Password (8+ characters)"
          />
          <button className="primary wide">
            {reg ? "Create account" : "Sign in"}
          </button>
          <p className="switch">
            {reg ? "Already have an account? " : "New to Remade? "}
            <a href={(reg ? "/login" : "/signup") + location.search}>
              {reg ? "Sign in" : "Create account"}
            </a>
          </p>
        </form>
      );
    }
    if (
      page === "new" || page === "create" ||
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
                    community: draftCommunity,
                    ...draftDefaults(draftCommunity, page === "workshop" ? (params.get("type") === "collaboration" ? "Collaboration request" : "Discussion") : "Project"),
                    materials:
                      draftCommunity === "hardware"
                        ? builds
                            .filter(
                              (x) => sources.includes(x.id) && !software(x),
                            )
                            .map((x) => x.materials)
                            .join(", ")
                        : "",
                    stack:
                      draftCommunity === "software"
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
                    title: q,
                  }
          }
          saveDraft={supa ? async (item) => {
            let result = await request({ action: "draft", item });
            if (result) go("/profile/" + me + "?tab=Drafts");
            return !!result;
          } : undefined}
          remove={supa && mode === "edit" && b && b.user === me ? async () => {
            if (await request({ action: "delete", target: b!.id })) go("/profile/" + me);
          } : undefined}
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
          <section className="panel published"><p className="note">Build published</p><h1><a href={url(b)}>{b.title} →</a></h1><p>Here are builds and makers related to yours. Message them, compare notes or propose a collaboration.</p></section>
          <Matches x={b} builds={builds} a={a} limit={6}/>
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
            aria-label="Compare with"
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
                <div className="thumb wide"><Thumbnail x={x}/></div>
                <h2>
                  <a href={url(x)}>{x.title}</a>
                </h2>
                {author(x.user)}
                <p>{x.summary}</p>
                <Labels x={x}/>
                <Facts x={x}/>
                {social(x.user, id)}
              </section>
            ))}
          </div>
        </>
      );
    if ((page === "build" || page === "workshop") && b) return <Project key={b.id} b={b} d={data!} a={a} request={request} mode={mode}/>;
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
              <div className="posts list">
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
    if(page==="messages")return <Inbox d={data!} id={id} a={a}/>
if(page==="notifications")return <Notifications d={data!} a={a} read={()=>request({action:"read"})} markRead={supa?(id?:string)=>request({action:"read",target:id}):undefined} clearRead={supa?()=>request({action:"clear"}):undefined}/>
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
      let u = safeDecode(id) || me,
        drafts = items.filter((x) => x.user === u && x.draft),
        arr = builds.filter((x) => x.user === u && !x.draft);
      return (
        <>
          <section className="panel">
            <h1>
              <Avatar user={u}/> {u}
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
              ...(u === me && drafts.length ? ["Drafts"] : []),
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
              detail === "Drafts"
                ? drafts
                : detail === "Collections"
                ? items.filter((x) => has("save", x.id))
                : detail === "Overview"
                  ? items.filter((x) => x.user === u && !x.draft)
                  : detail === "Discussions"
                    ? topics.filter((x) => x.user === u && !x.draft)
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
    if(page==='materials'&&id)return <><h1>{safeDecode(id)}</h1>{grid(builds.filter(x=>x.materials.toLowerCase().includes(safeDecode(id).toLowerCase())))}</>
if (page === "topics" && data?.board) return <Topics topics={data.board.popular} />;
return data?.board?<Board d={data} a={a} reload={()=>request()}/>:<Empty><a href="/">This page is unavailable. Return home →</a></Empty>
}
const node = view();
  const full = isValidElement(node) && (node.type === Board || node.type === Project || node.type === Inbox);
  const messages = notices.filter((e) => e.ref?.startsWith("/messages")).length;
  return (
    <Shell
      me={me}
      page={page}
      q={q}
      newPost={"/new?community=" + (community || b?.community || "hardware")}
      auth={auth}
      counts={{ messages, notices: notices.length }}
      demo={!!demo}
      signOut={async () => {
        if (supa) {
          if (!(await signOut())) return E("Could not sign out. Please try again.");
        } else if (!(await request({ action: "logout" }))) return;
        go("/");
      }}
      error={error && <div role="alert" className="error">{error} <button onClick={() => E("")}>Dismiss</button></div>}
      full={full}
    >
      {full ? node : <div className="page">{node}</div>}
    </Shell>
  );
}

/** First paint while the page data loads: the same frame and row shapes as the feed, so nothing jumps. */
function Loading({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="app" aria-busy={!error}>
      <aside className="sidebar" aria-hidden="true"><div className="sidebar-head"><span className="wordmark">remade</span></div></aside>
      <div className="workspace">
        <header className="topbar"><div className="finder skeleton-bar" /></header>
        <main className="content">
          {error ? (
            <div role="alert" className="error">{error} <button onClick={retry}>Retry</button></div>
          ) : (
            <div className="posts list loading-rows">
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="post skeleton-post"><span className="thumb" /><span><i /><i /><i /></span></div>)}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/** Searchable directory of every project topic (tag), most used first. */
function Topics({ topics }: { topics: [string, number][] }) {
  const [filter, F] = useState("");
  const shown = topics.filter(([t]) => t.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <>
      <h1>Topics</h1>
      <input className="topic-filter" type="search" aria-label="Filter topics" placeholder="Filter topics" value={filter} onChange={(e) => F(e.target.value)} />
      {shown.length ? (
        <ol className="topics directory">
          {shown.map(([t, n], i) => (
            <li key={t}><a href={"/search?tag=" + encodeURIComponent(t)}><span className="rank">{i + 1}</span><span className="topic">{t}</span><span className="uses">{n.toLocaleString()} {n === 1 ? "post" : "posts"}</span></a></li>
          ))}
        </ol>
      ) : (
        <Empty><p>No topics match “{filter}”.</p></Empty>
      )}
    </>
  );
}
