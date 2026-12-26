# Demo community

Fictional content for demonstrations: 40 posts (20 m/hardware, 20 m/software), 25 makers, 286 comments and seven remake families. No person, project or result described here is real. Never seed it into a project with real members, and never present its votes as traction.

## Local (recommended)

```bash
npm run demo
```

This seeds `demo.sqlite` and opens the app on http://127.0.0.1:3000 (`-- --port 3005` for another port). It ignores the Supabase and OpenAI settings in `.env.local`, so it cannot reach a hosted project. Create any local account to vote, save and comment.

| Command | Effect |
| --- | --- |
| `npm run demo:seed` | Add or refresh the demo. Timestamps move so the newest post is a few hours old. Safe to repeat. |
| `npm run demo:clean` | Remove the demo. Accounts and posts made by anyone else stay. |

Both use `demo.sqlite`, or the file named by `REMADE_LOCAL_DB`. Stop the app before running either.

## Hosted demo

Use a separate Supabase project that holds nothing else.

1. Create the project and apply `supabase/migrations/` (see `SUPABASE_SETUP.md`).
2. Before anyone signs up, seed it. Use the direct or session-pooler connection string, and the certificate from Database Settings → SSL:

```bash
DEMO_DATABASE_URL='postgresql://…' DEMO_DATABASE_CA=./prod-ca.crt npm run demo:supabase:seed -- --project <project-ref>
```

3. Point a separate deployment at the project. Run `demo:supabase:clean` with the same settings to remove the demo.

The connection string is a secret. Pass it in the shell only; the app never needs it.

The script refuses to run when:

- `NODE_ENV` is `production` or it is running on Vercel
- `--project` does not match the connection string (`local` for a local Supabase stack)
- the project already has accounts, or is the one the app is configured to use, unless this script seeded it before
- a demo username is already taken

Each run is one transaction, so a failure changes nothing.

## How it works

- `content/` is the writing. `dataset.mjs` turns it into records. `local.mjs` and `supabase.mjs` store them.
- Every id is derived from its content key and starts with `dec0de00-`. Seeding twice updates the same rows; cleanup deletes only those ids.
- Votes are ordinary one-per-account votes. 470 accounts named `demo-voter-001` onwards exist for this and say so in their bio.
- Hosted demo accounts have no password and an undeliverable `demo.remade.invalid` address. All their notifications are muted, so no notices or email are produced. Policies, grants and triggers are unchanged.
- Cleanup also removes what is attached to a demo post, such as a visitor's comment or vote on it. A visitor's own remake stays and loses the link to its source.
- Pictures (`public/101.webp` to `131.webp`, `public/avatars/`) were drawn for this demo. Three posts reuse AI-generated pictures already in the repository.

Check it with `npm run test:demo`.

## Needed from the frontend

Not implemented here because the profile and navigation UI is being redesigned separately.

1. **Visible demo label.** `data.demo` is true in local demo mode, but the interface only mentions it inside a menu. Show "Demo · fictional data" permanently in the shell. A hosted demo runs in Supabase mode, where `demo` is not set, so it also needs a public flag, for example `NEXT_PUBLIC_DEMO_ENVIRONMENT=true`. Do this before sharing a hosted demo.
2. **Avatars.** `data.profiles[username].avatar` holds `/avatars/<username>.webp`, but `trustedAvatar()` in `lib/supabase/env.ts` accepts remote URLs only, so letters are shown. Accepting `/^\/avatars\/[\w.-]+\.webp$/` as well is enough locally. Hosted profiles have no avatar because the database allows only `https://` URLs; the interface could fall back to the bundled file.
3. **Two outdated browser tests.** Since the profile redesign (`dc61221`), `npm run test:qa` stops in `tests/qa-social.mjs`: line 120 expects the old `#main .tabs` "Software" tab, and line 643 expects the old `.blank` empty state. They fail without the demo content too.
