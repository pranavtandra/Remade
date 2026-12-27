import {Recommendations} from "./recommendations"
import { useState, useEffect, useRef } from "react";
import { software, blank, asCommunity, switchCommunity, normalizeDraft, retype, typesFor, kindLocked, postType, topicCategories, projectStatuses, lines, isGithubRepo, type Item } from "./model";

function restore(key: string, initial: Item) {
  try {
    const draft = JSON.parse(localStorage.getItem(key) || "null");
    if (
      draft && draft.id === initial.id &&
      Object.entries(blank).every(([k, v]) =>
        k === "photos"
          ? Array.isArray(draft.photos) && draft.photos.every((p: unknown) => typeof p === "string")
          : !(k in draft) || typeof draft[k] === typeof v
      )
    ) return normalizeDraft({ ...blank, ...initial, ...draft });
  } catch {
    // Corrupt or inaccessible storage should never prevent opening the form.
  }
  return normalizeDraft({ ...blank, ...initial });
}

// Switching post type hides some input fields. Keep those edits locally, but
// never include their contents in a different kind of post.
function submission(value: Item) {
  const draft = { ...value, tasks: lines(value.tasks).join("\n") };
  const sw = software(draft);
  const shared = ["title", "summary", "community", "category", "status", "cross", "topic",
    "credit", "photos", sw ? "stack" : "materials"];
  const project = ["history", "notes", "repo", "hardware", "specs", "requirements", "steps",
    "level", "license", "parent", "change", "relationship", "extra"];
  const details = sw
    ? ["activity", "demoUrl", "reuse", "completion", "readme", "skills", "tasks", "permission"]
    : ["source", "original", "use", "hours", "cost", "tools", "kg", "basis", "purchased", "disposal", "devices"];
  const visible = new Set([...shared, ...(draft.topic
    ? draft.status === "Poll" ? ["tasks"] : []
    : [...project, ...details])]);
  // Existing posts cannot change kind or community. Preserve legacy metadata.
  if (draft.id) return draft.topic && draft.status !== "Poll" ? { ...draft, tasks: "" } : draft;
  return { ...blank, ...Object.fromEntries(Object.entries(draft).filter(([k]) => visible.has(k))) };
}

function validation(item: Item) {
  if (item.title.length > 200) return "Keep the title to 200 characters or fewer.";
  if (Object.values(item).some(v => typeof v === "string" && v.length > 6000))
    return "Keep each field to 6,000 characters or fewer.";
  if (item.repo && !isGithubRepo(item.repo))
    return "Use a public https://github.com/owner/repository URL.";
  if (item.demoUrl && (!/^https:\/\/\S+$/.test(item.demoUrl) || !URL.canParse(item.demoUrl)))
    return "Use a valid HTTPS live demo URL.";
  if (item.parent && !item.change.trim()) return "Describe what inspired your changes.";
  if (!item.topic && software(item)) {
    if (item.reuse.trim().length < 20) return "Describe reuse in at least 20 characters.";
    if (!item.license.trim()) return "Enter a license.";
  }
  const options = lines(item.tasks);
  if (item.topic && item.status === "Poll" && new Set(options).size < 2)
    return "Add two distinct poll options.";
  if (options.some(line => line.length > 300)) return "Keep tasks and poll options to 300 characters or fewer.";
  if (new Set(options).size < options.length)
    return item.topic ? "Remove duplicate poll options." : "Remove duplicate tasks.";
}

