import { createClient } from "../lib/supabase/client";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Check, ChevronDown, FolderGit2, Link2 } from "lucide-react";
import { Avatar, Menu, SampleBadge } from "./social";
import { Totals } from "./community";
import { countOf, software, type Data, type Item } from "./model";
import styles from "./profile.module.css";

const primary = ["Overview", "Projects", "Discussions", "Remakes"];
const projects = ["Projects", "Software", "Hardware"];

type Props = {
  user: string;
  data: Data;
  detail: string;
  social: ReactNode;
  grid: (posts: Item[]) => ReactNode;
  saved: (post: Item) => boolean;
  change: (tab: string) => void;
};

function Following({ user, data }: Pick<Props, "user" | "data">) {
  // Sample makers have no rows to count; their number comes with the page.
  const known = data.counts?.["following:" + user];
  const hosted = data.auth?.mode === "supabase" && known === undefined;
  const [count, setCount] = useState<number | null>();

  useEffect(() => {
    if (!hosted) return;
    // Hosted events only include the viewer's reactions. Request just the public count.
    const controller = new AbortController();
    async function load() {
      try {
        const result = await createClient()
          .from("follows")
          .select(
            "follower:profiles!follows_follower_id_fkey!inner(username)",
            {
              count: "exact",
              head: true,
            },
          )
          .eq("follower.username", user)
          .abortSignal(controller.signal);
        if (!controller.signal.aborted) setCount(result.count);
      } catch {
        if (!controller.signal.aborted) setCount(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [hosted, user]);

  const total = hosted
    ? count
    : (known ?? data.events.filter((e) => e.kind === "follow" && e.user === user).length);
  return (
    <span>
      <strong>{total === undefined ? "…" : (total ?? "—")}</strong> following
    </span>
  );
}

export default function Profile({
  user,
  data,
  detail,
  social,
  grid,
  saved,
  change,
}: Props) {
  const { items, events } = data;
  const owner = user === data.me;
  const sample = data.profiles?.[user]?.sample;
  const viewer = owner ? data.auth?.viewer : undefined;
  const name = data.profiles?.[user]?.name || viewer?.displayName;
  const bio =
    events.find((e) => e.kind === "bio" && e.user === user)?.body.trim() ||
    viewer?.bio.trim();
  const website =
    viewer?.website &&
    /^https?:\/\//i.test(viewer.website) &&
    URL.canParse(viewer.website)
      ? new URL(viewer.website)
      : null;
  const builds = items.filter((x) => !x.topic);
  const published = items
    .filter((x) => x.user === user && !x.draft)
    .sort((a, b) => b.date - a.date);
  const work = published.filter((x) => !x.topic);
  const discussions = published.filter((x) => x.topic);
  const remakes = work.filter((x) => x.parent);
  const more = [
    "Collaborations",
    "Collections",
    "Impact",
    ...(owner ? ["Drafts"] : []),
  ];
  const nested = more.includes(detail);
  const tab = projects.includes(detail)
    ? "Projects"
    : nested || primary.includes(detail)
      ? detail
      : "Overview";
  const nav = useRef<HTMLElement>(null);

  function preview(title: string, target: string, posts: Item[]) {
    if (!posts.length) return null;
    return (
      <section className={styles.preview}>
        <div className={styles.heading}>
          <h2>{title}</h2>
          {posts.length > 3 && (
            <button
              aria-label={"View all " + target.toLowerCase()}
              onClick={() => {
                change(target);
                nav.current
                  ?.querySelector<HTMLButtonElement>(
                    `button[data-tab="${target}"]`,
                  )
                  ?.focus();
              }}
            >
              View all →
            </button>
          )}
        </div>
        {grid(posts.slice(0, 3))}
      </section>
    );
  }

  const empty = (
    <div className={styles.empty}>
      <FolderGit2 aria-hidden="true" />
      <h2>No projects yet</h2>
      <p>
        {owner
          ? "Share your first build to start your portfolio."
          : "Public builds will appear here."}
      </p>
      {owner ? (
        <a className="btn" href="/new">
          Create project
        </a>
      ) : (
        <a href="/explore">Explore projects →</a>
      )}
    </div>
  );

  function content() {
    switch (tab) {
      case "Overview":
        return (
          <>
            {!work.length && empty}
            {preview(
              "Recent projects",
              "Projects",
              work.filter((x) => !x.parent),
            )}
            {preview("Recent discussions", "Discussions", discussions)}
            {preview("Recent remakes", "Remakes", remakes)}
          </>
        );
      case "Projects":
        return (
          <>
            <div
              className={styles.filters}
              role="group"
              aria-label="Project type"
            >
              {projects.map((key) => (
                <button
                  key={key}
                  aria-pressed={detail === key}
                  onClick={() => change(key)}
                >
                  {key === "Projects" ? "All" : key}
                </button>
              ))}
            </div>
            {!work.length
              ? empty
              : grid(
                  detail === "Projects"
                    ? work
                    : work.filter((x) => x.community === detail.toLowerCase()),
                )}
          </>
        );
      case "Discussions":
        return grid(discussions);
      case "Remakes":
        return grid(remakes);
      case "Collaborations":
        return grid(
          builds.filter(
            (x) => x.maintainer === user || (x.user === user && x.extra),
          ),
        );
      case "Collections":
        return owner ? grid(items.filter(saved)) : <p>Private collection</p>;
      case "Drafts":
        return owner && grid(items.filter((x) => x.user === user && x.draft));
      case "Impact":
        return (
          <>
            <div className={styles.stats}>
              <span>
                <strong>{work.filter(software).length}</strong> software
                projects
              </span>
              <span>
                <strong>{work.filter((x) => !software(x)).length}</strong>{" "}
                hardware projects
              </span>
              <span>
                <strong>{remakes.length}</strong> iterations
              </span>
              <span>
                <strong>
                  {builds.filter((x) => x.maintainer === user).length}
                </strong>{" "}
                adopted projects
              </span>
            </div>
            <Totals items={work} events={events} />
          </>
        );
    }
  }

  return (
    <div className={styles.profile}>
      <header className={styles.header}>
        <Avatar user={user} size={80} />
        <div className={styles.identity}>
          <h1>{user}</h1>
          {name && name !== user && <span>{name}</span>}
          {sample && <SampleBadge />}
        </div>
        <div className={styles.about}>
          {bio && <p>{bio}</p>}
          {(website || viewer?.github || viewer?.location) && (
            <div className={styles.links}>
              {viewer?.location && <span>{viewer.location}</span>}
              {website && (
                <a href={website.href}>
                  <Link2 aria-hidden="true" />
                  {website.host}
                </a>
              )}
              {viewer?.github && (
                <a
                  href={
                    "https://github.com/" + encodeURIComponent(viewer.github)
                  }
                >
                  GitHub · @{viewer.github}
                </a>
              )}
            </div>
          )}
          <div className={styles.stats}>
            <span>
              <strong>{countOf(data, "follow", user)}</strong> followers
            </span>
            <Following key={user} user={user} data={data} />
            <span>
              <strong>{work.length}</strong> builds
            </span>
            <span>
              <strong>
                {work.reduce((sum, x) => sum + countOf(data, "vote", x.id), 0)}
              </strong>{" "}
              upvotes
            </span>
          </div>
          {sample && (
            <p className="note">
              A fictional maker with sample activity, so following and messages
              are off. You can remake the projects.
            </p>
          )}
        </div>
        <div className={styles.actions}>
          {owner ? (
            <a className="btn" href="/settings">
              Edit profile
            </a>
          ) : (
            social
          )}
        </div>
      </header>
      <nav className={styles.nav} ref={nav} aria-label="Profile">
        <div className={styles.primary}>
          {primary.map((key) => (
            <button
              data-tab={key}
              key={key}
              aria-pressed={tab === key}
              onClick={() => change(key)}
            >
              {key}
            </button>
          ))}
        </div>
        <Menu
          label={nested ? "More, " + tab + " selected" : "More"}
          className={nested ? styles.active : undefined}
          button={
            <>
              More <ChevronDown aria-hidden="true" />
            </>
          }
        >
          {(close) =>
            more.map((key) => (
              <button
                role="menuitemradio"
                className={styles.option}
                key={key}
                aria-checked={key === tab}
                onClick={() => {
                  close();
                  change(key);
                }}
              >
                {key}
                {key === tab && <Check aria-hidden="true" />}
              </button>
            ))
          }
        </Menu>
      </nav>
      {nested && <h2 className={styles.section}>{tab}</h2>}
      {content()}
    </div>
  );
}
