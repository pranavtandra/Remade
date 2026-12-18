import { useState, useEffect } from "react";
import { software, blank, type Item } from "./model";
export default function Editor({
  initial,
  sources,
  save,
  owner,
}: {
  initial: Item;
  sources: Item[];
  save: (b: Item) => Promise<boolean>;
  owner: string;
}) {
  const sw = software(initial),
    key = owner + location.pathname + location.search,
    [b, set] = useState<Item>(() => ({
      ...blank,
      ...initial,
      ...JSON.parse(localStorage.getItem(key) || "null"),
    })),
    [step, next] = useState(0);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(b));
    } catch {
      alert("Draft storage full. Remove a photo.");
    }
  }, [b, key]);
  function field(
    k: keyof Item,
    label: string,
    options?: string[],
    required = false,
  ) {
    let props = {
      value: String(b[k] || options?.[0] || ""),
      required,
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) =>
        set({
          ...b,
          [k]: e.target.value,
          ...(k === "community"
            ? {
                category:
                  e.target.value === "software"
                    ? "Technical Questions"
                    : "Project Ideas",
              }
            : {}),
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
  let pages = sw
    ? [
        "Repository",
        "Technical information",
        "Project history",
        "Collaboration",
        "Reuse",
        "Preview",
      ]
    : [
        "Basics",
        "Photos",
        "Materials",
        "Instructions",
        "Collaboration",
        "Review",
      ];
  return (
    <form
      className="panel narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sw && !b.topic && step === 4 && b.reuse.trim().length < 20)
          return alert("Describe reuse in at least 20 characters.");
        if (
          b.topic &&
          b.status === "Poll" &&
          new Set(
            b.tasks
              .split("\n")
              .map((t) => t.trim())
              .filter(Boolean),
          ).size < 2
        )
          return alert("Enter at least two different options.");
        if (step < 5 && !b.topic) next(step + 1);
        else if (
          await save(
            b.topic
              ? {
                  ...b,
                  category: ["Home", "Developer Tools"].includes(b.category)
                    ? b.community === "software"
                      ? "Technical Questions"
                      : "Project Ideas"
                    : b.category,
                }
              : b,
          )
        )
          localStorage.removeItem(key);
      }}
    >
      <h1>
        {b.topic
          ? "New discussion"
          : b.id
            ? "Edit build"
            : b.parent
              ? "Remake this build"
              : sw
                ? "Share software"
                : "Create build"}
      </h1>
      {!b.topic && (
        <p>
          {step + 1} / 6 · {pages[step]} · Draft saved locally
        </p>
      )}
      <b>m/{b.community}</b>
      {sources.length > 1 && (
        <p>
          Combining {sources.map((x) => x.title + " by @" + x.user).join(" + ")}
        </p>
      )}
      {step === 0 && sw && !b.topic && (
        <section>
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
                if (result.error) return alert(result.error);
                set({ ...b, ...result.project });
                alert(
                  "Imported public metadata" +
                    (result.account ? " as " + result.account : ""),
                );
              } catch {
                alert("Import failed. Document manually.");
              }
            }}
          >
            Import public repository
          </button>
          {field("demoUrl", "Live demo (HTTPS)")}
        </section>
      )}
      {step === 0 && b.topic && (
        <>
          {field("community", "Community", ["software", "hardware"])}
          {field("status", "Post type", [
            "Discussion",
            "Question",
            "Help request",
            "Collaboration request",
            "Project showcase",
            "Poll",
            "Progress update",
          ])}
          {b.status === "Poll" &&
            field("tasks", "Options, one per line", undefined, true)}
        </>
      )}
      {step === 0 && (
        <>
          {field("title", "Title", undefined, true)}
          {field("summary", "Description", undefined, true)}
          {field(
            "category",
            "Category",
            b.topic
              ? b.community === "software"
                ? [
                    "Technical Questions",
                    "Project Ideas",
                    "Abandoned Projects",
                    "Looking for Contributors",
                    "Code Review",
                    "Debugging Help",
                    "Open Source",
                    "Project Adoption",
                    "Hardware Integration",
                  ]
                : [
                    "Project Ideas",
                    "What Can I Make?",
                    "Material Identification",
                    "Repair Help",
                    "Electronics",
                    "Robotics",
                    "Design Feedback",
                    "Component Sourcing",
                    "Software Integration",
                  ]
              : undefined,
          )}
          {b.parent &&
            !b.extra &&
            field("relationship", "Relationship", [
              "Remade from",
              "Inspired by",
              "Adapted for",
              "Extended by",
            ])}
          {(b.topic || step === 0) &&
            field("cross", "Share in both communities", ["No", "Yes"])}
          {sw && !b.topic && (
            <>
              {field("status", "Status", [
                "Abandoned",
                "Open for Adoption",
                "Looking for Contributors",
                "Work in Progress",
                "Seeking Maintainer",
                "Revived",
                "Completed",
                "Archived",
              ])}
              {field("completion", "Creator estimate (% complete)")}
              {field("level", "Difficulty", [
                "Beginner",
                "Intermediate",
                "Advanced",
              ])}
              {b.parent && field("change", "What changed?", undefined, true)}
            </>
          )}
          {!b.topic && !sw && (
            <>
              {field("level", "Difficulty", [
                "Beginner",
                "Intermediate",
                "Advanced",
              ])}
              {field("hours", "Hours")}
              {field("cost", "Additional cost ($)")}
              {field("status", "Status", [
                "Completed",
                "Work in progress",
                "Prototype",
                "Need help",
              ])}
              {b.parent &&
                field(
                  "change",
                  "What inspired you? What did you change or improve?",
                  undefined,
                  true,
                )}
            </>
          )}
        </>
      )}
      {sw && !b.topic && step === 1 && (
        <>
          {field(
            "stack",
            "Languages, frameworks, libraries, databases and APIs",
          )}
          {field("specs", "Architecture")}
          {field(
            "requirements",
            "Minimum system requirements, comma separated",
          )}
          {field("hardware", "Compatible hardware")}
          {field("steps", "Installation instructions")}
          {field("readme", "README")}
        </>
      )}
      {sw && !b.topic && step === 2 && (
        <>
          {field(
            "history",
            "Where I left off · motivation, working features, unfinished work and why I stopped",
            undefined,
            true,
          )}
          {field("notes", "Challenges and what I would change")}
        </>
      )}
      {sw && !b.topic && step === 3 && (
        <>
          {field("skills", "Required skills and availability for questions")}
          {field("tasks", "How you can help · one task per line")}
          {field("license", "License", undefined, true)}
          {field(
            "permission",
            "Continuation permission under applicable license",
            ["Allowed", "Ask first"],
          )}
        </>
      )}
      {sw &&
        !b.topic &&
        step === 4 &&
        field(
          "reuse",
          "Reusable work, potential device integrations and resources saved (20+ characters)",
          undefined,
          true,
        )}
      {((step === 1 && !sw) || (step === 0 && (sw || b.topic))) && (
        <>
          Choose up to six images. First image is the cover or after photo.
          Second image is the before photo.
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              let photos = [...b.photos];
              for (let file of Array.from(e.target.files || [])) {
                if (file.size > 12000000 || photos.length >= 6)
                  return alert("Maximum 12 MB per image and six images.");
                try {
                  let im = await createImageBitmap(file),
                    canvas = document.createElement("canvas"),
                    scale = Math.min(1, 1100 / Math.max(im.width, im.height));
                  canvas.width = im.width * scale;
                  canvas.height = im.height * scale;
                  canvas
                    .getContext("2d")!
                    .drawImage(im, 0, 0, canvas.width, canvas.height);
                  photos.push(canvas.toDataURL("image/jpeg", 0.78));
                } catch {
                  alert("Unreadable image");
                }
              }
              set({ ...b, photos });
            }}
          />
          {b.photos.map((p, i) => (
            <div key={i}>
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
        </>
      )}
      {!sw && step === 2 && (
        <>
          {field(
            "materials",
            "Recovered materials, separated by commas",
            undefined,
            true,
          )}
          {field("source", "Source and condition", undefined, true)}
          {field("original", "Original purpose", undefined, true)}
          {field("use", "New purpose", undefined, true)}
          {field("kg", "Total recovered weight in kg (leave blank if unknown)")}
          {field("basis", "Weight basis", ["Estimated", "Measured"])}
          {field("purchased", "Purchased supplies")}
          {field("disposal", "Reason for disposal")}
          {field("devices", "Repurposed device count")}
          {field("hardware", "Device type, manufacturer and model")}
          {field(
            "specs",
            "Processor, RAM, storage, OS, microcontroller, sensors and protocols",
          )}
          {field("requirements", "Required software and firmware")}
          {field("repo", "GitHub URL")}
        </>
      )}
      {!sw && step === 3 && (
        <>
          {field("tools", "Tools")}
          {field("steps", "Instructions and safety notes, one step per line")}
          {field("notes", "Challenges, lessons and next steps")}
        </>
      )}
      {!sw && step === 4 && (
        <>
          {field("license", "Reuse preference", [
            "Attribution",
            "Open to collaboration",
            "Feedback wanted",
            "No remakes",
          ])}
        </>
      )}
      {step === 5 && (
        <>
          <img width="100%" src={b.photos[0]} alt="" />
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
          <p>{b.steps}</p>
        </>
      )}
      <div className="row">
        <button
          type="button"
          onClick={() => (step ? next(step - 1) : history.back())}
        >
          {step ? "Back" : "Save & exit"}
        </button>
        <button className="primary">
          {step === 5 || b.topic ? "Publish" : "Continue"}
        </button>
      </div>
    </form>
  );
}