export default function Editor({
  initial,
  sources,
  save,
  owner,
  saveDraft,
  remove,
  maintainerEdit = false,
}: {
  initial: Item;
  sources: Item[];
  save: (b: Item) => Promise<boolean>;
  owner: string;
  /** Supabase mode: keep an unpublished draft on the server. */
  saveDraft?: (b: Item) => Promise<boolean>;
  /** Supabase mode: permanently delete this post. */
  remove?: () => Promise<void>;
  maintainerEdit?: boolean;
}) {
  const key = owner + location.pathname + location.search,
    [b, set] = useState<Item>(() => restore(key, initial)),
    opened = useRef(b),
    [importing, setImporting] = useState(false),
    [preview,P]=useState(false),[busy,B]=useState(false),[progress,U]=useState(0),[saved,S]=useState(true),[msg,X]=useState('')
  const pending = busy || importing || progress > 0;
  // After a successful save the form stays busy until the next page opens, so a second click cannot publish a
  // copy. A page restored by Back would still be busy, so it starts over.
  const done = useRef(false), sending = useRef(false);
  useEffect(() => {
    const restored = (e: PageTransitionEvent) => { if (e.persisted && done.current) location.reload(); };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  /** Sends the post once. Later clicks wait for the reply, and after success for the next page. */
  async function submit(send: () => Promise<boolean>, failed: string) {
    if (sending.current) return;
    sending.current = true;
    B(true); X("");
    try {
      if (done.current = await send()) clearDraft();
      else X(failed);
    } finally {
      if (!done.current) { sending.current = false; B(false); }
    }
  }
const sw=software(b),community=asCommunity(b.community)??'hardware',type=postType(b),types=typesFor(b),locked=kindLocked(b)

  useEffect(() => {
    // Simply viewing an edit form must not shadow a subsequent server update.
    if (opened.current === b) return;
    try {
      localStorage.setItem(key, JSON.stringify(b));S(true)
    } catch {
      S(false)
    }
  }, [b, key]);
  function clearDraft() {
    try {
      // Don't erase newer edits made from another tab.
      if (localStorage.getItem(key) === JSON.stringify(b)) localStorage.removeItem(key);
    } catch {
      // The server already saved this post.
    }
  }
  function field(
    k: keyof Item,
    label: string,
    options?: string[],
    required = false,
  ) {
    // A saved value that is no longer offered (e.g. a legacy status) is shown as-is, so what you see is what is saved.
    const current = String(b[k] || "");
    if (options && current && !options.includes(current)) options = [current, ...options];
    let props = {
      value: current || options?.[0] || "",
      required,
      disabled: busy || (importing && k === "repo") || (maintainerEdit && (k === "license" || k === "permission")),
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) =>
        set({
          ...b,
          [k]: e.target.value,
        }),
    };
    return (
      <label>
        {label}
        {required ? " *" : ""}
        {options ? (
          <select {...props}>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : [
            "steps",
            "summary",
            "notes",
            "tasks",
            "reuse",
            "history",
            "readme",
            "specs",
          ].includes(k) ? (
          <textarea {...props} />
        ) : (
          <input {...props} />
        )}
      </label>
    );
  }

return <form className="panel narrow editor" onSubmit={async e=>{
e.preventDefault()
if(pending)return
const item = submission(b), error = validation(item)
if(error)return X(error)
await submit(()=>save(item),'Not published. Check the issue above and try again.')
}}>
<h1>{b.id?'Edit post':b.extra?'Combine projects':b.parent?'Remake this build':'New post'}</h1>
<p role="status">{initial.draft?'Private draft · only you can see it. ':''}{saved?'Changes saved on this device':'Draft storage full. Keep this page open.'}</p>
<div className="fields">
<label>Community<select disabled={locked||busy||importing} value={community} onChange={e=>set({...b,...switchCommunity(b,asCommunity(e.target.value)??'hardware')})}><option value="hardware">m/hardware</option><option value="software">m/software</option></select></label>
<label>Post type<select disabled={busy||importing} value={type} onChange={e=>set({...b,...retype(b,e.target.value)})}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
</div>
      {sources.length > 1 && (
        <p>
          Combining {sources.map((x) => x.title + " by @" + x.user).join(" + ")}
        </p>
      )}
{sw&&!b.topic&&<details><summary>Import from GitHub</summary>        <section>
          {field("repo", "Public GitHub repository URL (optional)")}
          <details>
            <summary>Connect GitHub for this import</summary>
            <p>
              Optional read-only token sent to GitHub via this server for one
              request. Public repositories only. No ownership claim.
            </p>
            <input
              type="password"
              aria-label="GitHub token"
              autoComplete="off"
              name="githubToken"
              placeholder="GitHub token"
            />
          </details>
          <button
            className="btn"
            type="button"
            disabled={pending}
            onClick={async (e) => {
              let input = e.currentTarget.form!.elements.namedItem(
                "githubToken",
              ) as HTMLInputElement;
              let token = input.value;
              input.value = "";
              setImporting(true);
              X("");
              try {
                let r = await fetch("/api", {
                  signal: AbortSignal.timeout(22000),
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "github",
                    url: b.repo,
                    token,
                  }),
                });
                let result = await r.json();
                if (!r.ok || !result.project) return X(result.error || "Import failed. Document manually.");
                set(current => {
                  const updates = Object.entries(result.project).filter(([key]) =>
                    current[key as keyof Item] === b[key as keyof Item] &&
                    !(maintainerEdit && ["license", "permission"].includes(key))
                  );
                  return { ...current, ...Object.fromEntries(updates) };
                });
                X(
                  "Imported public metadata" +
                    (result.account ? " as " + result.account : ""),
                );
              } catch {
                X("Import failed. Document manually.");
              } finally {
                setImporting(false);
              }
            }}
          >
            {importing ? "Importing…" : "Import public repository"}
          </button>
          {field("demoUrl", "Live demo (HTTPS)")}
        </section>
</details>}
          {field("title", "Title", undefined, true)}
          {field("summary", "Description", undefined, true)}
{field(sw?'stack':'materials',sw?'Tags and technologies, comma separated':b.topic?'Tags, comma separated':'Recovered materials, separated by commas',undefined,!sw&&!b.topic)}
{b.status==='Poll'&&field('tasks','Options, one per line',undefined,true)}
{b.parent&&field('change','What inspired your changes?',undefined,true)}
<details><summary>Attach images {b.photos.length>0&&'('+b.photos.length+')'}</summary>
          Choose up to six images. First image is the cover or after photo.
          Second image is the before photo.
          <input
            aria-label="Photos" type="file"
            multiple
            disabled={pending}
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const files = Array.from(e.currentTarget.files || []);
              e.currentTarget.value = "";
              if (!files.length) return;
              if (files.length + b.photos.length > 6 || files.some(file => file.size > 12000000))
                return X("Maximum 12 MB per image and six images.");
              X("");
              U(1);
              const photos = [...b.photos];
              for (const [index, file] of files.entries()) {
                let image: ImageBitmap | undefined;
                try {
                  image = await createImageBitmap(file);
                  const canvas = document.createElement("canvas"),
                    scale = Math.min(1, 1100 / Math.max(image.width, image.height));
                  canvas.width = Math.max(1, Math.round(image.width * scale));
                  canvas.height = Math.max(1, Math.round(image.height * scale));
                  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
                  photos.push(canvas.toDataURL("image/jpeg", 0.78));
                } catch {
                  X("Unreadable image");
                } finally {
                  image?.close();
                  U(Math.round(100 * (index + 1) / files.length));
                }
              }
              set(old => ({ ...old, photos }));
              U(0);
            }}
          />
          {b.photos.map((p, i) => (
            <div key={i}>
{i>0&&<button disabled={pending} type="button" onClick={()=>{let photos=[...b.photos];[photos[i-1],photos[i]]=[photos[i],photos[i-1]];set({...b,photos})}}>Move earlier</button>}
<img width="150" src={p} alt="Preview" />
              <button
                disabled={pending}
                type="button"
                onClick={() =>
                  set({
                    ...b,
                    photos: [p, ...b.photos.filter((_, j) => j !== i)],
                  })
                }
              >
                Make cover
              </button>
              <button
                disabled={pending}
                type="button"
                onClick={() =>
                  set({ ...b, photos: b.photos.filter((_, j) => j !== i) })
                }
              >
                Remove
              </button>
            </div>
          ))}
{progress>0&&<progress aria-label="Processing images" value={progress} max="100"/>}</details>
{!b.topic&&(sw?<>{field("reuse","Reusable work and resources saved (20+ characters)",undefined,true)}</>:<><h3>Device or materials</h3>          {field("source", "Source and condition", undefined, true)}
          {field("original", "Original purpose", undefined, true)}
          {field("use", "New purpose", undefined, true)}
</>)}
<details><summary>Post details and visibility</summary>          {field(
            "category",
            "Category",
            b.topic ? topicCategories[community] : undefined,
          )}
          {b.parent &&
            !b.extra &&
            field("relationship", "Relationship", [
              "Remade from",
              "Inspired by",
              "Adapted for",
              "Extended by",
            ])}
{field('cross','Share in both communities',['No','Yes'])}
{!b.topic&&(sw?<>              {field("status", "Status", projectStatuses.software)}
              {field("completion", "Creator estimate (% complete)")}
              {field("level", "Difficulty", [
                "Beginner",
                "Intermediate",
                "Advanced",
              ])}
</>:<>              {field("level", "Difficulty", [
                "Beginner",
                "Intermediate",
                "Advanced",
              ])}
              {field("hours", "Hours")}
              {field("cost", "Additional cost ($)")}
              {field("status", "Status", projectStatuses.hardware)}
</>)}</details>
{!b.topic&&<><details><summary>Technical details and instructions</summary>{sw?<>          {field("specs", "Architecture")}
          {field(
            "requirements",
            "Minimum system requirements, comma separated",
          )}
          {field("hardware", "Compatible hardware")}
          {field("steps", "Installation instructions")}
          {field("readme", "README")}
</>:<>          {field("hardware", "Device type, manufacturer and model")}
          {field(
            "specs",
            "Processor, RAM, storage, OS, microcontroller, sensors and protocols",
          )}
          {field("requirements", "Required software and firmware")}
          {field("repo", "GitHub URL")}
          {field("tools", "Tools")}
          {field("steps", "Instructions and safety notes, one step per line")}
</>}</details>
<details><summary>Project history and challenges</summary>{field('history','Where I left off')}{field('notes','Challenges and next steps')}</details>
<details><summary>Collaboration and licensing</summary>{sw?<>          {field("skills", "Required skills and availability for questions")}
          {field("tasks", "How you can help · one task per line")}
          {field("license", "License", undefined, true)}
          {field(
            "permission",
            "Continuation permission under applicable license",
            ["Allowed", "Ask first"],
          )}
</>:<>          {field("license", "Reuse preference", [
            "Attribution",
            "Open to collaboration",
            "Feedback wanted",
            "No remakes",
          ])}
</>}</details>
{!sw&&<details><summary>Environmental impact and cost of materials</summary>          {field("kg", "Total recovered weight in kg (leave blank if unknown)")}
          {field("basis", "Weight basis", ["Estimated", "Measured"])}
          {field("purchased", "Purchased supplies")}
          {field("disposal", "Reason for disposal")}
          {field("devices", "Repurposed device count")}
</details>}</>}
{preview&&<section className="previewPanel">          {b.photos[0] && <img width="100%" src={b.photos[0]} alt="" />}
          <h2>{b.title}</h2>
          <p>{b.summary}</p>
          {b.topic ? (b.status === "Poll" && <p>{b.tasks}</p>) : sw ? (
            <>
              <p>
                {b.stack} · {b.status} · {b.license}
              </p>
              <p>{b.history}</p>
              <p>{b.reuse}</p>
            </>
          ) : (
            <>
              {b.materials} · {b.source} · {b.original} → {b.use}
            </>
          )}
{!b.topic && <p>{b.steps}</p>}</section>}
          {b.extra && (
            <label>
              <input type="checkbox" required /> I have checked the source
              licenses and permissions.
            </label>
          )}
          {!sw && b.status === "Completed" && (
            <label>
              <input type="checkbox" required /> I confirm this physical
              implementation is complete.
            </label>
          )}
{msg&&<p role="alert" className="formmsg">{msg}</p>}
<p className="note">Credit the original creator and explain what you're reusing. Share only material you have permission to post. Be kind and specific; posts that misattribute work can be reported.</p>
<div className="row">
  <button type="button" disabled={pending || !saved} onClick={() => {
    if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1)
      history.back();
    else location.assign("/" + community);
  }}>Save &amp; exit</button>
  {saveDraft && (!initial.id || initial.draft) && <button className="btn" type="button" disabled={pending} onClick={async () => {
    if (!b.title.trim() || !b.summary.trim()) return X("Add a title and description to save a draft.");
    await submit(() => saveDraft(submission(b)), "Draft not saved. Check the issue above and try again.");
  }}>Save draft</button>}
  {remove && initial.id && <button className="btn danger" type="button" disabled={pending} onClick={async () => {
    if (confirm("Delete this post permanently? Comments, votes and photos are removed. This cannot be undone.")) {
      B(true);
      try { await remove(); } finally { B(false); }
    }
  }}>Delete</button>}
  <button className="btn" type="button" aria-pressed={preview} onClick={() => P(!preview)}>{preview ? "Hide preview" : "Preview"}</button>
  <button disabled={pending} className="primary">{busy ? "Publishing…" : "Publish"}</button>
</div>
{/* Last, so results appearing never move a field or button. */}
{!b.topic&&(!b.id||b.draft)&&<Recommendations draft={b}/>}
</form>}
