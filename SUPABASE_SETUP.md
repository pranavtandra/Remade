# Supabase setup for Remade

Remade runs in one of two modes:

| Mode | When | Data |
| --- | --- | --- |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set | Real accounts (Supabase Auth) and the normalized Postgres schema in `supabase/migrations/003…012` |
| **Demo** | Local development only, with ENABLE_DEMO_MODE=true and all Supabase settings empty | Local SQLite with fictional seed data. Dev seed data never enters Supabase. |

The app never uses the service-role key. Every database call runs as the signed-in member (or anonymously) and is checked by Row Level Security.

---

## 1. Create the project

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard). The free tier is enough to start. Do not enable paid add-ons for this app.
2. In **Project Settings → API Keys**, copy the **Project URL** and the **publishable key** (`sb_publishable_…`). Older projects can use the legacy `anon` key instead.
3. Create `.env.local` (Git ignores it):

```bash
cp .env.example .env.local
```

Then set:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_AUTH_PROVIDERS=
```

Leave `NEXT_PUBLIC_AUTH_PROVIDERS` empty until you configure an OAuth provider (step 4).

In Vercel → Remade → Settings → Environment Variables, add both values separately for **Preview** (staging project) and **Production** (production project). Copy the project URL and publishable key from the matching Supabase project’s Connect dialog or API Keys settings. Never use a secret or service-role key. Leave ENABLE_DEMO_MODE unset. Rebuild after configuration changes because Next.js embeds public values at build time. Keep build and runtime values identical. Configuration checks validate format only. They do not contact Supabase.

Local development uses the same settings in .env.local. HTTP is permitted only for local loopback Supabase during development. To use fictional SQLite data instead, clear the URL, publishable key and legacy anon key, set ENABLE_DEMO_MODE=true, then run `npm run dev -- -H 127.0.0.1`. A partial configuration fails closed. The old REMADE_MODE=demo and BLOB_READ_WRITE_TOKEN settings cannot enable demo storage. Production builds and starts require Supabase even on a laptop.

## 2. Apply the database migrations

Migrations are plain, additive SQL files. Apply them in filename order: `001`, `002`, then `003` through `012`. None of them drops or resets data.

**Option A – Supabase CLI** (recommended):

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <project-ref>
```

```bash
npx supabase db push
```

**Option B – SQL editor:** open **SQL Editor** in the dashboard and run each file from `supabase/migrations/` in order.

What the migrations create:

