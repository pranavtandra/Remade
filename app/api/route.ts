import {boardData,lookup} from "../board-data"
import { analyze } from "../analysis";
import { repository } from "../github";
import { lines, isGithubRepo, parents, allowed, software, threadKey, conversationRef, isNoticeType, type NoticeType } from "../model";
import { identify } from "../identify";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  blank,
  remaining,
  validParent,
  visible,
  type EventRow,
  split,
} from "../model";
import { runtimeBackend, unavailable } from "../../lib/supabase/runtime";
import { handleSupabase } from "../../lib/server/api";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length")) > 9000000
  )
    return new Response(null, { status: 400 });
  // Cross-site requests are refused: JSON bodies already require a CORS preflight, and this also checks Origin.
  const origin = req.headers.get("origin");
  if (origin) {
    let same = false;
    try {
      same = new URL(origin).host === (req.headers.get("x-forwarded-host") || new URL(req.url).host);
    } catch {}
    if (!same) return new Response(null, { status: 403 });
  }
  let config;
  try {
    config = runtimeBackend();
  } catch (e) {
    return unavailable("configuration", e);
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body))
    return Response.json({ error: "Invalid request" }, { status: 400 });
  if (config.mode === "supabase") {
    try {
      return await handleSupabase(body as Record<string, unknown>);
    } catch (e) {
      return unavailable("request", e);
    }
  }
  let c = await cookies(),
    token = c.get("session")?.value || "",
    p = body,
    { action: a } = p;
  function fail(error: string) {
    return Response.json({ error }, { status: 400 });
  }
  let state;
  try {
    state = (await import("../local")).local(c, token, p);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Sign in failed");
  }
  let { me, d, save } = state;
  if (a && !["login", "signup", "logout"].includes(a)) {
    if (!me) return fail("Please sign in.");
    if (a === "analyze") {
      let x = d.items.find(
        (i) => i.user === me && i.id === p.target && !i.topic,
      );
      if (!x || !process.env.OPENAI_API_KEY)
        return fail("Analysis unavailable.");
      let result = await analyze(x);
      if (!result.vector && !Object.keys(result.analysis || {}).length)
        return fail("Analysis unavailable. Keyword matching remains active.");
      const fresh = (await import("../local")).local(c, token, {});
      let latest = fresh.d.items.find((i) => i.id === x.id);
      if (!latest || JSON.stringify(latest) !== JSON.stringify(x))
        return fail("Project changed. Retry analysis.");
      Object.assign(latest, result);
      if (!(await fresh.save(fresh.d))) return fail("Please retry analysis.");
      return Response.json({ ok: true });
    }
    if (a === "github") return repository(p.url, p.token);
    if (a === "identify") return identify(p.photo);
    let id = randomUUID(),
      date = Date.now();
    // The type is stored on the notice; preferences match it exactly, never the notice text.
    function notice(target: string, body: string, ref: string, type: NoticeType) {
      if(d.events.some(x=>x.user===target&&((x.kind==="silence"&&x.target===threadKey(ref))||(x.kind==="preference"&&x.target===type)||(["quiet","block"].includes(x.kind)&&x.target===me))))return
      if (target && target !== me)
        d.events.unshift({
          id: randomUUID(),
          user: me,
          target,
          kind: "notice",
          body,
          ref,
          date,
          type,
        });
    }
    if (a === "adopt" || a === "decision" || a === "resume") {
      let project = d.items.find(
        (x) => x.id === p.target && software(x) && !x.topic,
      );
      if (!project) return fail("Unknown software project.");
      const link = "/build/" + project.id;
      let record = {
        id,
        user: me,
        date,
        target: project.id,
        ref: "",
        kind: "history",
        body: "",
      };
      if (a === "adopt") {
        if (
          project.status !== "Open for Adoption" ||
          project.maintainer ||
          project.user === me ||
          !z.string().trim().min(20).max(4000).safeParse(p.body).success ||
          d.events.some(
            (x) =>
              x.kind === "application" &&
              x.target === project.id &&
              x.user === me &&
              !x.ref,
          )
        )
          return fail("Invalid or pending application.");
        record.kind = "application";
        record.body = p.body;
        notice(project.user, "requested adoption of " + project.title, link, "adoption");
      } else if (a === "resume") {
        if (project.maintainer !== me || project.status === "Revived")
          return fail("Only the adopted maintainer can resume.");
        project.status = "Revived";
        record.body = "Development resumed by " + me;
        notice(project.user, record.body, link, "adoption");
      } else {
        let application = d.events.find(
          (x) =>
            x.id === p.ref &&
            x.target === project.id &&
            x.kind === "application" &&
            !x.ref,
        );
        if (
          project.user !== me ||
          !application ||
          project.maintainer ||
          !["Accept", "Decline"].includes(p.body)
        )
          return fail("Invalid adoption decision.");
        application.ref = p.body;
        notice(
          application.user,
          p.body === "Accept"
            ? "accepted your adoption request"
            : "declined your adoption request",
          link,
          "adoption",
        );
        if (p.body === "Accept") {
          for (const other of d.events)
            if (other.kind === "application" && other.target === project.id && !other.ref) other.ref = "Decline";
          project.maintainer = application.user;
          project.status = "Work in Progress";
          record.body = application.user + " became maintainer on Remade.";
          record.ref = "adopt";
        } else record.body = "";
      }
      if (record.body) d.events.unshift(record);
    } else if (a === "publish") {
      let parsed = z
        .object({
          ...Object.fromEntries(
            Object.keys(blank)
              .filter((k) => !["date", "topic", "photos"].includes(k))
              .map((k) => [k, z.string().max(6000)]),
          ),
          topic: z.boolean(),
          photos: z
            .array(
              z
                .string()
                .regex(
                  /^(?:\/\d+\.webp|data:image\/(?:jpeg|webp|png);base64,[a-zA-Z0-9+/=]+)$/,
                ),
            )
            .max(6),
        })
        .safeParse(p.item);
      if (!parsed.success) return fail("Check fields and photos.");
      let b = parsed.data as unknown as typeof blank,
        old = d.items.find((i) => i.id === b.id),
        parent = d.items.find((i) => i.id === b.parent);
      if (
        !["software", "hardware"].includes(b.community) ||
        (!!b.extra && !b.parent) ||
        parents(b).length !== new Set(parents(b)).size ||
        parents(b).some(
          (k) =>
            !validParent(d.items, b.id, k) ||
            (!old && !allowed(d.items.find((i) => i.id === k)!)),
        ) ||
        (old && (old.community !== b.community || old.extra !== b.extra)) ||
        (b.id &&
          (!old ||
            (old.user !== me && old.maintainer !== me) ||
            old.parent !== b.parent ||
            old.topic !== b.topic)) ||
        (b.parent &&
          (!parent ||
            parent.topic ||
            (!old && parent.license === "No remakes")))
      )
        return fail("Invalid edit or parent.");
      const tasks = lines(b.tasks);
      if (b.topic && b.status === "Poll" && tasks.length < 2)
        return fail("Add two distinct poll options.");
      if (tasks.some(t => t.length > 300)) return fail("Keep tasks and poll options to 300 characters or fewer.");
      if (new Set(tasks).size !== tasks.length)
        return fail("Remove duplicate tasks or poll options.");
      if (
        b.title.length > 200 ||
        (b.repo && !isGithubRepo(b.repo)) ||
        (b.demoUrl && (!/^https:\/\/\S+$/.test(b.demoUrl) || !URL.canParse(b.demoUrl))) ||
        !/^\d{0,6}$/.test(b.devices) ||
        !b.title.trim() ||
        !b.summary.trim() ||
        (!b.topic &&
          (software(b)
            ? b.reuse.trim().length < 20
            : !split(b.materials).length ||
              ![b.source, b.original, b.use].every((x) => x.trim()) ||
              ![b.kg, b.hours, b.cost].every(
                (x) => Number.isFinite(+x) && +x >= 0 && +x < 1e6,
              )))
      )
        return fail(
          "Provide a title, description and complete reuse details with valid numbers.",
        );
      if (
        b.completion &&
        (!/^\d{1,3}$/.test(b.completion) || +b.completion > 100)
      )
        return fail("Completion must be 0 to 100.");
      if (
        b.repo &&
        software(b) &&
        (!b.license || /unknown|noassertion|proprietary/i.test(b.license))
      )
        b.permission = "Ask first";
      if (old && old.user !== me) {
        b.license = old.license;
        b.permission = old.permission;
      }
      if (b.credit && !d.items.some((x) => x.id === b.credit && x.topic))
        return fail("Invalid discussion credit.");
      if (old) {
        const before = lines(old.steps), after = lines(b.steps);
        const changed = new Set(before.flatMap((step, i) => step !== after[i] ? [b.id + i] : []));
        d.events = d.events.filter(event => {
          if (event.kind === "done") return !changed.has(event.target);
          if (event.target !== b.id) return true;
          if (event.kind === "interest") return tasks.includes(event.body);
          if (event.kind === "poll") return b.status === "Poll" && tasks.includes(event.body);
          return true;
        });
      }
      if (old)
        d.events.unshift({
          id,
          user: me,
          kind: "history",
          date,
          target: b.id,
          body: b.change || "Updated project documentation",
          ref: "",
        });
      if (!old)
        for (let k of split(b.extra))
          notice(
            d.items.find((i) => i.id === k)!.user,
            "combined your work in " + b.title,
            "/build/" + id,
            "remade",
          );
      let item = {
        ...b,
        maintainer: old?.maintainer || "",
        user: old?.user || me,
        id: old?.id || id,
        date: old?.date || date,
      };
      d.items = [item, ...d.items.filter((i) => i.id !== item.id)];
      if (parent && !old)
        notice(parent.user, "remade " + parent.title, "/build/" + id, "remade");
    } else if (a === "read") {
      d.events = d.events.filter((e) => e.kind !== "notice" || e.target !== me);
    } else if (a === "event") {
      let parsed = z
        .object({
          kind: z.enum([
            "join",
            "mute",
            "interest",
            "quiet","silence","preference","accepted",
            "poll",
            "vote",
            "save",
            "follow",
            "message",
            "comment",
            "inventory",
            "use",
            "bio",
            "done",
            "block",
            "report",
          ]),
          target: z.string().max(200),
          body: z.string().max(4000),
          ref: z.string().max(200),
        })
        .safeParse(p);
      if (!parsed.success) return fail("Invalid entry");
      if (parsed.data.kind === "preference" && !isNoticeType(parsed.data.target)) return fail("Unknown notification type");
      let e: EventRow = { ...parsed.data, user: me, id, date },
        { target, kind, body } = e;
      let b = d.items.find((i) => i.id === target),
        url = b
          ? (b.topic ? "/workshop/" : "/build/") + target
          : "/profile/" + me;
      if (["save","comment","vote"].includes(kind) && !b &&
          !(kind === "vote" && d.events.some(x => x.kind === "comment" && x.id === target)))
        return fail("Post or comment unavailable.");
      if (kind === "comment" && e.ref && !d.events.some(x =>
        x.kind === "comment" && x.id === e.ref && x.target === target))
        return fail("Reply unavailable.");
      if (["follow","quiet","block","message"].includes(kind) && (me === target || !d.users.includes(target)))
        return fail("Choose another maker.");
      if (kind === "message" && e.ref && !d.items.some(x => !x.topic && x.id === e.ref))
        return fail("Project unavailable.");
      if (kind === "inventory" && !body.trim() &&
          !d.events.some(x => x.user === me && x.kind === kind && x.target === target))
        return fail("Enter a material.");
      if (
        kind === "inventory" &&
        (!Number.isInteger(+e.ref) || +e.ref <= 0 || +e.ref > 100000)
      )
        return fail("Enter a whole quantity.");
      if (
        kind === "accepted" &&
        (!b ||
          b.user !== me ||
          !d.events.some(
            (c) => c.kind === "comment" && c.target === target && c.id === body,
          ))
      )
        return fail("Only the author can select an answer.");
      if (
        kind === "interest" &&
        (!b || !software(b) || !lines(b.tasks).includes(body))
      )
        return fail("Unknown task.");
      if (
        kind === "poll" &&
        (!b ||
          !b.topic ||
          b.status !== "Poll" ||
          !lines(b.tasks).includes(body))
      )
        return fail("Unknown option.");
      if (kind === "use") {
        let entry = d.events.find(
          (x) => x.user === me && x.kind === "inventory" && x.target === target,
        );
        let uses = d.events.filter(
          (x) => x.user === me && x.kind === "use" && x.target === target,
        );
        if (
          !entry ||
          !d.items.some(
            (x) =>
              x.user === me &&
              x.id === e.ref &&
              !software(x) &&
              x.status === "Completed" &&
              !x.topic,
          ) ||
          uses.some((x) => x.ref === e.ref) ||
          !(
            +body > 0 &&
            Number.isInteger(+body) &&
            +body <= remaining(+entry.ref, uses)
          )
        )
          return fail(
            "Check quantity and completed build. Each entry can be deducted once per build.",
          );
      }
      if (
        kind === "message" &&
        (!d.users.includes(target) ||
          d.events.some(
            (x) => x.kind === "block" && x.user === target && x.target === me,
          ))
      )
        return fail("Cannot send message.");
      if (["comment", "message"].includes(kind) && !body.trim())
        return fail("Enter a message.");
      let old = d.events.find(
        (x) =>
          x.user === me &&
          x.kind === kind &&
          x.target === target &&
          (kind !== "interest" || x.body === body),
      );
      const unchanged = ["vote", "save", "follow"].includes(kind) && p.selected === !!old;
      if (!unchanged && old && !["message", "comment", "report", "use"].includes(kind))
        d.events = d.events.filter((x) => x !== old);
      if (!unchanged && (
        !old ||
        (["accepted", "poll"].includes(kind) && old.body !== body) ||
        ["message", "comment", "bio", "report", "use"].includes(kind)
      )) {
        d.events.unshift(e);
        if (kind === "interest" && b)
          notice(b.user, "is interested in " + body, url, "interest");
        if(kind==="accepted"&&b){let parent=d.events.find(x=>x.id===body&&x.kind==="comment");if(parent)notice(parent.user,"accepted your answer",url+"?comments=1#"+body,"accepted")}
if (kind === "comment" && b) {
let parent=d.events.find(x=>x.kind==="comment"&&x.id===e.ref&&x.target===target)
if(parent&&parent.user!==b.user)notice(parent.user,"replied to you",url+"?comments=1#"+id,"replied")
          for (let u of d.users)
            if (body.includes("@" + u) && u !== b.user)
              notice(u, "mentioned you in " + b.title, url, "mentioned");
        }
        if (kind === "message") notice(target, "sent a message", conversationRef(me), "message");
        if (kind === "follow") notice(target, "followed you", url, "followed");
        if (b && ["vote", "comment"].includes(kind))
          notice(
            b.user,
            (kind === "vote" ? "upvoted " : "commented on ") + b.title,
            url,
            kind === "vote" ? "upvoted" : "commented",
          );
      }
    } else return fail("Unknown action.");
    if (!(await save(d)))
      return fail(
        "Could not save. Retry after reloading or reduce photo size.",
      );
  }
  if(typeof p.replyCount==="string")return Response.json({count:d.events.filter(e=>e.kind==="comment"&&e.target===p.replyCount).length})
  if(typeof p.suggest==="string")return Response.json(lookup(d,p.suggest.slice(0,150)))
const response={...d,me,events:d.events.filter(e=>visible(e,me)||(e.kind==="application"&&d.items.some(x=>x.id===e.target&&x.user===me)))}
if(typeof p.board==="string")return Response.json({...response,...boardData(response,p.board),demo:true})
  return Response.json({
    ...d,
    vision: !!process.env.OPENAI_API_KEY,
    demo: true,
    me,
    events: d.events.filter(
      (e) =>
        visible(e, me) ||
        (e.kind === "application" &&
          d.items.some((x) => x.id === e.target && x.user === me)),
    ),
  });
}
