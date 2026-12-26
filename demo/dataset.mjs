// Turns demo/content into the records the app stores: people, posts, comments, votes, follows and task
// interest. Pure and deterministic: the same `now` gives the same dataset, and ids never depend on time.
import { createHash } from "node:crypto";
import { blank, projectStatuses, topicCategories, isTopicType, USERNAME_PATTERN } from "../app/model.ts";
import { people, VOTERS, voterName, follows } from "./content/people.mjs";
import { hardware } from "./content/hardware.mjs";
import { software } from "./content/software.mjs";
import { comments as threads, accepted } from "./content/comments.mjs";

const HOUR = 3600000;
const DAY = 24 * HOUR;

/** Every demo record's id starts with this, so cleanup can recognise demo data without this file's content. */
export const PREFIX = "dec0de00-";
/** Reserved top-level domain (RFC 2606): mail to these addresses can never be delivered. */
export const EMAIL_DOMAIN = "demo.remade.invalid";
export const isDemoId = (id) => typeof id === "string" && id.startsWith(PREFIX);

const hash = (...key) => createHash("sha256").update(key.join("\u0000")).digest("hex");
/** Identifies what is written in demo/content, so other changes to the app do not count as an edit. */
export const contentHash = () => hash(JSON.stringify({ people, VOTERS, follows, hardware, software, threads, accepted }));
/** A stable, valid UUID (version 8) for a key such as ("post", "nas"). */
export function demoId(...key) {
  const h = hash(...key);
  return PREFIX + h.slice(0, 4) + "-8" + h.slice(4, 7) + "-8" + h.slice(7, 10) + "-" + h.slice(10, 22);
}
/** A stable number in [0, 1) for a key. */
const chance = (...key) => parseInt(hash(...key).slice(0, 12), 16) / 2 ** 48;
const shuffled = (list, ...key) =>
  list.map((x) => [chance(...key, x), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

function invalid(message) {
  throw new Error("Demo content: " + message);
}

function buildPosts(now) {
  const source = [
    ...hardware.map((p) => ({ ...p, community: "hardware" })),
    ...software.map((p) => ({ ...p, community: "software" })),
  ];
  const byKey = new Map(source.map((p) => [p.key, p]));
  if (byKey.size !== source.length) invalid("duplicate post key");
  return source.map(({ key, days, votes, photos, parents = [], ...fields }) => {
    for (const name of Object.keys(fields)) if (!(name in blank)) invalid(`${key} has unknown field ${name}`);
    if (!people[fields.user]) invalid(`${key} has unknown author ${fields.user}`);
    if (days <= 0 || days > 90) invalid(`${key} is outside the last 90 days`);
    const allowed = fields.topic ? topicCategories[fields.community] : projectStatuses[fields.community];
    if (!allowed.includes(fields.topic ? fields.category : fields.status)) invalid(`${key} has an unknown status or category`);
    if (fields.topic && !isTopicType(fields.community, fields.status)) invalid(`${key} has an unknown post type`);
    for (const p of parents) {
      const parent = byKey.get(p);
      if (!parent || parent.topic) invalid(`${key} has unknown source ${p}`);
      if (parent.days <= days) invalid(`${key} is older than its source ${p}`);
      if (parent.license === "No remakes" || parent.permission === "Ask first") invalid(`${p} does not allow remakes`);
    }
    if (parents.length && !fields.change) invalid(`${key} does not say what changed`);
    const [parent = "", ...extra] = parents.map((p) => demoId("post", p));
    return {
      key,
      votes,
      item: {
        ...blank,
        // The editor's hardware defaults do not apply to software or discussions.
        ...(fields.community === "software" || fields.topic ? { hours: "", cost: "", level: "" } : {}),
        ...fields,
        id: demoId("post", key),
        parent,
        extra: extra.join(","),
        relationship: parents.length > 1 ? "Combined with" : "Remade from",
        photos: photos.map((n) => `/${n}.webp`),
        date: Math.round(now - days * DAY),
      },
    };
  });
}

/** Lays a thread out in time: comments arrive after the post, replies after what they answer, none in the future. */
function buildComments(posts, now) {
  const list = [];
  const postByKey = new Map(posts.map((p) => [p.key, p]));
  for (const [key, thread] of Object.entries(threads)) {
    const post = postByKey.get(key) ?? invalid(`comments for unknown post ${key}`);
    const { item } = post;
    const age = now - item.date;
    const span = Math.min(age * 0.6, 10 * DAY);
    const walk = (nodes, parent, path) => {
      let previous = parent ? parent.date : item.date;
      nodes.forEach(([user, body, ...replies], i) => {
        if (!people[user]) invalid(`unknown commenter ${user} on ${key}`);
        const at = [...path, i];
        const left = now - previous;
        // Front-loaded for top-level comments; within a day or so for replies, longer when following up on yourself.
        const wait = parent
          ? Math.min((user === parent.user ? 3 * DAY : 0) + (0.5 + 29 * chance("reply", key, ...at) ** 2) * HOUR, left * 0.35)
          : Math.min((span / nodes.length) * (0.25 + chance("comment", key, ...at)), left * 0.5);
        const comment = {
          id: demoId("comment", key, at.join(".")), post: item.id, user, body,
          parent: parent?.id ?? "", date: Math.round(previous + Math.max(wait, 1000)),
        };
        previous = comment.date;
        list.push(comment);
        walk(replies, comment, at);
      });
    };
    walk(thread, null, []);
    if (accepted[key]) post.accepted = demoId("comment", key, accepted[key].join("."));
  }
  const ids = new Set(list.map((c) => c.id));
  for (const key of Object.keys(accepted)) if (!ids.has(postByKey.get(key)?.accepted)) invalid(`unknown accepted answer on ${key}`);
  return list.sort((a, b) => a.date - b.date);
}

const names = Object.keys(people);
const voters = Array.from({ length: VOTERS }, (_, i) => voterName(i));
export const demoUsernames = [...names, ...voters];

export function dataset(now = Date.now()) {
  for (const u of demoUsernames) if (!USERNAME_PATTERN.test(u)) invalid(`username ${u} is not allowed`);
  const users = [
    ...names.map((username, i) => {
      const [name, bio, location, interests, communities] = people[username];
      return { username, name, bio, location, interests, communities, joined: Math.round(now - (95 + i * 9) * DAY) };
    }),
    ...voters.map((username, i) => ({
      username, name: "Demo voter " + (i + 1), bio: "Automated demo account. Not a real person.",
      location: "", interests: [], communities: [], joined: Math.round(now - (91 + (i % 60)) * DAY),
    })),
  ].map((u) => ({ ...u, id: demoId("user", u.username), email: `${demoId("user", u.username)}@${EMAIL_DOMAIN}`, voter: !people[u.username] }));

  const posts = buildPosts(now);
  const comments = buildComments(posts, now);

  // One vote per account. People who joined the thread vote first, then other members, then voter accounts.
  const votes = posts.flatMap(({ key, votes: total, item }) => {
    const talked = [...new Set(comments.filter((c) => c.post === item.id).map((c) => c.user))].filter((u) => u !== item.user);
    const others = shuffled(names.filter((u) => u !== item.user && !talked.includes(u)), "vote", key);
    const members = [...talked, ...others.slice(0, Math.ceil(others.length * Math.min(1, total / 150)))];
    const pool = [...members, ...shuffled(voters, "vote", key)];
    if (total > pool.length) invalid(`${key} needs more voter accounts`);
    return pool.slice(0, total).map((user) => ({
      id: demoId("vote", key, user), user, target: item.id,
      // Most votes arrive early, with a long tail up to now.
      date: Math.round(item.date + (now - item.date) * chance("vote-time", key, user) ** 2.2),
    }));
  });
  const postById = new Map(posts.map((p) => [p.item.id, p]));
  const commentVotes = comments.flatMap((c) => {
    const reach = Math.sqrt(postById.get(c.post).votes) * (c.parent ? 0.9 : 2.2);
    const pool = shuffled(demoUsernames.filter((u) => u !== c.user), "comment-vote", c.id);
    return pool.slice(0, Math.floor(reach * chance("comment-reach", c.id) ** 2)).map((user) => ({
      id: demoId("comment-vote", c.id, user), user, target: c.id,
      date: Math.round(c.date + (now - c.date) * chance("comment-vote-time", c.id, user) ** 2),
    }));
  });
  const followList = Object.entries(follows).flatMap(([user, targets]) =>
    targets.map((target) => {
      if (!people[user] || !people[target] || user === target) invalid(`bad follow ${user} → ${target}`);
      return { id: demoId("follow", user, target), user, target, date: Math.round(now - chance("follow", user, target) * 85 * DAY) };
    }));
  // Some of the people discussing a software project have put their name on one of its open tasks.
  const interests = posts.flatMap(({ key, item }) => {
    const tasks = item.community === "software" && !item.topic ? item.tasks.split("\n").map((t) => t.trim()).filter(Boolean) : [];
    if (!tasks.length) return [];
    return [...new Set(comments.filter((c) => c.post === item.id && c.user !== item.user).map((c) => c.user))]
      .filter((user) => chance("interest", key, user) < 0.4)
      .map((user) => ({
        id: demoId("interest", key, user), user, target: item.id, task: tasks[Math.floor(chance("task", key, user) * tasks.length)],
        date: Math.round(item.date + (now - item.date) * (0.2 + 0.6 * chance("interest-time", key, user))),
      }));
  });
  return { now, users, posts, comments, votes, commentVotes, follows: followList, interests };
}
