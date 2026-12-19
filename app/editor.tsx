import { useState, useEffect } from "react";
import { software, blank, asCommunity, switchCommunity, normalizeDraft, retype, typesFor, kindLocked, postType, topicCategories, projectStatuses, type Item } from "./model";
export default function Editor({
  initial,
  sources,
  save,
  owner,
  saveDraft,
  remove,
}: {
  initial: Item;
  sources: Item[];
  save: (b: Item) => Promise<boolean>;
  owner: string;
  /** Supabase mode: keep an unpublished draft on the server. */
  saveDraft?: (b: Item) => Promise<boolean>;
  /** Supabase mode: permanently delete this post. */
  remove?: () => Promise<void>;
}) {
  const 
    key = owner + location.pathname + location.search,
    // Saved drafts and old posts may hold a status or category the editor no longer offers.
    [b, set] = useState<Item>(() => normalizeDraft({
      ...blank,
      ...initial,
      ...JSON.parse(localStorage.getItem(key) || "null"),
    })),
    [preview,P]=useState(false),[busy,B]=useState(false),[progress,U]=useState(0),[saved,S]=useState(true),[msg,X]=useState('')
const sw=software(b),community=asCommunity(b.community)??'hardware',type=postType(b),types=typesFor(b),locked=kindLocked(b)

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(b));S(true)
    } catch {
      S(false)
    }
  }, [b, key]);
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
if(busy)return
if(!b.topic&&sw&&b.reuse.trim().length<20)return X("Describe reuse in at least 20 characters.")
if(b.topic&&b.status==="Poll"&&new Set(b.tasks.split("\n").map(x=>x.trim()).filter(Boolean)).size<2)return X("Add two distinct poll options.")
B(true);X('')
try{if(await save(b))localStorage.removeItem(key);else X('Not published. Your draft is saved on this device; fix the issue above and try again.')}finally{B(false)}
}}>
<h1>{b.id?'Edit post':b.extra?'Combine projects':b.parent?'Remake this build':'New post'}</h1>
<p role="status">{initial.draft?'Private draft · only you can see it. ':''}{saved?'Changes saved on this device':'Draft storage full. Keep this page open.'}</p>
<div className="fields">
<label>Community<select disabled={locked} value={community} onChange={e=>set({...b,...switchCommunity(b,asCommunity(e.target.value)??'hardware')})}><option value="hardware">m/hardware</option><option value="software">m/software</option></select></label>
<label>Post type<select value={type} onChange={e=>set({...b,...retype(b,e.target.value)})}>{types.map(t=><option key={t}>{t}</option>)}</select></label>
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
              autoComplete="off"
              name="githubToken"
              placeholder="GitHub token"
            />
          </details>
          <button
            className="btn"
            type="button"
            onClick={async (e) => {
              let input = e.currentTarget.form!.elements.namedItem(
                "githubToken",
              ) as HTMLInputElement;
              let token = input.value;
              input.value = "";
              try {
                let r = await fetch("/api", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "github",
                    url: b.repo,
                    token,
                  }),
                });
                let result = await r.json();
                if (result.error) return X(result.error);
                set({ ...b, ...result.project });
                X(
                  "Imported public metadata" +
                    (result.account ? " as " + result.account : ""),
                );
              } catch {
                X("Import failed. Document manually.");
              }
            }}
          >
            Import public repository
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
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              U(1);let photos = [...b.photos];
              for (let file of Array.from(e.target.files || [])) {
                if (file.size > 12000000 || photos.length >= 6)
                  {U(0);return X("Maximum 12 MB per image and six images.")}
                try {
                  let im = await createImageBitmap(file),
                    canvas = document.createElement("canvas"),
                    scale = Math.min(1, 1100 / Math.max(im.width, im.height));
                  canvas.width = im.width * scale;
                  canvas.height = im.height * scale;
                  canvas
                    .getContext("2d")!
                    .drawImage(im, 0, 0, canvas.width, canvas.height);
                  U(Math.round(100*(photos.length-b.photos.length+1)/(e.target.files?.length||1)));photos.push(canvas.toDataURL("image/jpeg", 0.78));
                } catch {
                  X("Unreadable image");
                }
              }
              set(old=>({...old,photos}));U(0)
            }}
          />
          {b.photos.map((p, i) => (
            <div key={i}>
{i>0&&<button type="button" onClick={()=>{let photos=[...b.photos];[photos[i-1],photos[i]]=[photos[i],photos[i-1]];set({...b,photos})}}>Move earlier</button>}
<img width="150" src={p} alt="Preview" />
              <button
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
                type="button"
                onClick={() =>
                  set({ ...b, photos: b.photos.filter((_, j) => j !== i) })
                }
              >
                Remove
              </button>
            </div>
          ))}
{progress>0&&<progress value={progress} max="100"/>}</details>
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
{preview&&<section className="previewPanel">          <img width="100%" src={b.photos[0]} alt="" />
          <h2>{b.title}</h2>
          <p>{b.summary}</p>
          {sw ? (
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
<p>{b.steps}</p></section>}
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
<div className="row"><button type="button" onClick={()=>history.back()}>Save & exit</button>{saveDraft&&(!initial.id||initial.draft)&&<button className="btn" type="button" disabled={busy||progress>0} onClick={async()=>{if(!b.title.trim()||!b.summary.trim())return X('Add a title and description to save a draft.');B(true);X('');try{if(await saveDraft(b))localStorage.removeItem(key)}finally{B(false)}}}>Save draft</button>}{remove&&initial.id&&<button className="btn danger" type="button" disabled={busy} onClick={async()=>{if(confirm('Delete this post permanently? Comments, votes and photos are removed. This cannot be undone.')){B(true);try{await remove()}finally{B(false)}}}}>Delete</button>}<button className="btn" type="button" aria-pressed={preview} onClick={()=>P(!preview)}>{preview?'Hide preview':'Preview'}</button><button disabled={busy||progress>0} className="primary">{busy?'Publishing…':'Publish'}</button></div></form>}
