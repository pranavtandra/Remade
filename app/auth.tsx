"use client";
/**
 * Account screens for Supabase mode: sign in, sign up, password recovery, onboarding and settings.
 * Credentials go straight from the browser to Supabase Auth; sessions are stored in cookies by @supabase/ssr.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, GitBranch } from "lucide-react";
import { createClient } from "../lib/supabase/client";
import { isAuthOutage } from "../lib/errors";
import { safeNext } from "../lib/redirect";
import type { Viewer } from "./model";

const sb = () => createClient();
const Github = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="none">
    <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
  </svg>
);
const origin = () => location.origin;
const callback = (next: string) => origin() + "/auth/callback?next=" + encodeURIComponent(next);

/** 8–72 characters (bcrypt limit) with at least one letter and one number. */
export function passwordProblem(p: string) {
  if (p.length < 8) return "Use at least 8 characters.";
  if (p.length > 72) return "Use at most 72 characters.";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Include at least one letter and one number.";
  return "";
}
export const usernameProblem = (u: string) =>
  /^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$/.test(u) ? "" : "Use 2–25 letters, numbers, dots, dashes or underscores.";

function readable(message: string) {
  if (/invalid login credentials/i.test(message)) return "Incorrect email or password.";
  if (/email not confirmed/i.test(message)) return "Confirm your email address first. Check your inbox for the link.";
  if (/already registered|already exists/i.test(message)) return "An account with this email already exists. Sign in or reset your password.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a minute and try again.";
  if (/password/i.test(message)) return message;
  return "Something went wrong. Please try again.";
}

function Card({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel narrow auth">
      <img src="/mark.svg" alt="" width="36" height="36" />
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
      {children}
    </section>
  );
}

function Password({ label, value, set, autoComplete, describedBy }: { label: string; value: string; set: (v: string) => void; autoComplete: string; describedBy?: string }) {
  const [show, S] = useState(false);
  return (
    <label>
      {label}
      <span className="password">
        <input required type={show ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(e) => set(e.target.value)} aria-describedby={describedBy} maxLength={72} />
        <button type="button" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => S(!show)}>
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  );
}

function Status({ error, info }: { error?: string; info?: string }) {
  return (
    <>
      {error && <p role="alert" className="formmsg">{error}</p>}
      {info && <p role="status" className="note">{info}</p>}
    </>
  );
}

function OAuth({ providers, next }: { providers: string[]; next: string }) {
  const [error, E] = useState("");
  if (!providers.length) return null;
  async function go(provider: "google" | "github") {
    E("");
    // GitHub sign-in asks only for public profile and email; repository access is never requested here.
    const { error } = await sb().auth.signInWithOAuth({ provider, options: { redirectTo: callback(next) } });
    if (error) E("That sign-in option is unavailable right now.");
  }
  return (
    <div className="oauth">
      {providers.includes("google") && (
        <button type="button" className="btn" onClick={() => go("google")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8z"/></svg>
          Continue with Google
        </button>
      )}
      {providers.includes("github") && (
        <button type="button" className="btn" onClick={() => go("github")}>
          <GitBranch /> Continue with GitHub
        </button>
      )}
      <p className="divider"><span>or use email</span></p>
      <Status error={error} />
    </div>
  );
}

const LINK_ERRORS: Record<string, string> = {
  oauth: "Sign-in was cancelled or the provider is unavailable. Please try again.",
  expired: "That link has expired or was already used. Request a new one.",
  invalid: "That sign-in link is invalid.",
};

export function SignIn({ providers }: { providers: string[] }) {
  const params = new URLSearchParams(location.search), next = safeNext(params.get("next"));
  const [email, M] = useState(""), [password, P] = useState(""), [busy, B] = useState(false), [error, E] = useState(LINK_ERRORS[params.get("error") || ""] || "");
  async function submit(e: FormEvent) {
    e.preventDefault();
    B(true);
    E("");
    const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      E(readable(error.message));
      B(false);
      return;
    }
    location.href = next;
  }
  return (
    <Card title="Sign in to Remade" intro="Welcome back. Pick up where you left off.">
      <OAuth providers={providers} next={next} />
      <form onSubmit={submit}>
        <label>
          Email
          <input required type="email" autoComplete="email" value={email} onChange={(e) => M(e.target.value)} />
        </label>
        <Password label="Password" value={password} set={P} autoComplete="current-password" />
        <p className="row between">
          <a href={"/forgot-password?next=" + encodeURIComponent(next)}>Forgot password?</a>
        </p>
        <Status error={error} />
        <button className="primary wide" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p>
        New to Remade? <a href={"/signup?next=" + encodeURIComponent(next)}>Create an account</a>
      </p>
    </Card>
  );
}