| File | Contents |
| --- | --- |
| `001`, `002` | Legacy single-row demo store (`remade_state`, service-role only). Unused in Supabase mode and kept so existing databases are not altered. |
| `003_identity` | Communities, public `profiles` (no email column), preferences, memberships, mutes, blocks, follows, moderators, notifications and the sign-up trigger |
| `004_projects` | Projects and discussions, images, lineage relationships with cycle checks, history, analysis, and the atomic `save_project` RPC |
| `005_engagement` | Votes, bookmarks, threaded comments, comment votes, polls, task interest, step progress and adoption requests |
| `006_messaging` | Conversations, members and messages |
| `007_inventory_moderation` | Private inventory, inventory use, and reports |
| `008_storage_realtime` | `avatars` and `project-images` buckets with own-folder policies, and Realtime for messages and notifications |
| `009_feed_search` | The `feed` ranking/search function, popular tags, project family, and match candidates |
| `010_discovery` | `trending_topics`: top project tags per range (today, week, month, all time) for the Trending topics panel |
| `011_related_state` | Consistency rules for accepted answers, inventory use and other related rows |
| `012_sample_links` | Lets members remake, credit and save the built-in sample posts, which have no row of their own: `sample_links` (written only by the project's creator, visible wherever the project is), `sample_bookmarks` (private), `save_remake`, `lineage_family`, and sample makers' names reserved. Apply it before deploying the matching code; without it the site works, but those three actions say they are not switched on yet |

After applying them, check **Database → Tables**: every table should show **RLS enabled**.

### Generate TypeScript types (optional)

```bash
npx supabase gen types typescript --linked > lib/supabase/database.types.ts
```

The server layer currently uses explicit hand-written row types in `lib/server/mapping.ts`.

## 3. Configure Auth

In **Authentication → URL Configuration**:

- **Site URL**: your production URL, e.g. `https://remade.example`. Use `http://localhost:3000` for local-only projects.
- **Redirect URLs**: add each origin's callback, for example:
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/auth/confirm`
  - `https://<your-domain>/auth/callback`
  - `https://<your-domain>/auth/confirm`
  - Vercel previews, if you use them: `https://*-<team>.vercel.app/auth/callback`

In **Authentication → Sign In / Providers → Email**:

- Keep **Confirm email** on. Do not turn it off to work around email delivery problems; configure SMTP instead (below).
- Turn on **Secure email change** and **Secure password change**.
- Set minimum password length to 8 and require letters and digits (matches the sign-up form).

In **Authentication → Emails → Templates**, paste the branded templates from `supabase/templates/`. Each one links to `/auth/confirm?token_hash=…&type=…`, which verifies the token on the server:

| Template | File |
| --- | --- |
| Confirm signup | `confirmation.html` |
| Reset password | `recovery.html` |
| Change email address | `email_change.html` |
| Magic link | `magic_link.html` |
| Invite user | `invite.html` |
| Reauthentication | `reauthentication.html` |

**Email delivery:** Supabase's built-in sender is for testing only and is heavily rate-limited. For real users, add custom SMTP in **Authentication → Emails → SMTP Settings** (for example Resend, Postmark or SES; some are paid, so choose deliberately).

**Identity linking:** to let members connect GitHub from Settings, enable **Allow manual linking** in **Authentication → Sign In / Providers**.

## 4. OAuth providers (optional)

A provider button appears only when it is listed in `NEXT_PUBLIC_AUTH_PROVIDERS`. Add a provider there only after it works.

**GitHub**

1. GitHub → Settings → Developer settings → **OAuth Apps → New OAuth App**.
2. Callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Paste the Client ID and a new Client Secret into **Supabase → Authentication → Sign In / Providers → GitHub**, then enable it.
4. Remade requests only the default scopes (public profile and email). It never asks for repository access, and provider tokens are not stored.

**Google**

1. Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID** (Web application).
2. Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Configure the consent screen with the `email`, `profile` and `openid` scopes only.
4. Paste the Client ID and secret into **Supabase → Authentication → Sign In / Providers → Google**, then enable it.

Then set, for example, `NEXT_PUBLIC_AUTH_PROVIDERS=github,google` and redeploy.

## 5. Moderators

Moderator rights come from the `public.moderators` table, never from user-editable metadata. Clients cannot write to it. Add a moderator in the SQL editor:

```sql
insert into public.moderators (user_id)
select id from public.profiles where lower(username) = lower('their_username');
```

Moderators can read reports, resolve them, and remove posts and comments.

## 6. Run locally

```bash
npm install
```

```bash
npm run dev
```

Open `http://localhost:3000`, then sign up. The confirmation email links back to `/auth/confirm`. After confirming, onboarding asks for a username and optional profile details.

## 7. Tests

```bash
npm run test:db
```

This applies every migration to an in-process Postgres (PGlite) with Supabase-like roles. It then checks RLS and triggers as two different members and as an anonymous visitor. It needs no Supabase project or credentials. It cannot test Supabase Auth, Storage or Realtime services themselves; check those against a real project (checklist below).

```bash
npm test
```

```bash
npx tsc --noEmit
```

```bash
npm run build
```

### Manual checklist against a real project

- Sign up with email: the confirmation arrives, the link signs you in, and onboarding appears.
- Sign out, then sign in. A wrong password shows "Incorrect email or password."
- Forgot password: the email arrives, the link opens `/reset-password`, and the new password works.
- Publish a post with a photo. It appears in feeds, and the photo URL is under `project-images/<your id>/`.
- Save a draft. It shows only on your profile's **Drafts** tab, not in feeds, search or for other members.
- From a second account: vote, comment, follow and message. The first account sees notifications live.
- A second account cannot edit or delete the first account's post (the UI hides the controls; direct API calls fail).

## 8. Security model (summary)

- **Identity:** the server reads the member from the verified session (`getClaims`). Client-supplied user IDs are ignored, and inserts are checked with `auth.uid()` in RLS.
- **Privacy:** emails live only in `auth.users`. `profiles` contains public fields. Bookmarks, inventory, step progress, preferences, mutes, blocks and messages are readable only by their owner or participants.
- **Integrity:** vote and comment counts are maintained by triggers, and clients have no column grant to change them. Ownership, community and post kind are immutable after creation. Notifications are created only by trusted triggers.
- **Storage:** uploads, overwrites and deletes are limited to the member's own folder. Buckets accept only JPEG, PNG and WebP, up to 2 MB for avatars and 5 MB for project images.
- **Rate limits:** comments, messages, reports and adoption requests are rate-limited in the database. Auth endpoints use Supabase's limits.
- **Redirects:** `next` parameters accept only same-site relative paths (`lib/redirect.ts`).

## Known limitations

- Photos are shown only when their URL starts with `NEXT_PUBLIC_SUPABASE_URL`. If you change that URL (for example, to a custom domain), rewrite the stored `project_images.url` and `profiles.avatar_url` values first. Otherwise existing photos disappear from the editor, and saving a post would then delete them.

- Images in drafts are stored in the public `project-images` bucket under unguessable paths. Do not upload anything secret to a draft.
- Feed "Load more" requests a larger page (up to 500 posts) rather than using a cursor.
- Collaboration requests use direct messages, and messages do not support attachments.
- The legacy `remade_state` table from `001`/`002` is unused in Supabase mode. You may drop it manually once you no longer need demo data in that database.