export function SignUp({ providers }: { providers: string[] }) {
  const params = new URLSearchParams(location.search), next = safeNext(params.get("next"), "/");
  const [form, F] = useState({ name: "", username: "", email: "", password: "", confirm: "" });
  const [available, A] = useState<boolean | null>(null), [busy, B] = useState(false), [error, E] = useState(""), [sent, S] = useState("");
  const set = (k: keyof typeof form) => (v: string) => F({ ...form, [k]: v });
  const nameProblem = form.username ? usernameProblem(form.username) : "";
  useEffect(() => {
    A(null);
    if (!form.username || usernameProblem(form.username)) return;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      const { data, error } = await sb().rpc("username_available", { name: form.username })
        .abortSignal(controller.signal);
      if (!controller.signal.aborted) A(error ? null : !!data);
    }, 350);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [form.username]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    E("");
    const problem = usernameProblem(form.username) || passwordProblem(form.password) || (form.password !== form.confirm ? "Passwords do not match." : "") || (available === false ? "That username is taken or reserved." : "");
    if (problem) return E(problem);
    B(true);
    const { data, error } = await sb().auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: { data: { username: form.username, display_name: form.name.trim() }, emailRedirectTo: callback("/onboarding?next=" + encodeURIComponent(next)) },
    });
    B(false);
    if (error) return E(readable(error.message));
    // With email confirmation on, an existing address returns a user without identities instead of an error.
    if (data.user && !data.user.identities?.length) return E(readable("already registered"));
    if (data.session) location.href = "/onboarding?next=" + encodeURIComponent(next);
    else S(form.email.trim());
  }
  if (sent)
    return (
      <Card title="Check your email" intro={<>We sent a confirmation link to <b>{sent}</b>. Open it on this device to finish creating your account.</>}>
        <p className="note">No email after a few minutes? Check spam, or <a href="/signup">try again</a> with a different address. The link expires after 24 hours.</p>
        <a className="btn" href="/login">Back to sign in</a>
      </Card>
    );
  return (
    <Card title="Join Remade" intro="Give abandoned software and discarded hardware a second life.">
      <OAuth providers={providers} next={"/onboarding?next=" + encodeURIComponent(next)} />
      <form onSubmit={submit}>
        <label>
          Display name
          <input required autoComplete="name" maxLength={80} value={form.name} onChange={(e) => set("name")(e.target.value)} />
        </label>
        <label>
          Username
          <input required autoComplete="username" maxLength={25} value={form.username} onChange={(e) => set("username")(e.target.value)} aria-describedby="username-help" aria-invalid={!!nameProblem || available === false} />
        </label>
        <p id="username-help" className="note" aria-live="polite">
          {nameProblem || (available === false ? "That username is taken or reserved." : available ? "@" + form.username + " is available." : "Your public handle, e.g. @maya.builds")}
        </p>
        <label>
          Email
          <input required type="email" autoComplete="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
        </label>
        <Password label="Password" value={form.password} set={set("password")} autoComplete="new-password" describedBy="password-help" />
        <p id="password-help" className="note">8+ characters with at least one letter and one number.</p>
        <Password label="Confirm password" value={form.confirm} set={set("confirm")} autoComplete="new-password" />
        <Status error={error} />
        <p className="note">Share only work you have permission to post, and credit the original creator.</p>
        <button className="primary wide" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      </form>
      <p>
        Already have an account? <a href={"/login?next=" + encodeURIComponent(next)}>Sign in</a>
      </p>
    </Card>
  );
}

export function ForgotPassword() {
  const [email, M] = useState(""), [busy, B] = useState(false), [done, D] = useState(false), [error, E] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    B(true);
    E("");
    const { error } = await sb().auth.resetPasswordForEmail(email.trim(), { redirectTo: origin() + "/auth/callback?type=recovery&next=/reset-password" });
    B(false);
    // The same message is shown whether or not the address has an account.
    if (error && /rate limit|too many/i.test(error.message)) return E(readable(error.message));
    if (isAuthOutage(error)) return E("Password reset is temporarily unavailable. Please try again.");
    D(true);
  }
  return (
    <Card title="Reset your password" intro="Enter your account email and we'll send you a link to choose a new password.">
      {done ? (
        <p role="status">If an account exists for <b>{email}</b>, a reset link is on its way. It expires in one hour.</p>
      ) : (
        <form onSubmit={submit}>
          <label>
            Email
            <input required type="email" autoComplete="email" value={email} onChange={(e) => M(e.target.value)} />
          </label>
          <Status error={error} />
          <button className="primary wide" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
      <p><a href="/login">Back to sign in</a></p>
    </Card>
  );
}

export function ResetPassword({ signedIn }: { signedIn: boolean }) {
  const [password, P] = useState(""), [confirm, C] = useState(""), [busy, B] = useState(false), [error, E] = useState("");
  if (!signedIn)
    return (
      <Card title="Link expired" intro="This password reset link is invalid or has expired.">
        <a className="primary" href="/forgot-password">Request a new link</a>
      </Card>
    );
  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password) || (password !== confirm ? "Passwords do not match." : "");
    if (problem) return E(problem);
    B(true);
    const { error } = await sb().auth.updateUser({ password });
    B(false);
    if (error) return E(readable(error.message));
    location.href = "/";
  }
  return (
    <Card title="Choose a new password">
      <form onSubmit={submit}>
        <Password label="New password" value={password} set={P} autoComplete="new-password" />
        <Password label="Confirm new password" value={confirm} set={C} autoComplete="new-password" />
        <Status error={error} />
        <button className="primary wide" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
      </form>
    </Card>
  );
}

export type ProfileInput = {
  username: string;
  displayName: string;
  bio: string;
  website: string;
  github: string;
  location: string;
  interests: string[];
  communities: string[];
  avatar: string;
  onboarded: boolean;
};

/** Resize to a 400px JPEG locally. Upload only when the user saves. */
async function prepareAvatar(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPEG, PNG or WebP image.");
  if (file.size > 12_000_000) throw new Error("Choose an image under 12 MB.");
  const img = await createImageBitmap(file), size = 400, canvas = document.createElement("canvas");
  const scale = Math.max(size / img.width, size / img.height);
  canvas.width = canvas.height = size;
  canvas.getContext("2d")!.drawImage(img, (size - img.width * scale) / 2, (size - img.height * scale) / 2, img.width * scale, img.height * scale);
  img.close();
  return new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("Unreadable image"))), "image/jpeg", 0.85));
}

async function uploadAvatar(viewer: Viewer, blob: Blob) {
  const path = viewer.id + "/" + crypto.randomUUID() + ".jpg";
  const { error } = await sb().storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error("Upload failed. Try again.");
  // The server removes the previous picture once the profile saves (lib/server/mutations.ts), so an
  // abandoned or rejected change keeps the current one working.
  return sb().storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

const INTERESTS = ["Python", "JavaScript", "Rust", "Embedded", "Raspberry Pi", "Arduino", "3D printing", "Electronics repair", "Woodworking", "Textiles", "Robotics", "Home automation", "Machine learning", "Open source"];

export function ProfileForm({ viewer, providers, onboarding, save }: { viewer: Viewer; providers: string[]; onboarding: boolean; save: (p: ProfileInput) => Promise<boolean> }) {
  const next = safeNext(new URLSearchParams(location.search).get("next"));
  const [p, set] = useState<ProfileInput>({
    username: viewer.username, displayName: viewer.displayName, bio: viewer.bio, website: viewer.website, github: viewer.github,
    location: viewer.location, interests: viewer.interests, communities: viewer.communities.length ? viewer.communities : onboarding ? ["software", "hardware"] : [],
    avatar: viewer.avatar, onboarded: true,
  });
  const [busy, B] = useState(false), [uploading, U] = useState(false), [error, E] = useState(""), [saved, S] = useState("");
  const [picture, setPicture] = useState<{ blob: Blob; url: string }>();
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);
  const [custom, C] = useState(viewer.interests.filter((i) => !INTERESTS.includes(i)).join(", "));
  const toggle = (k: "interests" | "communities", v: string) => set({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] });
  async function submit(e: FormEvent, skip = false) {
    e.preventDefault();
    E("");
    S("");
    if (busy || uploading) return;
    const problem = usernameProblem(p.username);
    if (problem) return E(problem);
    B(true);
    const extra = custom.split(",").map((x) => x.trim()).filter(Boolean);
    const body = skip ? { ...p, bio: viewer.bio, interests: viewer.interests, onboarded: true } : { ...p, interests: [...new Set([...p.interests.filter((i) => INTERESTS.includes(i)), ...extra])].slice(0, 20) };
    try {
      if (picture) {
        const avatar = await uploadAvatar(viewer, picture.blob);
        body.avatar = avatar;
        set((old) => ({ ...old, avatar }));
        setPicture(undefined);
      }
      if (!await save(body)) return;
    } catch {
      E("Profile update failed. Check your connection and try again.");
      return;
    } finally {
      B(false);
    }
    if (onboarding) location.href = next;
    else S("Profile saved.");
  }
  const linkedGithub = viewer.providers.includes("github");
  return (
    <form className="panel narrow auth" onSubmit={(e) => submit(e)}>
      <h1>{onboarding ? "Set up your maker profile" : "Profile settings"}</h1>
      {onboarding && <p>A few details help others find your work. Only your username is required.</p>}
      <label>
        Username{!viewer.usernameConfirmed && " · choose your public handle"}
        <input required maxLength={25} value={p.username} onChange={(e) => set({ ...p, username: e.target.value })} />
      </label>
      <label>
        Display name
        <input maxLength={80} value={p.displayName} onChange={(e) => set({ ...p, displayName: e.target.value })} />
      </label>
      <div className="row avatar-edit">
        {p.avatar ? <img className="avatar large" src={p.avatar} alt="Your profile picture" /> : <span className="avatar large" aria-hidden="true">{p.username[0]?.toUpperCase()}</span>}
        <label className="btn">
          {uploading ? "Uploading…" : p.avatar ? "Replace picture" : "Upload picture"}
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.currentTarget.value = "";
            S("");
            U(true);
            E("");
            try {
              const blob = await prepareAvatar(f);
              const avatar = URL.createObjectURL(blob);
              setPicture({ blob, url: avatar });
              set((old) => ({ ...old, avatar }));
            } catch (err) {
              E(err instanceof Error ? err.message : "Upload failed.");
            } finally {
              U(false);
            }
          }} />
        </label>
        {p.avatar && <button type="button" disabled={uploading || busy} onClick={() => { S(""); setPicture(undefined); set({ ...p, avatar: "" }); }}>Remove</button>}
      </div>
      <label>
        Bio · optional
        <textarea maxLength={2000} value={p.bio} onChange={(e) => set({ ...p, bio: e.target.value })} placeholder="What do you build, repair or maintain?" />
      </label>
      <fieldset>
        <legend>Communities</legend>
        {(["software", "hardware"] as const).map((c) => (
          <label key={c} className="check"><input type="checkbox" checked={p.communities.includes(c)} onChange={() => toggle("communities", c)} /> m/{c}</label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Interests · optional</legend>
        <div className="labels">{INTERESTS.map((i) => (
          <button type="button" key={i} aria-pressed={p.interests.includes(i)} className={p.interests.includes(i) ? "chip selected" : "chip"} onClick={() => toggle("interests", i)}>{i}</button>
        ))}</div>
        <label>
          Other interests, comma separated
          <input value={custom} onChange={(e) => C(e.target.value)} />
        </label>
      </fieldset>
      {!onboarding && (
        <div className="fields">
          <label>Website<input type="url" placeholder="https://" value={p.website} onChange={(e) => set({ ...p, website: e.target.value })} /></label>
          <label>Location · optional<input maxLength={80} value={p.location} onChange={(e) => set({ ...p, location: e.target.value })} /></label>
        </div>
      )}
      <fieldset>
        <legend>GitHub · optional</legend>
        <label>
          GitHub username (shown on your profile)
          <input maxLength={39} value={p.github} onChange={(e) => set({ ...p, github: e.target.value })} />
        </label>
        {providers.includes("github") && !linkedGithub && (
          <button type="button" className="btn" onClick={async () => {
            const { error } = await sb().auth.linkIdentity({ provider: "github", options: { redirectTo: callback(location.pathname + location.search) } });
            if (error) E("Connecting GitHub is unavailable. Ask the site owner to enable manual identity linking.");
          }}><GitBranch /> Connect GitHub sign-in</button>
        )}
        {linkedGithub && <p className="note">GitHub sign-in is connected. Remade never receives access to your repositories.</p>}
      </fieldset>
      <Status error={error} info={saved} />
      <div className="row">
        <button className="primary" disabled={busy || uploading}>{busy ? "Saving…" : onboarding ? "Finish" : "Save profile"}</button>
        {onboarding && <button type="button" disabled={busy} onClick={(e) => submit(e, true)}>Skip for now</button>}
      </div>
    </form>
  );
}

export function AccountSettings({ viewer }: { viewer: Viewer }) {
  const [email, M] = useState(viewer.email), [password, P] = useState(""), [msg, S] = useState(""), [error, E] = useState("");
  async function changeEmail(e: FormEvent) {
    e.preventDefault();
    E("");
    S("");
    const { error } = await sb().auth.updateUser({ email: email.trim() }, { emailRedirectTo: callback("/settings") });
    if (error) return E(readable(error.message));
    S("Check both your old and new inboxes to confirm the change.");
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault();
    E("");
    S("");
    const problem = passwordProblem(password);
    if (problem) return E(problem);
    const { error } = await sb().auth.updateUser({ password });
    if (error) return E(readable(error.message));
    P("");
    S("Password updated.");
  }
  return (
    <section className="panel narrow auth">
      <h2>Account</h2>
      <p className="note">Your email is private and never shown on your profile.</p>
      <form onSubmit={changeEmail}>
        <label>Email<input type="email" required value={email} onChange={(e) => M(e.target.value)} /></label>
        <button className="btn" disabled={email.trim() === viewer.email}>Change email</button>
      </form>
      <form onSubmit={changePassword}>
        <Password label="New password" value={password} set={P} autoComplete="new-password" />
        <button className="btn" disabled={!password}>Change password</button>
      </form>
      <Status error={error} info={msg} />
      <button className="btn" onClick={async () => {
        const { error } = await sb().auth.signOut({ scope: "global" });
        if (error) return E("Could not sign out. Please try again.");
        location.href = "/";
      }}>Sign out on all devices</button>
    </section>
  );
}

export async function signOut() {
  const { error } = await sb().auth.signOut({ scope: "local" });
  return !error;
}
