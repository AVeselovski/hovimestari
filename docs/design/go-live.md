# Design: going live

Status: built, on `feat/go-live`, and proven in CI (the `image` and `restore` jobs). The runbooks in `docs/setup/` are finished and walked through; only Artur's run of `go-live.md` remains. The findings of both design reviews are answered in [Review round 1](#review-round-1-findings-answered) and [Review round 2](#review-round-2-findings-answered).

The owner's answers, 2026-12-01:

- The owner chose no mail. The live app runs without Resend: reset by mail is off, and a forgotten password is set with the `user:set-password` command on the server (`docs/setup/fly-backend.md`, "Set a password by hand"). The go-live has twelve steps and sets eight Fly secrets.
- The owner chose Frankfurt for both the server and the database.
- The owner chose two addresses on the sign-up list, his own (`YOU`) and a test user's (`TESTER`), who signs up on the live app after go-live.

What departed from this design as built:

- The data move is the dump and restore of section F, as designed. The reviews after it changed three things. Fly's Managed Postgres keeps `plpgsql`, `pg_stat_monitor` and `pgaudit` in every database, so `checks.sql` requires only `pg_trgm` and `unaccent` to be absent and ignores objects an extension owns, and `start-over.sql` drops only what the restore made. `dump-local.sh` takes its output file as an argument, writes a `.partial` file first and refuses a database behind or ahead of the checkout, so the runbook's own migration comparison went.
- Every action in `ci.yml` and `deploy-backend.yml` is pinned by commit, and the deploy pins `flyctl` 0.5.19. A manual "Run workflow" refuses unless CI passed on a push of that commit. `claude.yml` waits for a pull request of its own (`TODO.md`).
- CI installs the Postgres 16 client tools from PGDG, with the signing key's fingerprint checked, so `dump-local.sh`'s test finds a `pg_dump` 16 the same way everywhere. The `restore` job restores with psql 18.
- F.7's backup uses Homebrew's `postgresql@16` `pg_dump` through `fly mpg proxy`, never Docker's `host.docker.internal`.
- The runbooks write the owner's values to `~/hovimestari-go-live.env`, which every runbook loads with `source` and `cd "$REPO"`. The dump is `~/hovimestari-local.sql` and the counts `~/counts-local.txt`.
  Branch: `feat/go-live`, cut from `origin/master` at 2f52421
  Requested by: Artur, 2026-11-30: "Are we ready for next step, which I'd like to be live deploy? It will require my participation of course, but if you'd prepare the runbooks etc that would be great. For now I can do without google sign-in, but I need the app accessible from anywhere now, so I and Claude could operate it. Another thing we need is to be able to migrate the data I made on test account in local, to my production user then". Two days earlier: deploying and continuous integration is "the next major piece I'd like us to handle before attacking next feature sets", and "We're not making a production grade app here, it's faster for me to test live and give feedback often."
  Written: 2026-11-30, against the code at 2f52421. Amended the same day. The orchestrator ruled that the data move is a dump of his local database restored into the empty production database, replacing the per-account export and import tool of the first draft. That tool's design is kept, not built, in [Appendix: the per-account tool](#appendix-the-per-account-tool-not-built). Every fact about Fly.io, Vercel, Resend and Claude below was read from their documentation on 2026-11-30. The source is named where a runbook depends on it, and anything not verified says so.

## For the owner

**Not ready yet, but close: about two days of preparation on our side, then about two and a half hours of yours at the keyboard.** Nothing has ever been deployed or built as a server image, and three things stand between today and a live app you can trust:

1. **The database plan in the Fly runbook is one Fly no longer supports.** Fly's supported database is now its Managed Postgres, and it does not run in Stockholm. The nearest places it runs are Frankfurt and Amsterdam. So the app and its database move to Frankfurt. From Helsinki you will not notice the difference.
2. **Anyone on the internet could make an account today.** Sign-up has no gate. We add one small setting: a list of email addresses that may sign up. Everyone else is turned away.
3. **One known bug gets worse once assistant changes are on**: sheets in Settings that cannot be closed. The same fault also kept a Copy sheet on the Day tab from closing after an entry's sheet had been open. You want Claude to make changes, so it is fixed before going live, in one place for every screen.

Everything else is preparation we can do and prove without you: a check on every pull request that builds the real server image and starts it the way Fly will, a second check that copies a test database the way you will copy yours and confirms every day and recipe reads the same afterwards, the automatic deploy, and rewritten runbooks.

**What happens to your local data.** Your laptop's whole database moves to the live app as it is, before the server starts for the first time. That is your account with its password, everything you made with it, and the Fineli foods exactly as your laptop has them. Then one small script, which we write and test here, removes what must not go live: every other account on your laptop's database, every sign-in session, and every assistant key with its activity record. If your test account's address is not the one you want to use, the same script changes it. The app has no screen for changing an address. You then sign in on the live app with that address and your laptop's password, change the password in Settings if it was a throwaway, and make new assistant keys. Your laptop's database is only read, never changed. The copy is all or nothing: if anything fails on the way, the live database is left empty and you run it again. You check it by comparing a few counts on both sides, then by opening last week on your phone. If the live database refuses the copy for a reason only it can show, you still go live the plain way, with an empty account and Fineli loaded from your folder, and we build a tool to bring your data across afterwards.

**Choices that are yours, each with what we build until you say otherwise:**

1. **Who may sign up.** Recommended: only addresses you list in a setting on the server. You will not sign up yourself, because your account comes with your data, but the list must still name your address. It turns away everyone else, and adding someone in your household later is one command. The alternatives: anyone may sign up, which also brings the Open Food Facts licence question you left until the app opens to others; or a switch that closes sign-up entirely, which means opening it for a while each time someone joins.
2. **Addresses.** Recommended: start on the hosts' own names, `hovimestari.vercel.app` for the app and `hovimestari-backend.fly.dev` for the server Claude connects to. Both looked free today, and the runbook checks before anything depends on them. No domain to buy and no DNS to set. Moving to a domain of your own later costs one reinstall of the app on your phone, one new sign-in, and updating the address in each Claude connection. If you already own a domain you are happy to use, say so and we use `app.` and `api.` under it from the start, about 20 extra minutes of DNS.
3. **Region and sizes, and what they cost.** Recommended: Frankfurt, one small always-on server machine (shared CPU, 512 MB) and Fly's smallest Managed Postgres, the Developer plan. It has two database machines with automatic failover, up to 5 GB and a daily backup kept for one day. Our estimate: about 4.30 dollars a month for the server and 4 dollars for the database, about 8.30 dollars a month. Correction 2026-12-02: the owner's account is on Pay As You Go, which has no 5 dollar allowance (docs.fly.io/about/free-plan: "Pay As You Go ... bills all usage at standard rates, without the $5"), so all 8.30 is billed. The Developer plan is open to Pay As You Go accounts, in the CLI and the dashboard (docs.fly.io/postgres/developer-plan). Vercel's free Hobby plan and Resend's free tier cost nothing. The bigger database plan, with backups kept for ten days and restore to any moment, costs about 34 dollars a month more.
4. **Assistant changes switched on.** Recommended: on, because you asked for Claude to operate the app. A key you make to read and write then lets Claude log, plan, edit and remove entries, add and edit your own foods, saved meals and recipes, and set targets. Every change shows in Settings under Activity, and you can revoke a key at once. Deleting a food, a saved meal or a recipe still waits for your press in the Library.
5. **Password reset mail.** Recommended: Resend's shared test sender for now. It needs no domain, but it delivers only to the address your Resend account is registered with, so register Resend with the address you will sign in with. A reset for anyone else in the household needs a domain of your own verified in Resend.
6. **Backups.** Recommended: Fly's daily backup, plus a full copy of the live database to your laptop whenever you want one, made with a Postgres 16 `pg_dump` from Homebrew through Fly's database tunnel. The runbook gives the commands. The alternative is the bigger database plan above.
7. **Claude sessions working in this repository.** Recommended: no assistant key is committed anywhere. If you want a Claude Code session in the cloud to use the live app, you make a separate key for it and put it in that environment's settings, so revoking it stops that session alone.

**What you will do, in order, with rough times.** Everything is in one runbook, "Go live", which links the others:

1. Answer the choices above. 5 minutes.
2. Get ready on your Mac: a Fly account with a card, `flyctl`, the Postgres command-line client from Homebrew, Docker running with your local database, and your copy of the code on `master` with its database changes applied. 15 minutes.
3. Create the server app on Fly. This confirms its name is yours. 5 minutes.
4. Generate the secret the web app and the server share, and save it in your password manager at once. Create the Vercel project, give it three values and deploy it. Note the address Vercel gives it. 15 minutes.
5. Create the database in Frankfurt and run one check file on it that our side cannot run. 10 minutes. If a check fails, stop there and tell us.
6. Copy your laptop's database into it, run the clean-up script, and compare the counts. 20 minutes.
7. Make a Resend account and a key. 10 minutes.
8. Connect the database to the server app and set the server's secrets, each generated on your machine, with the web address from step 4. 10 minutes.
9. Deploy the server for the first time with one command. 10 minutes, most of it waiting.
10. Sign in on your laptop at the live address, change your password if it was a throwaway, and ask for a reset link to see the mail arrive. 10 minutes.
11. Open the app on your phone, add it to the home screen and sign in there once. 5 minutes.
12. Make an assistant key in Settings and connect Claude. 10 minutes.
13. Switch on automatic deploys: make a Fly deploy token and put it in GitHub. 5 minutes.

From then on, a merge to `master` reaches the live app on its own: the web app within a few minutes, the server once its checks have passed. A failed database change leaves the running version untouched and GitHub tells you by email.

**What to open and try once it is live:** sign in on your phone from the home screen app, open yesterday and last week and see your days as they were on your laptop, log a food, scan one barcode you have not scanned before, then ask Claude what you ate yesterday.

## 0. Product decisions the owner may want to shelve

| #    | Fork                                                                                                                                                | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                  | Cost if flipped                                                                                                                                                                                    |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | Who may sign up: open sign-up, an allow list of addresses, a switch that closes sign-up, or invitations                                             | **An allow list**, `SIGNUP_ALLOWED_EMAILS`, required in production, `*` for anyone. One setting, no window when strangers can join, works for Google later, and keeps the app closed until the Open Food Facts licence question is settled (`TODO.md`). On day one it names his address and protects against everyone else: his own account arrives with the restore and never signs up. | Open: set `*`, nothing to build. Closing switch: the same check reading a boolean, one file. Invitations: a table, routes, mail and a Settings screen, days of work.                               |
| 0.2  | Hosts' own names or a domain of his                                                                                                                 | **Hosts' names now**: no DNS, no purchase. The refresh cookie lives on the web app's own host and the API takes a bearer token, so no cookie crosses sites either way.                                                                                                                                                                                                                   | Domain later: Vercel and Fly certificates and DNS, `CORS_ORIGIN`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL`, a reinstall of the PWA, a new sign-in, the MCP address in every connection.               |
| 0.3  | Region: Frankfurt, Amsterdam, or Stockholm with a Postgres outside Fly                                                                              | **`fra` for Fly, `fra1` for Vercel functions.** Managed Postgres is not offered in `arn`. Frankfurt has both Fly Managed Postgres and a Vercel region, so the relay, the API and the database sit together, for latency.                                                                                                                                                                 | `ams`: Vercel has no Amsterdam region, so every relayed call adds a hop between cities. A Stockholm Postgres from another provider: a second account, a public database endpoint and its password. |
| 0.4  | Database plan: Managed Postgres Developer (4 dollars) or Basic (38 dollars plus storage)                                                            | **Developer.** One household, a few MB of rows. No PgBouncer, so the pool's session settings work as they are.                                                                                                                                                                                                                                                                           | Basic: about 34 dollars a month more, a dashboard change. The pool's session settings move to `ALTER ROLE ... SET` first if the pooled URL is used.                                                |
| 0.5  | Assistant changes in production                                                                                                                     | **On** (`MCP_WRITES_ENABLED=true`), after the sheet key fix (0.11). He asked for Claude to operate the app.                                                                                                                                                                                                                                                                              | Off: leave the secret unset. Keys then read only.                                                                                                                                                  |
| 0.6  | Reset mail: Resend's shared test sender, or a verified domain of his                                                                                | **Test sender**, `onboarding@resend.dev`, with his Resend account on the address he signs in with.                                                                                                                                                                                                                                                                                       | Own domain: DNS records in Resend and `EMAIL_FROM` on Fly. No code.                                                                                                                                |
| 0.7  | Backups: Fly's daily backup kept for a day plus his own full copy, or the Basic plan                                                                | **Fly's daily backup plus a `pg_dump` to his laptop on demand**, through `fly mpg proxy` and the same Postgres 16 client as the move.                                                                                                                                                                                                                                                    | Basic plan, as 0.4. A scheduled GitHub job is rejected (section g).                                                                                                                                |
| 0.8  | The data move: restore his whole local database into the empty production database, or a per-account export and import                              | **Restore the whole database, then a committed clean-up script.** Production is empty at go-live, so a restore brings every id, every figure and the Fineli catalogue exactly, retired foods included. The per-account tool is designed (appendix) and built only if the restore fails at his keyboard or a later move needs it.                                                         | The per-account tool: the largest slice of the first draft, with the Fineli matching the review found a blocker in.                                                                                |
| 0.9  | Deploy order: web and backend deploy independently, each change working against the other side one deploy behind; or the web waits for the backend  | **Independent, with the one-deploy compatibility rule** in `CLAUDE.md`. The installed app can run an old build for days anyway, so the rule is needed whatever the order.                                                                                                                                                                                                                | Web waits: Vercel's Git deploys off, a deploy hook called from the backend workflow, and a token for it.                                                                                           |
| 0.10 | A Claude Code session in the cloud gets a key                                                                                                       | **No key in the repository.** He makes a separate key per place. Committing an `.mcp.json` would hand every agent that runs tests here write access to his real data.                                                                                                                                                                                                                    | None to build either way.                                                                                                                                                                          |
| 0.11 | Defect: sibling sheets share a key, so React keeps the wrong one. Settings' Connected AI (`TODO.md`) and `DayTab.tsx`'s week, copy and entry sheets | **Fix in this change, in `useSheetTarget`**: one counter for the module, so every open everywhere gets a key no other sheet holds. 0.5 makes the Settings case reachable, and the Day tab case is reachable today.                                                                                                                                                                       | Prefix the keys at each call site, as `RecipesTab` does. Easy to forget at the next site.                                                                                                          |
| 0.12 | Defect: the backend pool never recycles a connection, and Fly's proxy closes a connection after 10 minutes on its own restarts                      | **Fix in this change**, `maxLifetimeSeconds: 600`, as Fly's client guide says.                                                                                                                                                                                                                                                                                                           | None.                                                                                                                                                                                              |
| 0.13 | Settings shows setup steps for Claude Code and Claude Desktop only. Claude's help documents a fixed key in "Request headers" for claude.ai          | **File separately.** The connect runbook covers claude.ai.                                                                                                                                                                                                                                                                                                                               | A third set of steps in Settings and its catalog lines.                                                                                                                                            |
| 0.14 | Defect: an installed app running an old web build meets a new API with no way to ask for a reload (`TODO.md`)                                       | **File separately.** It stays Artur's decision. The one-deploy compatibility rule keeps the gap small.                                                                                                                                                                                                                                                                                   | None here.                                                                                                                                                                                         |

## 1. Requirements validation

Verdict: **aligned, with gaps resolved by stated assumptions.** Going live is in scope ("a hosted web app, installable on a phone"). One thing goes past the requirements and needs wording from Artur: who may sign up. The data move is a one-time operator step and needs no requirement.

| Requirement                        | How this design meets it                                                                                                                                                                                     | Note                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Scope: hosted, installable         | Fly.io backend and Managed Postgres in `fra`, Vercel web, HTTPS on both hosts, so the PWA installs and the camera works                                                                                      |                                                                    |
| FR-AUTH-01 sign up with email      | Sign-up works for the addresses the operator lists                                                                                                                                                           | Drift: the requirement says "a person". Proposed wording below     |
| FR-AUTH-02 Google                  | Off: no Google values, no button, Google routes answer `google_unavailable`. A first Google sign-in, once Google is on, passes the same list                                                                 |                                                                    |
| FR-AUTH-04 reset by email          | Resend, required by the backend in production. With the test sender only the Resend account's own address receives mail                                                                                      | A household member's reset needs a verified domain (0.6)           |
| FR-AUTH-06 rate limits             | Unchanged. Unrelayed calls key on `Fly-Client-IP`, relayed calls on Vercel's `x-real-ip`                                                                                                                     |                                                                    |
| FR-AUTH-07, NFR-PRIV-02 deletion   | Unchanged. Fly's daily backup keeps a deleted account for up to a day, outside the live database                                                                                                             |                                                                    |
| FR-AI-01 to 17                     | `/mcp` public at the backend's origin. `MCP_WRITES_ENABLED=true`. Local connection keys are deleted after the restore, so no key made on the laptop works live                                               |                                                                    |
| FR-AI-14 setup steps               | Settings shows Claude Code and Claude Desktop with the live URL, computed from `NEXT_PUBLIC_API_URL`                                                                                                         | claude.ai steps live in the runbook (0.13)                         |
| FR-AI-16 operator switches         | Unchanged, Fly secrets                                                                                                                                                                                       | The sign-up list is the same kind of setting                       |
| FR-FOOD-02, section 5 Fineli       | The restore brings his catalogue as it is. Later releases load with the Fineli import from the built image                                                                                                   |                                                                    |
| Section 5 Open Food Facts          | Looked up from the Fly machine. One real lookup is part of the go-live check                                                                                                                                 |                                                                    |
| NFR-SEC-02, 03                     | Unchanged. The restore carries the bcrypt hash of his password, never a clear password. Refresh-token rows are deleted by the clean-up                                                                       |                                                                    |
| NFR-SEC-04 logs                    | The clean-up prints counts only                                                                                                                                                                              |                                                                    |
| NFR-PRIV-01 personal data          | The dump goes from his laptop to the database through `fly mpg connect`'s WireGuard tunnel. It never touches GitHub, CI or the Fly app machine. Other local accounts are deleted before the app first starts | The dump file stays on his laptop as his copy                      |
| NFR-PWA-01, 02                     | HTTPS origin, the existing manifest and worker                                                                                                                                                               | Real iPhone check stays with Artur                                 |
| NFR-AI-03 tools in the same change | The sign-up list is a server setting, and the restore and clean-up are operator steps. Neither is something a user does on screen, so neither ships a tool                                                   | An assistant must never be able to replace or overwrite an account |
| Account, Later: data export        | Not built. Unrelated to the restore                                                                                                                                                                          |                                                                    |

**The problems, stripped of mechanism:**

1. The app runs where his phone, his laptop and a connected Claude can reach it, without Google.
2. He does only what needs his accounts, cards and secrets, from exact runbooks, and everything else is proven before he starts.
3. What he made locally becomes his on the live app, unchanged in every figure, once, into an empty database.
4. After the first deploy, a merge reaches the live app without him.

No mechanism was prescribed beyond "runbooks". Two paths were tested against the forced-workaround rule. The runbook's `flyctl postgres create` is unsupported by Fly, so it was replaced. The first draft's per-account export and import tool solved a harder problem than go-live has: merging into a database that already holds a different Fineli catalogue. It needed shared-row matching that broke on Fineli foods his laptop retired but a fresh release lacks. A restore into an empty database has no such case. It needs one clean-up script, which is a step of the mechanism, not a workaround around it.

**Changes proposed that nobody asked for** (each also in section h): the sign-up allow list (0.1), the sheet key fix (0.11), the pool's connection lifetime (0.12), the one-deploy compatibility rule (0.9).

**Requirements drift, with proposed wording for Artur:**

- New **FR-AUTH-08**: "The system shall let the operator limit sign-up to a list of email addresses, or open it to anyone. A sign-up from an address not on the list is refused, by password and by Google alike. Signing in is never limited by the list."
- Section 2, "no administrator role in the app": unchanged. The list is set on the server, as the connected-AI switches are.
- The first draft proposed a section 5 line on moving an account. Withdrawn: the restore is a one-time go-live step, not a capability of the app.

## a) Overview

Hovimestari goes live on Fly.io (backend, Managed Postgres Developer, Frankfurt) and Vercel (web, Hobby, functions in Frankfurt), on the hosts' own names, with Google off, Resend's test sender, sign-up limited to listed addresses and assistant changes on. His local database is dumped with the Postgres 16 `pg_dump` inside his compose container and restored into the empty Managed Postgres database with `fly mpg connect -f`, before the server's first deploy, so the release command finds every migration applied. A committed SQL file then removes other accounts, sessions, reset links, keys with their activity and the undo buffer, and can change his address. Before Artur starts, CI proves the real backend image on every pull request, and a second job seeds a database through the app's own services, dumps and restores it with the runbook's commands into a database owned by a role that is not a superuser, runs the clean-up, boots the app on it and compares the read services' answers before and after. After the first manual deploy, a workflow deploys the backend once CI passes on the tip of `master`, and Vercel's Git integration deploys the web. One top-level runbook walks the path.

## A. The readiness audit

Walked on paper from an empty Fly organisation and an empty Vercel account to a sign-in on a phone, against 2f52421. The design review confirmed every claim about the code. Severity: **Blocker** stops going live, **Major** breaks or degrades something real, **Minor** is cheap and worth doing, **Unknown** can only be learned at Artur's keyboard, **OK** checked and fine.

### A.1 The image build

- **OK, high confidence, never built here.** `apps/backend/Dockerfile` is byte for byte `finanssiappisV2`'s except for names, and finanssi deploys from it on the same pnpm 10.33.0. Stages: install with the lockfile, build `packages/types` then the backend, a fresh `--prod` install, a `node:22-alpine` runtime as a non-root user.
- OK: bcrypt ships a `linux-x64` musl prebuild, so Alpine needs no compiler. The root `prepare` script calls `git`, which Alpine lacks, and ends in `|| true`.
- OK: `packages/types` exports `dist` only, and the build stage builds it first.
- **Major: never built anywhere.** No Docker daemon in the agents' container. Fixed by the CI image job (D.3), which builds without `--target`, so the runtime stage is the one proven. Fly rebuilds from the same Dockerfile on its own builder, so the image that ships is built the same way, not the same bytes. Accepted.
- OK: the Fineli import runs from the image (`node /app/apps/backend/dist/scripts/fineliImport/index.js <dir>`), for later releases. Go-live itself needs no import, because the restore brings the catalogue.
- OK, by design: the MCP smoke is not runnable in the image. It runs in CI as today.
- OK: Node's full ICU. The image job checks a Finnish month name in `Europe/Helsinki`.

### A.2 `apps/backend/fly.toml`

- **Blocker: `primary_region = "arn"`.** Managed Postgres is not offered in `arn` (docs.fly.io/reference/regions, MPG column). The app goes where its database is, for latency: every request makes several database round trips. Change to `fra`.
- **Major: `DB_POOL_MAX = "8"`.** The Developer plan allows 20 connections in all ("Up to 20 connections, straight to Postgres", docs.fly.io/postgres/developer-plan), shared with the release command and an operator's `psql`. Set `5`. Closes the `TODO.md` item.
- **Minor: no `kill_timeout`.** The backend drains for up to 10 seconds, Fly's default stop comes after 5. Set `kill_timeout = 15` (docs.fly.io/reference/configuration: default 5, maximum 300).
- OK: `/livez` never touches the database. `/health` queries it, for monitoring.
- OK: `release_command` runs `drizzle-kit migrate` on a temporary machine before the new version takes traffic, and a non-zero exit stops the deploy (docs.fly.io/reference/configuration). drizzle's node-postgres migrator applies all pending migrations in one transaction (read from drizzle's source, unverified on Fly). After the restore, the first deploy's release command finds every migration in `drizzle.__drizzle_migrations` and applies none.
- OK: `auto_stop_machines = "off"`, `min_machines_running = 1`. No cold start for the web or an MCP call.

### A.3 Postgres

- **Blocker: `flyctl postgres create` in `docs/setup/fly-backend.md`.** It still exists, but "Unmanaged Fly Postgres is not supported by Fly.io Support" (docs.fly.io/flyctl/postgres), Fly's guides now describe only Managed Postgres (docs.fly.io/postgres), and finanssi's `TODO.md` records it as getting no fixes. Use `fly mpg create --plan dev-256` (docs.fly.io/postgres/developer-plan, flyctl 0.5.15 or later).
- OK: Developer plan clients connect straight to Postgres with no PgBouncer, so the pool's startup parameters work as they are ("You don't need PgBouncer settings", same page). SSL is on by default (docs.fly.io/postgres/client-configuration).
- **Major: no connection lifetime.** Fly asks node-postgres users to set `maxLifetimeSeconds: 600` (same page). Add it.
- OK: auto-pause after 15 minutes without a connection never happens while the backend runs (`min: 2` in the pool, `/health` every 30 seconds). After an outage of the backend itself, the first requests could answer 503 for about half a minute while the cluster wakes. The release command's connection has no connect timeout, so a deploy against a paused cluster waits and succeeds. Accepted.
- **Unknown: whether the database fits.** Migration `0001` needs `UTF8`, the ICU collation `fi-x-icu`, `pg_trgm` and `unaccent` created in `public`, and functions created in `public`. On Postgres 15 and later only a role with `CREATE` on schema `public` may create there, which `has_database_privilege` does not show. Both extensions are on Fly's list (docs.fly.io/postgres/extensions). ICU is not mentioned. The checks in `scripts/go-live/checks.sql` (section F) run before the restore, as the same role the app will use. A missing collation stops the go-live: food search sorts by it, and the fallback is a Postgres outside Fly. A check he skips costs a failed restore, which leaves the database empty, or a failed deploy, never data.
- **Minor: version.** `fly mpg create` defaults to Postgres 17. Local and CI run 16. Create with `--pg-major-version 16`, so the dump from his compose container's Postgres 16 restores into the same major.
- **Major: backups.** Developer keeps one daily backup for one day, and Fly's page says to keep a `pg_dump` of anything you cannot lose. Covered by a `pg_dump` through `fly mpg proxy` (0.7, section F).
- Storage: 5 GB maximum including the write-ahead log. Today's data is a few MB plus Fineli. Cover images in Postgres would bring the cap into view after a few thousand. Noted in section h.
- **Major: `fly mpg connect` needs `psql` on his Mac** ("psql must be installed and on your PATH", docs.fly.io/flyctl/mpg-connect). His Postgres runs in Docker. Settled with the move's tools (F.2): `brew install libpq`.
- **Major: the role.** `fly mpg attach` and `fly mpg connect` both ask for a user and database in a terminal, and take the cluster's defaults without one (docs.fly.io/flyctl/mpg-attach, mpg-connect). Every runbook command passes `--username fly-user --database fly-db`, the defaults Fly's client guide shows in its URLs, so the checks, the restore and the app use one role, and the restored objects belong to the role the app connects as. The runbook says to confirm the two names in the dashboard's Connect tab before the first command.
- Minor: `fly mpg attach` prints the connection string with its password. The runbook has him clear the terminal.

### A.4 Every env var and secret the code reads at 2f52421

Backend (`apps/backend/src/lib/env.ts`, plus `DATABASE_URL` in the scripts and `drizzle.config.ts`):

| Name                        | Required                   | Default                      | Where set in production                  | Value                                                                                                                                      |
| --------------------------- | -------------------------- | ---------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                  | no                         | `development`                | `fly.toml [env]`                         | `production`                                                                                                                               |
| `PORT`                      | no                         | `3001`                       | `fly.toml [env]`                         | `3000`                                                                                                                                     |
| `DATABASE_URL`              | yes                        |                              | Fly secret, written by `fly mpg attach`  | the direct URL                                                                                                                             |
| `DB_POOL_MAX`               | no                         | `5`                          | `fly.toml [env]`                         | `5`                                                                                                                                        |
| `JWT_ACCESS_SECRET`         | yes, 32+                   |                              | Fly secret                               | `openssl rand -hex 32`                                                                                                                     |
| `JWT_REFRESH_SECRET`        | yes, 32+                   |                              | Fly secret                               | `openssl rand -hex 32`                                                                                                                     |
| `JWT_ACCESS_EXPIRES_IN`     | no                         | `15m`                        | `fly.toml [env]`                         | `15m`                                                                                                                                      |
| `JWT_REFRESH_EXPIRES_IN`    | no                         | `7d`                         | `fly.toml [env]`                         | `7d`                                                                                                                                       |
| `CORS_ORIGIN`               | yes                        |                              | Fly secret                               | the web origin Vercel assigned                                                                                                             |
| `FRONTEND_URL`              | yes                        |                              | Fly secret                               | the same. Reset links are built from it                                                                                                    |
| `BFF_SECRET`                | yes, 32+                   |                              | Fly secret, and the same value on Vercel | generated once, **saved in his password manager at that moment**. Lost: generate a new one and set it on both hosts, then redeploy the web |
| `BFF_SECRET_PREVIOUS`       | no                         |                              | Fly secret, only during a rotation       |                                                                                                                                            |
| `GOOGLE_*` (four)           | all or none                | off                          | not set                                  |                                                                                                                                            |
| `RESEND_API_KEY`            | **yes in production**      |                              | Fly secret, through `fly secrets import` | from Resend                                                                                                                                |
| `EMAIL_FROM`                | yes with the key           |                              | Fly secret                               | `Hovimestari <onboarding@resend.dev>`                                                                                                      |
| `OFF_BASE_URL`              | no                         | world.openfoodfacts.org      | not set                                  |                                                                                                                                            |
| `OFF_USER_AGENT`            | no                         | `Hovimestari/<version>`      | optional Fly secret                      | with a contact, if he chooses (`TODO.md`)                                                                                                  |
| `MCP_ENABLED`               | no                         | `true`                       | not set                                  |                                                                                                                                            |
| `MCP_WRITES_ENABLED`        | no                         | `false`                      | Fly secret                               | `true` (0.5)                                                                                                                               |
| **`SIGNUP_ALLOWED_EMAILS`** | **new, yes in production** | open in development and test | Fly secret                               | his address, comma separated for more, `*` for anyone                                                                                      |

Web (`apps/web`):

| Name                                         | Read at               | Where set                      | Value                                                                                                                               |
| -------------------------------------------- | --------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`                        | build time, inlined   | Vercel, Production and Preview | `https://<APP>.fly.dev/api/v1`. The MCP address is derived from it. **Set before the first build**: a later change needs a redeploy |
| `BACKEND_URL`                                | run time, server only | Vercel, Production and Preview | `https://<APP>.fly.dev`                                                                                                             |
| `BFF_SECRET`                                 | run time, server only | Vercel, **Production only**    | the same value as Fly's                                                                                                             |
| `VERCEL`                                     | run time              | Vercel's system variables, on  | makes the relay ignore `LOCAL_PRODUCTION_RELAY`                                                                                     |
| `NEXT_DEV_ORIGINS`, `LOCAL_PRODUCTION_RELAY` | development only      | not set                        |                                                                                                                                     |

The web deploys before the backend exists (step 4). It builds and shows its sign-in page, and sign-in answers "Hovimestari cannot be reached right now" until step 9. Harmless.

### A.5 Cookies, sessions and the two hosts

- OK. The browser calls the API cross-origin with a bearer access token and no cookie. The refresh token lives in the `__refresh_token` cookie on the web app's own host, `httpOnly`, `Secure`, `SameSite=Strict`, path `/api/auth`, set by the web's route handlers. No cookie crosses the two hosts.
- OK: the installed PWA on iOS keeps its own storage apart from Safari, so he signs in once inside the installed app.

### A.6 CORS

- OK: `CORS_ORIGIN` is the web origin. Vercel previews cannot sign in, since `BFF_SECRET` is Production only.
- **Major (ordering): the Vercel name.** If `hovimestari` is taken, Vercel assigns another domain, and a `CORS_ORIGIN` set beforehand would refuse every sign-in and put the wrong host in reset links. The go-live order creates the Vercel project in step 4, reads the assigned domain from the project page, and sets the Fly secrets from it in step 8.

### A.7 Rate limits behind Fly's proxy

- OK: no `trust proxy`. Unrelayed calls key on `Fly-Client-IP`. Relayed sign-ins key on the browser address the web server reads from Vercel's `x-real-ip` and vouches for with `BFF_SECRET`.
- Known, in `TODO.md`: Fly's outbound address may be shared, so Open Food Facts' 15 reads a minute may be shared. A static egress address is about 3.60 dollars a month. Not bought.

### A.8 The MCP endpoint and Claude

- URL: `https://<APP>.fly.dev/mcp`, a static bearer key. Settings shows it.
- Claude Code: the command Settings prints. Claude Desktop: the `mcp-remote` config Settings prints, proven on his Mac against a local server.
- claude.ai on the web and in the phone apps (support.claude.com article 11175166, read 2026-11-30): Customize, Connectors, Add, Add custom connector, a name and the URL. Under Authentication choose **No sign in**. Under **Request headers** add `Authorization` with the value `Bearer ` and the key. `/mcp` answers 401 without a `resource_metadata` hint and has no `/.well-known` route, so "No sign in" with the header is the path. Calls come from Anthropic's cloud for every Claude client, mobile apps included. Free accounts get one custom connector.
- **Unknown: whether Anthropic's connector sends `Origin`.** `/mcp` answers 403 to any `Origin`. If claude.ai sends one, the first connection fails with `POST /mcp 403` in `fly logs`, and the fix is a small separate change, an `MCP_ALLOWED_ORIGINS` list. No page or report settles it.
- OK: Claude Code sessions in Anthropic's cloud reach `fly.dev`.

### A.9 The service worker and a new deploy

- OK for the first deploy: no old client exists.
- Known, in `TODO.md`: an open page keeps its old JavaScript until a reload, and an installed app can stay open for days. Section e makes the one-deploy compatibility rule explicit.

### A.10 Email

- **Major: production refuses to start without `RESEND_API_KEY` and `EMAIL_FROM`.** Only password reset sends mail. Resend's test sender refuses any address but the account's own ("You can only send testing emails to your own email address", resend.com/docs/knowledge-base/403-error-resend-dev-domain). The backend logs `[auth] password reset mail failed`, and the screen shows the usual neutral answer. So: Resend account on the address he signs in with (0.6).

### A.11 Google switched off

- OK: no `GOOGLE_*` anywhere. `GET /auth/providers` answers `{"google":false}`, no button, Google routes answer 404. No start-up failure.

### A.12 Open Food Facts from Fly

- Unknown until live (`TODO.md`): the go-live check looks up one product that exists and one that does not, and reads the two log lines.

### A.13 Time zones and the day boundary

- OK: "today" is `calendarDate(now, user.time_zone)`, the device's zone. The server's UTC never matters. The restore carries his stored zone.

### A.14 Logs

- OK: `fly logs -a <APP>` and Vercel's function logs. No log shipping.

### A.15 The web build on Vercel

- **Major: the build depends on Vercel detecting Turborepo.** `@hovimestari/types` resolves to `dist`. Pin `buildCommand: turbo run build` in `apps/web/vercel.json` (vercel.com/docs/monorepos/turborepo). CI's `pnpm build` runs the same graph.
- **Major: function region.** New projects run functions in `iad1`, and Hobby gets one region (vercel.com/docs/functions/configuring-functions/region). Set `"regions": ["fra1"]` in `apps/web/vercel.json`.
- Minor: add `!.next/cache/**` to `turbo.json`'s build outputs.
- **Minor: the Node version.** Vercel: the major in `engines.node` overrides the project setting, and `>=22` maps to the newest major (vercel.com/docs/functions/runtimes/node-js/node-js-versions). Pin `"engines": { "node": "22.x" }` in `apps/web/package.json`. Which `package.json` Vercel reads with root directory `apps/web` is **unverified**. The runbook's check: the build log names Node 22. If it names another, the root `package.json` takes the same pin.

### A.16 Runbooks and TODO

- **Major: every runbook in `docs/setup/` predates most features.** Rewritten in the docs slice (section G).
- `TODO.md`: the items this change resolves are listed in section i.

## b) Components and responsibilities

| Component                                                                                | Change                                       | Owns                                                                                                                                      | Depends on                                |
| ---------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `apps/backend/src/lib/env.ts`                                                            | modified                                     | `SIGNUP_ALLOWED_EMAILS`: parse, normalise, required in production                                                                         | zod                                       |
| `apps/backend/src/lib/signUpList.ts`                                                     | new                                          | `mayCreateAccount(email): boolean`, and the boot log line                                                                                 | `env`                                     |
| `apps/backend/src/routes/auth.ts`                                                        | modified                                     | `POST /auth/register` refuses an unlisted address with 403 `sign_up_closed`, before the existing-account check                            | `signUpList`                              |
| `apps/backend/src/lib/passport.ts`, `routes/authGoogle.ts`                               | modified                                     | a first Google sign-in of an unlisted address creates nothing and ends in `google_sign_up_closed`                                         | `signUpList`                              |
| `apps/backend/src/lib/errors.ts`, `packages/types/src/errors.ts`                         | modified                                     | two codes and their API messages                                                                                                          |                                           |
| `apps/backend/src/db/index.ts`                                                           | modified                                     | `maxLifetimeSeconds: 600`, the PgBouncer comment                                                                                          | pg 8.23                                   |
| `scripts/go-live/checks.sql`                                                             | new                                          | the database checks, run before the restore                                                                                               |                                           |
| `scripts/go-live/after-restore.sql`                                                      | new                                          | the clean-up after the restore: other accounts, sessions, reset links, keys and activity, undo buffer, an optional new address, `ANALYZE` |                                           |
| `scripts/go-live/counts.sql`                                                             | new                                          | the counts compared on both sides                                                                                                         |                                           |
| `scripts/go-live/dump-local.sh`                                                          | new                                          | the one dump command, so the runbook and CI run the same flags                                                                            | docker compose                            |
| `apps/backend/src/scripts/goLive/__tests__/proof/restoreProof.ts`                        | new                                          | the proof's seeding and its reads through the read services, CI only                                                                      | the write and read services, test seeding |
| `apps/backend/src/scripts/goLive/__tests__/afterRestore.db.test.ts`                      | new                                          | the clean-up's rules on a throwaway database                                                                                              | `seedOneOfEach`                           |
| `apps/backend/fly.toml`                                                                  | modified                                     | `fra`, `DB_POOL_MAX = 5`, `kill_timeout = 15`, comments                                                                                   |                                           |
| `apps/backend/Dockerfile`                                                                | modified only if the image job finds a fault |                                                                                                                                           |                                           |
| `.github/workflows/ci.yml`                                                               | modified                                     | two jobs: `image` and `restore`                                                                                                           | Docker on GitHub's runner                 |
| `.github/workflows/deploy-backend.yml`                                                   | new                                          | deploy the tip of `master` after green CI, inert until switched on                                                                        | `FLY_API_TOKEN`, `DEPLOY_BACKEND`         |
| `scripts/image-smoke.sh`                                                                 | new                                          | the image job's checks, runnable by hand with Docker                                                                                      |                                           |
| `turbo.json`                                                                             | modified                                     | `!.next/cache/**`                                                                                                                         |                                           |
| `apps/web/vercel.json`, `apps/web/package.json`                                          | new, modified                                | `buildCommand`, `regions`, `engines.node`                                                                                                 |                                           |
| `apps/web/src/hooks/useSheetTarget.ts`                                                   | modified                                     | one key counter for the module                                                                                                            |                                           |
| `apps/web/messages/en.json`                                                              | modified                                     | `errors.sign_up_closed`, `errors.google_sign_up_closed`                                                                                   |                                           |
| `docs/setup/*`, `docs/features/*`, `TODO.md`, `CLAUDE.md`, READMEs, `appRules.ts` stamps | modified and new                             | section i                                                                                                                                 |                                           |

## c) Data model

No schema change and no migration.

**What the restore moves:** the whole `hovimestari` database of his compose Postgres: schema `public` with every table, function, extension, index and sequence, and schema `drizzle` with `__drizzle_migrations`, the table drizzle-kit records applied migrations in. Every row keeps its id, so every reference, every entry's stored figures, every recipe line and the Fineli catalogue, retired foods and household measures included, are as they were. Entries keep their positions, and the `entries_position_seq` sequence is set past them by the dump.

**What `after-restore.sql` deletes, and why:**

| What                                                        | How                                                                         | Why                                                                                                                                                        |
| ----------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every user but the kept one                                 | `DELETE FROM users WHERE id <> kept`, and the cascade takes their rows      | his laptop may hold test users. Their Open Food Facts products stay as shared rows, which hold no personal data and show only to people who looked them up |
| `refresh_tokens`                                            | all rows                                                                    | sessions belong to his laptop's web server and its secrets                                                                                                 |
| `password_reset_tokens`                                     | all rows                                                                    | links built for `localhost`                                                                                                                                |
| `assistant_connections`, and `assistant_changes` by cascade | all rows                                                                    | a key made locally must never work on a public server: it may sit in a config file or a chat. The record of changes hangs off the connections              |
| `removed_entries`                                           | all rows                                                                    | a ten-minute undo buffer                                                                                                                                   |
| His address, if he gives a new one                          | `UPDATE users SET email = lower(trim(new))`, after the other users are gone | the app has no screen for changing an address (`docs/features/authentication.md` lists none). One statement in a reviewed file beats a new feature         |

Kept on his account: email (or the new one), `password_hash`, food-name language, time zone, the first-run flag. His password moves as a bcrypt hash and works on the live app, because the hash carries its own salt and cost and no app secret takes part in it.

## d) API interface

### `POST /api/v1/auth/register` (changed)

Before the existing-account check, `mayCreateAccount(email)` runs on the normalised address. An unlisted address answers **403 `sign_up_closed`** and writes nothing, whether or not it has an account. A listed address goes on as today. Sign-in never consults the list, so an existing account is never locked out by it.

### Google, once switched on (changed)

The create path in `lib/passport.ts` runs the same rule before its insert. An existing account still signs in. A new unlisted address ends at `/auth/sign-in?error=google_sign_up_closed`.

### `SIGNUP_ALLOWED_EMAILS`

```ts
// env.ts, in EnvSchema
/** Who may make an account: addresses, comma separated, or "*" for anyone. Required in production. */
SIGNUP_ALLOWED_EMAILS: optional(z.string()),
```

Parsed once at boot into `{ anyone: true } | { addresses: ReadonlySet<string> }`: entries trimmed and lower-cased, empty entries dropped, each checked with the sign-up email schema. A malformed entry fails boot. In production, unset or empty fails boot with "SIGNUP_ALLOWED_EMAILS is required in production. List the addresses that may sign up, or set it to *." Unset in development and test means anyone. At boot the server logs one line: `sign-up: open to anyone` or `sign-up: 2 addresses listed`, never the addresses.

What the list does not protect against: a well-formed wrong address. It boots, and sign-up for the right address answers "This address cannot sign up here." The runbook's recovery: `fly secrets set SIGNUP_ALLOWED_EMAILS=<the right list>`. And a malformed entry stops the one machine at its restart, so the app is down until the same command sets a good value. `fly logs` names the variable. Both recoveries are in `fly-backend.md` under "If sign-up is refused for your own address" and "If the machine will not boot after a secrets change".

### New error codes

`packages/types/src/errors.ts`: `sign_up_closed`, `google_sign_up_closed`. Catalog lines, proposed:

- `errors.sign_up_closed`: "This address cannot sign up here."
- `errors.google_sign_up_closed`: "This Google account's address cannot sign up here."

## e) Data flow

### The move (once, at go-live, before the first backend deploy)

1. **On his Mac, in the repository, on `master`:** `git pull`, `pnpm install`, `pnpm --filter @hovimestari/types build`, `pnpm db:up`, `pnpm --filter @hovimestari/backend db:migrate`. His local database is then at production's migration.
2. `scripts/go-live/counts.sql` against the local database with his local address, through the container's own `psql`. He keeps the output.
3. `scripts/go-live/dump-local.sh ~/hovimestari-local.sql`. It runs `pg_dump` inside the compose container, Postgres 16 like the server it reads (F.1).
4. `fly mpg connect <CLUSTER> --username fly-user --database fly-db -f scripts/go-live/checks.sql`. Every line must read as the file's comments say.
5. `fly mpg connect <CLUSTER> --username fly-user --database fly-db -f ~/hovimestari-local.sql -- -q --single-transaction`. With `-f`, flyctl stops psql at the first error and skips its startup file (docs.fly.io/flyctl/mpg-connect). `--single-transaction` means a failure leaves the database as empty as before (docs.fly.io/postgres/import).
6. `fly mpg connect <CLUSTER> --username fly-user --database fly-db -f scripts/go-live/after-restore.sql -- -v keep_email=<local address> -v new_email=<address he will use>`. Pass the same address twice to keep it.
7. `counts.sql` against production with the new address. Equal to step 2, except the zeroes the clean-up made.
8. Later, `fly deploy`: the release command finds every migration applied and changes nothing. The app starts on his data.

### Deploys after the first

1. A pull request merges into `master`. Vercel's Git integration builds the web from that commit and promotes it in a few minutes.
2. GitHub runs CI on the push. When it completes, `deploy-backend.yml` starts through `workflow_run`.
3. The job runs only if CI succeeded on a push. It fetches `origin/master` and **skips unless the run's `head_sha` is still the tip of `master`**. There is no path filter: every green tip deploys, a few minutes of free builder time.
4. `flyctl deploy --remote-only --config apps/backend/fly.toml` builds on Fly's builder, runs the release command and replaces the one machine.
5. The job checks `https://<APP>.fly.dev/health` answers `{"status":"ok","db":"ok"}`.
6. A failed migration stops the deploy. The old version keeps serving, the run goes red, and GitHub emails the person whose push started it, which is Artur, who merges (unverified for `workflow_run`).

Why this is safe with out-of-order runs: `workflow_run` fires in the order CI finishes, not the order of commits. Only the run for the current tip deploys, and the tip contains every earlier commit, so a skipped or cancelled run loses nothing. A red CI on the tip holds deploys until a green one, and the Actions tab's "Run workflow" deploys the tip by hand.

The web is live about five to ten minutes before the backend. So each change keeps the new web working against the old API, and the new API working against the old web, for one deploy: the rule written into `CLAUDE.md`.

## f) Frontend architecture

1. **The sheet keys.** `useSheetTarget` counts from 1 per instance (`apps/web/src/hooks/useSheetTarget.ts`, `countRef`), and `useRetainedValue` keeps `shown` after a close. Sibling sheets keyed by `shown.key` then share a key: `ConnectedAiSection.tsx` (Activity and Connect an assistant), `DayTab.tsx` lines 293, 306 and 316 (week, copy and entry sheets), and `SignInMethodsSection.tsx` (two sheets, likely exclusive). Verified in the code at 2f52421. The fix is in the hook: a module-level `let nextKey = 0` replaces the per-instance ref, so every open anywhere gets a key no other sheet holds. Call sites stay as they are, and the prefixes elsewhere stay harmless. `useConfirmedDelete` compares keys within one instance and keeps working. Tests: the ConnectedAi sequence (open Connect an assistant, close, open Activity: one Activity dialog, which Close closes) and the DayTab sequence (open the week sheet, close, open an entry's sheet: one dialog). Both fail at 2f52421. The ui-validator checks the Day tab in a browser, and records whether the defect showed before the fix.
2. **Two catalog lines** for the new codes. The sign-up page already shows `errors.<code>` under the form, and the sign-in page its `?error=` code.
3. **`apps/web/vercel.json`:**

   ```json
   { "$schema": "https://openapi.vercel.sh/vercel.json", "buildCommand": "turbo run build", "regions": ["fra1"] }
   ```

4. **`apps/web/package.json`:** `"engines": { "node": "22.x" }` (A.15).

## D. The delivery work in detail

### D.1 `fly.toml`

`primary_region = "fra"`, `DB_POOL_MAX = "5"` with its comment naming the Developer plan's 20 connections, `kill_timeout = 15`, and the `[env]` comment listing `SIGNUP_ALLOWED_EMAILS` and `MCP_WRITES_ENABLED` among the secrets.

### D.2 `apps/backend/src/db/index.ts`

`maxLifetimeSeconds: 600`. The comment says the Developer plan connects straight to Postgres, and that a pooled URL would need the startup parameters moved to `ALTER ROLE ... SET`.

### D.3 The CI image job

A job `image` in `ci.yml`, on every pull request and push, in parallel with `ci`, with its own `postgres:16` service. Steps, in `scripts/image-smoke.sh`:

1. Build `apps/backend/Dockerfile` from the repository root **without `--target`**, with Docker's GitHub Actions layer cache.
2. Make a fresh database `hovimestari_image`.
3. Run the release command **read from `fly.toml`** inside the image against it.
4. Start the image with `NODE_ENV=production` and every required value generated at run time, `SIGNUP_ALLOWED_EMAILS` naming one generated address.
5. Check: `/livez` 200, `/health` ok, `/api/v1/auth/providers` `{"google":false}`, `POST /mcp` without a key 401 and with an `Origin` 403, a relayed sign-up of the listed address 201, of another address 403 `sign_up_closed`, and the boot log's `sign-up: 1 address listed`.
6. In the container: the Fineli import `--dry-run` on the test fixtures, mounted read-only, exit 0.
7. `node -e` prints the Finnish January in `Europe/Helsinki` and fails unless it is "tammikuu".
8. Print the image size and the container's log on any failure.

No value in the job is a literal secret.

### D.4 `deploy-backend.yml`

```yaml
name: Deploy backend
on:
  workflow_run: { workflows: ["CI"], types: [completed], branches: [master] }
  workflow_dispatch:
permissions: { contents: read }
jobs:
  deploy:
    if: >-
      vars.DEPLOY_BACKEND == 'true' && (github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push'))
    # Job-level, so a run whose job is skipped never takes the slot.
    concurrency: { group: deploy-backend, cancel-in-progress: false }
    # steps: checkout; git fetch origin master; skip unless the run's head_sha (or, on dispatch,
    # the checked-out commit) equals origin/master; setup-flyctl pinned to a release commit;
    # flyctl deploy --remote-only --config apps/backend/fly.toml with FLY_API_TOKEN; the health check.
```

Concurrency: one deploy runs, at most one waits, and a newer waiting run replaces an older one. With the tip check that is what we want: the waiting run deploys the newest tip. Inert until `DEPLOY_BACKEND` is `true`.

The secret: `fly tokens create deploy -a <APP> -x 8760h`, valid one year (docs.fly.io/launch/continuous-deployment-with-github-actions), saved as `FLY_API_TOKEN`.

### D.5 The restore proof

A job `restore` in `ci.yml`, on every pull request and push. It proves the move with the runbook's own commands, short of Fly itself.

1. `pnpm install`, `pnpm --filter @hovimestari/types build`, then `pnpm db:up`: the same compose file and Postgres 16 container his Mac runs. `pnpm --filter @hovimestari/backend db:migrate`.
2. `restoreProof.ts seed`: loads the Fineli test fixtures through the Fineli import, then through the app's write services and the seeding helpers the tests have: a user with a password, two targets changes, an own food with a barcode and a portion, a Fineli favourite, an Open Food Facts product with its lookup, a saved meal and a soft-deleted one a past entry uses, a recipe with a Fineli line by portion and a not-counted line, a batch, entries of all four kinds planned and eaten across a week. Then a second user with `seedOneOfEach`, which gives both users a refresh token, a reset link, a connection, a change record and a removed entry.
3. `restoreProof.ts read --email <first>` writes `before.json`: the read services' answers for one day, the week through the service `GET /days` calls, and the recipe through the service `GET /recipes/:id` calls, with a fixed clock.
4. `scripts/go-live/dump-local.sh <work>/dump.sql`, unchanged from the runbook.
5. The target, made to resemble Managed Postgres where it matters: a second Postgres 16 server, a role `app` that is not a superuser, a database owned by it. `checks.sql` runs as `app` and must pass.
6. The restore with `psql` from a `postgres:18` container, standing in for Homebrew's current client: `psql -X -v ON_ERROR_STOP=1 -q --single-transaction -f dump.sql` as `app`. These are the flags `fly mpg connect -f ... -- -q --single-transaction` gives psql.
7. `after-restore.sql` with `-v keep_email=<first> -v new_email=<a new address>`, the same way.
8. `drizzle-kit migrate` against the target reports nothing to apply, and the migrations table has as many rows as the journal.
9. `restoreProof.ts read --email <new address>` writes `after.json`. **It must equal `before.json` byte for byte.** Ids survive a restore, so nothing needs mapping.
10. `counts.sql` shows the second user gone and the five cleared tables at zero.
11. The backend boots against the target in production mode. A relayed sign-in with the first user's seeded password and the new address answers 200, and `GET /api/v1/days` for the week equals the week in `before.json`.

`afterRestore.db.test.ts` checks the clean-up's rules on its own throwaway database: the kept user's rows untouched in every table, the others deleted, the five tables empty, the address changed and lower-cased, a `keep_email` no account has refused with "No account has the address" and nothing changed, a malformed `new_email` refused with nothing changed. The test sets the two values with `set_config` and runs the file's body below its marker line (F.3), so it needs no `psql`.

### D.6 What is in this change and what waits

In this change: everything above, inert where it needs his accounts. Waits for the first manual deploy: `DEPLOY_BACKEND` and `FLY_API_TOKEN` (go-live step 13).

## F. The data move, decided

The orchestrator's ruling (2026-11-30): the move is `pg_dump` of his local database and a restore into the empty production database. Weighed against a data-only restore after the first deploy, and against the per-account tool.

**Schema and data together, before the first deploy.** A data-only restore after `drizzle-kit migrate` would fight the migrations table (its rows exist on both sides), would load tables in an order foreign keys may refuse without `--disable-triggers`, which needs a superuser, and would load generated columns' sources into a schema built by another path. A full restore into an empty database creates every object in the order pg_dump chose, adds constraints after the data, and brings the migrations table with it, so the release command has nothing to do. The privileges it needs are the ones the migrations themselves need: `CREATE` on the database for schema `drizzle`, `CREATE` on `public`, and trusted extensions. `checks.sql` proves them first.

### F.1 The dump

```bash
# scripts/go-live/dump-local.sh: the one dump command, run by the runbook and by CI.
docker compose exec -T db pg_dump --username=postgres --dbname=hovimestari \
  --format=plain --no-owner --no-privileges --no-comments --encoding=UTF8
```

- Inside the compose container, so `pg_dump` is the container's own Postgres 16, the same major as his server and as production. A newer `pg_dump` writes `SET transaction_timeout`, which Postgres 16 refuses (docs.fly.io/postgres/import). No `host.docker.internal` is needed, because the dump runs where the database is.
- **Plain format**, because Fly's documented route is `fly mpg connect -f`, which runs psql.
- `--no-owner --no-privileges`: objects belong to the role that restores them, `fly-user`, the app's role.
- `--no-comments`: no `COMMENT ON EXTENSION`, which a role that does not own the extension cannot run ("must be owner of extension", docs.fly.io/postgres/import). The app defines no comments of its own.
- No `--schema` filter: the whole database, so the extensions, schema `drizzle` and schema `public` all come. The local database holds nothing else.
- What his local database must be first: on `master`, migrated to the latest migration (step 1 of the move), compose's Postgres 16. `checks.sql`'s version line confirms the server is 16.
- Restore-safety checked in the code: the search functions name `public.unaccent` and `public.f_unaccent` in full (migration `0001`), so the generated columns compute under pg_dump's empty `search_path`.

### F.2 The client tools on his Mac

One prerequisite step: `brew install libpq`, then `echo 'export PATH="$(brew --prefix libpq)/bin:$PATH"' >> ~/.zshrc` and a new terminal. `psql --version` must print a version. `fly mpg connect` runs that `psql`. Homebrew gives the current release, which reads anything a Postgres 16 `pg_dump` writes, including the `\restrict` lines recent point releases add (unverified for the exact version Homebrew ships; the CI job uses a `postgres:18` client for the same reason). The dump needs no client on the Mac, since it runs in the container.

### F.3 The files

- `scripts/go-live/checks.sql`, each line with a comment saying the answer it needs:

  ```sql
  SHOW server_version;                       -- 16.x
  SHOW server_encoding;                      -- UTF8
  SELECT collname FROM pg_collation WHERE collname = 'fi-x-icu';   -- one row
  SELECT name, trusted FROM pg_available_extension_versions
    WHERE name IN ('pg_trgm', 'unaccent');   -- both, trusted t
  SELECT current_user,
         has_database_privilege(current_database(), 'CREATE') AS create_in_database,  -- t
         has_schema_privilege('public', 'CREATE') AS create_in_public;                 -- t
  SELECT count(*) AS tables FROM pg_tables WHERE schemaname IN ('public', 'drizzle'); -- 0: empty
  ```

- `scripts/go-live/after-restore.sql`: a header that copies the two psql variables into settings, then a marker line, then plain SQL:

  ```sql
  SELECT set_config('go_live.keep_email', :'keep_email', false),
         set_config('go_live.new_email', :'new_email', false);
  -- body: everything below runs as plain SQL
  BEGIN;
  DO $$
  DECLARE kept uuid; new text := lower(btrim(current_setting('go_live.new_email')));
  BEGIN
    SELECT id INTO kept FROM users WHERE email = lower(btrim(current_setting('go_live.keep_email')));
    IF kept IS NULL THEN RAISE EXCEPTION 'No account has the address %. Nothing was changed.', current_setting('go_live.keep_email'); END IF;
    IF new !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'The new address % is not an email address. Nothing was changed.', new; END IF;
    DELETE FROM users WHERE id <> kept;
    DELETE FROM refresh_tokens;
    DELETE FROM password_reset_tokens;
    DELETE FROM assistant_connections;   -- assistant_changes go with them
    DELETE FROM removed_entries;
    UPDATE users SET email = new, updated_at = now() WHERE id = kept;
  END $$;
  COMMIT;
  -- ANALYZE of the app's tables one by one (review round 2, m1), then:
  SELECT email, password_hash IS NOT NULL AS has_password FROM users;   -- one row, t
  ```

  The account must have a password, since Google is off. Run twice, the second run refuses with "No account has the address" when the address changed, and changes nothing either way.

  As built, the file differs from this sketch (review round 2): the password check is a refusal inside the `DO`, before any change (m3). The email rule is a port of zod's own email pattern, and `afterRestore.db.test.ts` holds the two in step on a list of samples. After deleting the other accounts it counts the kept account's rows and the shared foods and portions again, and refuses when either changed. It prints what it deleted as counts, and analyses the app's tables one by one with no warnings (m1). The psql header refuses a missing `keep_email` or `new_email` with a plain sentence. The file `scripts/go-live/after-restore.sql` is the authority.

- `scripts/go-live/counts.sql`: for the user with `:'email'`, the count of rows in every table that holds a user's data, plus `foods` by source and the five cleared tables. Run locally through `docker compose exec -T db psql -U postgres -d hovimestari -v email=... -f -` with the file on standard input, and on production through `fly mpg connect ... -f`.

### F.4 How he knows it worked

The production counts equal the local ones for his account and for Fineli, with the cleared tables at zero and one user. After the first deploy: he signs in with his laptop's password, and last week on the Day tab reads as it did on his laptop.

### F.5 What Managed Postgres may refuse, and how it shows

| Refusal                                  | Shows as                                                 | Prevented by                                |
| ---------------------------------------- | -------------------------------------------------------- | ------------------------------------------- |
| Creating `pg_trgm` or `unaccent`         | `permission denied to create extension`                  | `checks.sql`: trusted, `CREATE` on database |
| Creating schema `drizzle`                | `permission denied for database`                         | `checks.sql`: `CREATE` on database          |
| Creating tables or functions in `public` | `permission denied for schema public`                    | `checks.sql`: `CREATE` on `public`          |
| `COMMENT ON EXTENSION`                   | `must be owner of extension`                             | `--no-comments`                             |
| Ownership and grants                     | `role "postgres" does not exist`                         | `--no-owner --no-privileges`                |
| `SET transaction_timeout`                | `unrecognized configuration parameter`                   | a Postgres 16 `pg_dump`                     |
| `\restrict` in the file                  | `invalid command \restrict`                              | a current `psql` (F.2)                      |
| The ICU collation                        | not in the restore: the app's sorting queries fail later | `checks.sql`                                |
| A database that is not empty             | `already exists`                                         | `checks.sql`'s last line                    |

Every refusal stops psql at once and rolls back the single transaction, so the database is empty again. He fixes the cause and runs step 5 again. A restore that succeeded with the wrong content is undone with `scripts/go-live/start-over.sql -v confirm=fly-db`, then `checks.sql` and the restore run again.

### F.6 The fallback

If Managed Postgres refuses the restore for a reason only it can show, he goes live the plain way: the first deploy migrates the empty database, the Fineli import loads release 20 from his folder (`fineli-import.md` steps 8 to 10), and he signs up with his listed address. His local data then waits for the per-account tool, built as a follow-up from the [appendix](#appendix-the-per-account-tool-not-built). The go-live runbook carries this branch.

### F.7 Backups

His own copy of the live database:

```bash
fly mpg proxy <CLUSTER>          # in one terminal: 127.0.0.1:16380 (docs.fly.io/flyctl/mpg-proxy)
docker run --rm postgres:16 pg_dump "postgresql://fly-user@host.docker.internal:16380/fly-db" \
  --format=plain --no-owner --no-privileges --no-comments > ~/hovimestari-backup-$(date +%F).sql
```

The password comes from the dashboard's Connect tab, typed at `pg_dump`'s prompt (`--password`), never written into a file or the command. Whether Docker Desktop on a Mac reaches a port bound to 127.0.0.1 through `host.docker.internal` is **unverified**. If it does not, `brew install postgresql@16` gives a `pg_dump` 16 on the Mac itself, pointed at `127.0.0.1:16380`. A backup restores into an empty database the same way the move did.

## G. The runbooks

One top-level runbook, **`docs/setup/go-live.md`**, walks the whole path and links the others. Every runbook names his choices once, at the top:

```bash
export APP=hovimestari-backend        # the Fly app; looked free on 2026-11-30
export CLUSTER=<the id fly mpg list prints>
export REGION=fra
export WEB_ORIGIN=<the address Vercel shows in step 4, such as https://hovimestari.vercel.app>
export YOU=you@example.com            # the address you will sign in with, and your Resend account's
export LOCAL=test@example.com         # your test account's address on your laptop
```

If `fly apps create $APP` says the name is taken, he picks another and asks Claude to change `fly.toml`'s `app` line in a pull request before the first deploy. If Vercel assigns a domain other than `hovimestari.vercel.app`, that domain is `WEB_ORIGIN`, and nothing else changes.

| Order | Runbook                                    | State     | Before you start                                                      | The steps, in short                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | How you know it worked                                                                                                                                                  | When it did not                                                                                                                                                                                                         |
| ----- | ------------------------------------------ | --------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | `go-live.md`                               | new       | the choices answered                                                  | the thirteen steps of "For the owner", each linking a runbook below, with a check after each, and the fallback branch (F.6)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | the final check: sign in on the phone, last week matches, a barcode found and one not found, Claude answers                                                             | each linked runbook's own section                                                                                                                                                                                       |
| 1     | `fly-backend.md` (part 1: app)             | rewritten | Fly account with a card, flyctl 0.5.15 or later, `brew install libpq` | `fly auth login`, `fly apps create $APP --org personal`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | the app is listed by `fly apps list`                                                                                                                                    | a taken name: see above                                                                                                                                                                                                 |
| 2     | `vercel-web.md`                            | rewritten | the Fly app name known                                                | `BFF_SECRET=$(openssl rand -hex 32)` and save it in the password manager at once. Import the repository, root `apps/web`, build command from `vercel.json`, the three variables (`NEXT_PUBLIC_API_URL` and `BACKEND_URL` from `$APP`, `BFF_SECRET` Production only) **before** the first deploy, production branch `master`, deploy. Read the assigned domain into `WEB_ORIGIN`                                                                                                                                                                                                                   | the sign-in page opens at `WEB_ORIGIN`, the build log names Node 22, the deployment summary names `fra1`                                                                | a variable set after the first build: redeploy without the cache. A build that cannot find `@hovimestari/types`: the dashboard overrode the build command. A lost `BFF_SECRET`: generate again, set on both hosts later |
| 3     | `fly-backend.md` (part 2: database)        | rewritten | step 2 done                                                           | `fly mpg create --name hovimestari-db --plan dev-256 --region $REGION --pg-major-version 16 --org personal`, `fly mpg list` for `CLUSTER`, confirm `fly-user` and `fly-db` in the Connect tab, `fly mpg connect $CLUSTER --username fly-user --database fly-db -f scripts/go-live/checks.sql`                                                                                                                                                                                                                                                                                                     | every line reads as its comment says                                                                                                                                    | a failed check stops the go-live, and he tells Claude                                                                                                                                                                   |
| 4     | `move-your-data.md`                        | new       | the checks passed, Docker running, the repository on `master`         | the eight steps of section e, "The move"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | the counts match, one user, the cleared tables at zero, `has_password` t                                                                                                | each refusal of F.5 with its cause. The database is empty again after any failure. Refused for a reason not listed: the fallback (F.6)                                                                                  |
| 5     | `resend-email.md`                          | rewritten | his sign-in address                                                   | account on `$YOU`, a sending-access key, the test sender. Own domain as a later section                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | after the first sign-in, a reset link for `$YOU` arrives                                                                                                                | Resend's log, and `[auth] password reset mail failed` in `fly logs`                                                                                                                                                     |
| 6     | `fly-backend.md` (part 3: secrets, deploy) | rewritten | `CLUSTER`, `WEB_ORIGIN`, `BFF_SECRET`, the Resend key                 | `fly mpg attach $CLUSTER -a $APP --username fly-user --database fly-db`, clear the terminal. `fly secrets set` the generated JWT secrets, `BFF_SECRET`, `CORS_ORIGIN=$WEB_ORIGIN`, `FRONTEND_URL=$WEB_ORIGIN`, `SIGNUP_ALLOWED_EMAILS=$YOU`, `EMAIL_FROM`, `MCP_WRITES_ENABLED=true`, and `fly secrets import` for `RESEND_API_KEY`. `fly deploy --remote-only --ha=false --config apps/backend/fly.toml` from the repository root. Also in this runbook: rotating `BFF_SECRET`, backing up (F.7), rolling back with `fly releases` and `fly deploy --image`, and the two recoveries of section d | `/health` ok, `/api/v1/auth/providers` `{"google":false}`, the boot log's `sign-up: 1 address listed`, one machine in `fly status`, the release command applied nothing | a failed release command or a machine that will not boot: `fly logs` names the cause                                                                                                                                    |
| 7     | `go-live.md` (sign in)                     |           | the deploy is green                                                   | sign in at `WEB_ORIGIN` with `$YOU` and his laptop's password, change the password in Settings if it was a throwaway, ask for a reset link                                                                                                                                                                                                                                                                                                                                                                                                                                                        | last week reads as on the laptop, the mail arrives                                                                                                                      | "Invalid email or password": the clean-up's address or the laptop's password. "cannot be reached": `BACKEND_URL`, `CORS_ORIGIN`                                                                                         |
| 8     | `connect-an-assistant.md`                  | new       | the app live, a key made in Settings                                  | Claude Code: the command Settings shows. Claude Desktop: the config Settings shows. claude.ai and the phone apps: Add custom connector, the URL, Authentication **No sign in**, Request headers `Authorization` = `Bearer ` and the key. Ask "What did I eat yesterday?"                                                                                                                                                                                                                                                                                                                          | the answer matches the Day tab, and the key's last use shows in Settings                                                                                                | `POST /mcp 403` in `fly logs`: the connector sends `Origin`, tell Claude. 401: the header is wrong                                                                                                                      |
| 9     | `continuous-delivery.md`                   | new       | the first deploy worked                                               | `fly tokens create deploy -a $APP -x 8760h`. GitHub, Settings, Secrets and variables, Actions: secret `FLY_API_TOKEN`, variable `DEPLOY_BACKEND` = `true`. What a merge does, the order, what a failed deploy looks like, a red `master` holding deploys, rolling back, renewing the token                                                                                                                                                                                                                                                                                                        | run "Deploy backend" once by hand from the Actions tab: green                                                                                                           | the run's log. A red run leaves the old version live                                                                                                                                                                    |
| -     | `fineli-import.md`                         | updated   | a new Fineli release, or the fallback                                 | as today, with `fly mpg connect` for the database checks. Not part of go-live: the restore brings the catalogue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |                                                                                                                                                                         |                                                                                                                                                                                                                         |
| -     | `google-sign-in.md`                        | one line  |                                                                       | a first Google sign-in passes the sign-up list and ends in `google_sign_up_closed` for an unlisted address                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |                                                                                                                                                                         |                                                                                                                                                                                                                         |
| -     | `local-development.md`                     | one line  |                                                                       | `SIGNUP_ALLOWED_EMAILS` unset means anyone in development                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |                                                                                                                                                                         |                                                                                                                                                                                                                         |

Runbook rules: every secret is generated inline with `openssl rand -hex 32` or piped through `fly secrets import`, never pasted into a file. No runbook holds a key, a token or a password, not even an example. Every command cites the page it was checked against. The dump file holds his password hash and his food log: the runbook says to keep it somewhere private and never to commit or upload it.

## g) Constraints and decisions

- Full ESM, `NodeNext` with `.js` imports in the backend, `Bundler` without them in the web.
- The backend image builds from the repository root. `turbopack.root` stays pinned.
- No literal secret in any committed file: CI generates every value at run time, and the runbooks generate theirs inline.
- One backend machine, as the in-memory stores need.
- The move's commands live in one place each (`dump-local.sh`, the three SQL files), and both the runbook and CI run those files, so the two cannot drift.
- Established tools over homegrown ones: `pg_dump` and `psql`, Fly's `mpg` commands, `fly secrets import`, Vercel's Git integration, Docker's layer cache action, flyctl's GitHub action. The only bespoke pieces are three short SQL files.

### Rejected alternatives

| Alternative                                                      | Why it was rejected                                                                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unmanaged `fly postgres create` in `arn`, as the runbook says    | Unsupported by Fly, no fixes. Building the go-live on it buys a migration later                                                                                                                                    |
| A Postgres from another provider in Stockholm                    | A second account and bill, a public database endpoint, a password to keep. A few milliseconds are not worth it                                                                                                     |
| Managed Postgres Basic from day one                              | About 34 dollars more a month for backups and pooling one household does not need yet                                                                                                                              |
| The per-account export and import tool at go-live                | Solves a merge into a database with its own Fineli catalogue, which go-live does not have. Its Fineli matching failed on foods his laptop retired but a fresh release lacks. Kept in the appendix for a later move |
| A data-only restore after the first deploy's migrations          | The migrations table exists on both sides, foreign keys may refuse the load order without `--disable-triggers`, which needs a superuser. A full restore before the deploy has none of these                        |
| A custom-format dump and `pg_restore` through `fly mpg proxy`    | Needs the database password on his Mac and a `pg_restore` of the right version. `fly mpg connect -f` finds the credentials itself and is Fly's documented import route                                             |
| Restoring from the Fly app machine                               | The image has no Postgres client, and the app runs as a user that cannot install one                                                                                                                               |
| `pg_dump` from Homebrew's current client                         | A `pg_dump` 17 or later writes `SET transaction_timeout`, which Postgres 16 refuses. The container's own `pg_dump` is the right major by construction                                                              |
| A change-of-address screen for the app                           | A feature nobody asked for, for a one-time need. One reviewed statement in the clean-up does it                                                                                                                    |
| Keeping local connection keys and their activity                 | A local key may sit in a config file or a chat. On a public server it would work. He makes new ones in a minute                                                                                                    |
| A scheduled GitHub job that dumps the database                   | Puts his food log in GitHub's artifact storage, and a Fly token able to reach the database in CI                                                                                                                   |
| Open sign-up, a closing switch, invitations                      | 0.1                                                                                                                                                                                                                |
| Hiding "Create an account" when sign-up is limited               | Hides it from the household member it is for                                                                                                                                                                       |
| Deploy on every push, or with a path filter                      | Deploys a commit CI may yet fail. A path filter with `workflow_run` can skip a backend change when a later merge touches no backend file and the earlier run was replaced                                          |
| Gate the web deploy on the backend's                             | A deploy hook and its token, and it does not help an installed app holding an old build for days                                                                                                                   |
| Committing `.mcp.json` with the key from an environment variable | Every agent session that runs tests here would hold write access to his real data                                                                                                                                  |
| Accepting any `Origin` on `/mcp` now                             | Reopens browser access for a need nobody has seen                                                                                                                                                                  |
| Prefixing the sheet keys at each call site                       | The next sibling sheet forgets it. One counter in the hook fixes every site                                                                                                                                        |

### Non-questions

- Settled by `CLAUDE.md`: Fly.io and Vercel, as in finanssi. No literal secrets. No inference, no chat.
- Settled by the owner: Google off for now. Artur creates the accounts, the apps and any domain himself.
- Settled by the orchestrator: the move is a dump and restore into the empty database.
- Settled by the code: the refresh cookie is first-party on the web host. The MCP endpoint takes a bearer key and no browser.
- Settled by Fly: Managed Postgres is not offered in `arn`.

## h) Open questions and risks

1. **Who may sign up.**
   > **Assumption:** the allow list, with his address. Flip: `SIGNUP_ALLOWED_EMAILS=*`.
2. **Hosts' names or a domain.**
   > **Assumption:** hosts' names. Flip: a domain section in the go-live runbook, four values change.
3. **Region and plan.**
   > **Assumption:** `fra`, Developer. Flip to Basic: one dashboard change.
4. **Assistant changes on.**
   > **Assumption:** on. Flip: leave `MCP_WRITES_ENABLED` unset.
5. **Reset mail for anyone but him.**
   > **Assumption:** test sender, his address only. Flip: verify a domain and set `EMAIL_FROM`.
6. **Which address he signs in with, and his test account's address.**
   > **Assumption:** the clean-up sets the address he names, and the sign-up list names the same one. Flip: none, it is two values in the runbook.
7. **A cloud Claude Code session's access, and Fly access for Claude to read logs.**
   > **Assumption:** neither. Deploys are automatic, and he pastes a log when one is needed.
8. **The FR-AUTH-08 wording** (section 1).
   > **Assumption:** built as proposed. The requirements stay as they are until he approves.
9. **The sign-up refusal's wording** (section d).
   > **Assumption:** as proposed.

**Risks.**

> **Risk:** Managed Postgres lacks `fi-x-icu`, or `fly-user` cannot create in `public`. Mitigation: `checks.sql` before anything is restored. A missing collation stops the go-live and the design comes back. A missing privilege may be fixable from the dashboard, and Claude reads the output with him.

> **Risk:** the restore fails at his keyboard on something CI could not imitate. Mitigation: the single transaction leaves the database empty, the error names its cause, and the fallback (F.6) gets him live the same day.

> **Risk:** claude.ai's connector sends `Origin` and gets 403. Mitigation: the connect runbook names the log line. Claude Code and Claude Desktop work meanwhile.

> **Risk:** the image fails on Fly's builder after passing on GitHub's. Mitigation: the first deploy is at his keyboard with `fly logs`.

> **Risk:** web and backend out of step between their deploys, and for days on an installed app. Mitigation: the one-deploy compatibility rule in `CLAUDE.md`, checked by the reviewer.

> **Risk:** Developer plan maintenance "any time" drops connections. Mitigation: the pool's error listeners and `maxLifetimeSeconds`.

> **Risk:** the 5 GB cap, once cover images are in Postgres. Mitigation: a line on the `TODO.md` image storage item.

> **Risk:** the deploy token runs out after a year. Mitigation: a dated `TODO.md` line.

> **Risk:** concurrent work. `TODO.md`, `apps/web/messages/en.json`, `packages/types/src/errors.ts`, `.github/workflows/ci.yml` and `useSheetTarget.ts` are edited by most branches. Each engineer re-reads before editing and rebases rather than refactoring across files.

## i) Docs

- New runbooks: `docs/setup/go-live.md`, `docs/setup/move-your-data.md`, `docs/setup/connect-an-assistant.md`, `docs/setup/continuous-delivery.md`, from `docs/_templates/setup.md`.
- Rewritten: `docs/setup/fly-backend.md`, `docs/setup/vercel-web.md`, `docs/setup/resend-email.md`. Updated: `docs/setup/fineli-import.md` (the Fly checks, and that go-live needs no import), `docs/setup/google-sign-in.md` (one line on the list), `docs/setup/local-development.md` (one line on the development default).
- `docs/features/authentication.md`: a new `### Who may sign up`, the two codes under Errors, `SIGNUP_ALLOWED_EMAILS` and the boot line under How it works. Then re-stamp it in `APP_RULES_SOURCES`: `apps/backend/src/mcp/appRules.ts` names it at line 58.
- `docs/features/connected-ai.md`: the live address under The endpoint, writes on in production under The two switches. Re-stamp: `appRules.ts` names it at lines 20, 58 and 73.
- `docs/app/auth.md`: the sign-up page can refuse an address. `docs/app/shell.md`, where the sheet primitives are described: one key counter for every sheet.
- `docs/features.md`: the Authentication line adds "sign-up limited to the addresses the server lists".
- `docs/design/link-map.md`: rows for "who may sign up, the sign-up list" (`features/authentication.md#who-may-sign-up`), "going live" (`setup/go-live.md`), "moving the local database, restore" (`setup/move-your-data.md`), "deploys, continuous delivery, rollback" (`setup/continuous-delivery.md`), "connecting an assistant" (`setup/connect-an-assistant.md`).
- `apps/backend/README.md`: the deploy section points at the runbooks. `apps/backend/.env.example`: `SIGNUP_ALLOWED_EMAILS=` with its comment. `apps/web/README.md`: `vercel.json` and the Node pin. The root `README.md`: `scripts/go-live/` in the source listing.
- `CLAUDE.md`, under Pull requests: the one-deploy compatibility rule, in two sentences.
- `TODO.md`: delete the pool item, the `kill_timeout` item and the Activity sheets item. Reword "The app is not deployed, on purpose" to "Run the go-live runbook", for Artur. Reword "Whether to switch on assistant changes in production" to point at the go-live step. Keep "Look one real barcode up after the first deploy", pointing at the go-live check. Add: the deploy token's expiry, the `Origin` question for claude.ai, claude.ai steps in Settings (0.13), the 5 GB cap on the image storage item, the per-account tool as a known gap with a link to the appendix, and that a private repository would stop Vercel Hobby deploying commits Claude authored (vercel.com/docs/deployments/troubleshoot-project-collaboration; the repository is public today).

## j) Implementation plan

The orchestrator invokes each engineer. Each engineer invokes the validator. The validator invokes the ui-validator for a user-visible change and the reviewer otherwise, and the ui-validator invokes the reviewer. After the reviewer passes, the orchestrator invokes the documentation-specialist. Every agent step is logged in `logs.txt`.

Slices B1, M and D run in parallel. W waits for B1's error codes in `packages/types`.

### Slice B1: the sign-up list and the pool (`backend-engineer`)

Files: `lib/env.ts`, `lib/signUpList.ts`, `routes/auth.ts`, `lib/passport.ts`, `routes/authGoogle.ts`, `lib/errors.ts`, `packages/types/src/errors.ts`, `db/index.ts`, `.env.example`, tests beside each.

Tests: the env schema refuses production without the list and with a malformed entry, and parses `*`, case and spaces. The boot line names a count, never an address. Register: listed 201, unlisted 403 `sign_up_closed` with no row written, unlisted with an existing account also 403, `*` open, mixed case listed 201. Sign-in of an account whose address is not listed still answers 200. The Google create path refuses an unlisted new address and signs in an existing one. Each refusal test fails at 2f52421.

### Slice M: the move's files and their proof (`backend-engineer`)

The first draft's B2, now small. Files: `scripts/go-live/{dump-local.sh,checks.sql,after-restore.sql,counts.sql}`, `apps/backend/src/scripts/goLive/__tests__/proof/restoreProof.ts`, `apps/backend/src/scripts/goLive/__tests__/afterRestore.db.test.ts`, the `restore` job in `ci.yml`. Proof: the clean-up test, and the pull request's `restore` job green with `before.json` equal to `after.json` and the boot and sign-in check passing (D.5). It runs on the pull request, so the validator reads its log. Kept apart from D because it is the one slice whose failure means his data, and a reviewer reads it alone.

### Slice D: delivery (`backend-engineer`)

Files: `apps/backend/fly.toml`, the `image` job in `ci.yml`, `.github/workflows/deploy-backend.yml`, `scripts/image-smoke.sh`, `turbo.json`, the Dockerfile only if the image job finds a fault. Proof: the pull request's `image` job green with each check of D.3 in its log. The deploy workflow's `if:`, its job-level concurrency and its tip check are read by the validator, since the workflow cannot run before `DEPLOY_BACKEND` is set.

### Slice W: web (`frontend-engineer`)

Files: `useSheetTarget.ts` and its tests, a ConnectedAi test and a DayTab test, `apps/web/messages/en.json`, `apps/web/vercel.json`, `apps/web/package.json`. User-visible: the refusal line on the sign-up page, the Activity sheet, the Day tab's sheets. The ui-validator checks at 390 and 1280 wide in both themes: a refused sign-up shows its line; with `MCP_WRITES_ENABLED=true` locally, Connect an assistant then Activity gives one sheet that Close, Escape and a press outside each close; on the Day tab, the week sheet then an entry's sheet gives one sheet, and the report says whether the stacking showed before the fix.

### Slice Docs (`documentation-specialist`, after the reviewer passes)

Section i, in full, with `pnpm docs:check` clean and the two `appRules.ts` re-stamps green.

### What is proven before Artur does anything, and what only he can finish

Proven here: the image builds, migrates with Fly's release command, boots in production mode, refuses an unlisted sign-up, answers MCP's refusals, runs the Fineli import, has a working ICU. A database seeded through the app's services is dumped and restored with the runbook's files into a database owned by a role that is not a superuser, cleaned up, and reads the same day, week and recipe, signs in with its password, and needs no migration. The web builds with Vercel's command.

Only at his keyboard: the accounts, `checks.sql` on Managed Postgres, the restore of his real database, the first deploy, the Resend key, the phone install, the claude.ai connection, and the deploy token.

| Step | Agent                    | Invoked by                              | Work                        | Exit check                                         |
| ---- | ------------------------ | --------------------------------------- | --------------------------- | -------------------------------------------------- |
| 1    | backend-engineer         | orchestrator                            | B1                          | the refusal tests fail at 2f52421 and pass after   |
| 2    | backend-engineer         | orchestrator                            | M                           | the clean-up test and the `restore` job green      |
| 3    | backend-engineer         | orchestrator                            | D                           | the `image` job green                              |
| 4    | frontend-engineer        | orchestrator                            | W                           | the two sheet tests fail at 2f52421 and pass after |
| 5    | validator                | each engineer                           | against sections 1, A and j | pass, or at most 2 fix cycles then escalate        |
| 6    | ui-validator             | validator, for W                        | the states above            | both widths, both themes                           |
| 7    | reviewer                 | ui-validator, or validator for B1, M, D | diff review, docs included  | no open critical or major findings                 |
| 8    | documentation-specialist | orchestrator                            | section i                   | `pnpm docs:check` reports zero findings            |

## Appendix: the per-account tool (not built)

Kept so it is not lost. Built only if the restore fails at go-live (F.6) or a later move needs one account between two live databases. Section numbers refer to the first draft at af43133, which holds the full text.

- Two commands, `user:export --email --out` and `user:import <file> --email [--dry-run]`, under `apps/backend/src/scripts/userData/`, with entry files named `export.ts` and `import.ts` so `dist/scripts/userData/export.js` and `import.js` are the commands themselves. They must not import `lib/env.ts`, directly or through `db/index.ts`, `lib/requestContext.ts` or `services/reads/connections.ts`, so they need only `DATABASE_URL`.
- A versioned JSON file: the user's settings, the user's own rows with their ids kept, the shared rows they point at, the migration level, and the per-table row counts.
- Shared rows matched on import: a Fineli food by `fineli_id`, an Open Food Facts product by barcode padded to 14. **The review's fix for Fineli:** the file carries the full Fineli row, `retired_at` included, for every Fineli food the user's rows point at. A Fineli food the target lacks is inserted as retired. Values must be equal only for foods a recipe or batch line uses, because entries and batches store their own figures. Other differences are reported, not refused. A Fineli portion is matched by food and unit, and a `portion_id` whose row no longer exists on the source is carried as is, since the reads already treat it as null.
- The target user must hold nothing. A second run into the same user answers "Already imported". A run into another user whose ids are already present refuses with "These rows belong to another account on this database".
- One transaction, a dry run, and a check before commit that every table's count matches the file and every recipe's per-serving figures match what the source's read services answered. Day totals add nothing to that check, because entries carry their figures.
- No barcode scans on the target before an import, so an Open Food Facts product already there cannot differ.
- Tests: a round trip between two throwaway databases compared through the read services, a retired Fineli food missing on the target, a dangling portion, a second run, a second user, a dry run, a wrong migration, and a table guard that makes every user-owned table declare moved or staying.

## Resolved defaults (orchestrator's brief, the orchestrator's ruling and this design, 2026-11-30, owner may veto)

- Sign-up: an allow list, required in production, naming his address. Veto: `*`, or a closing switch.
- Hosts' names, no domain. Veto: a domain section in the go-live runbook.
- Fly `fra` and Vercel `fra1`. Veto: `ams`.
- Managed Postgres Developer, Postgres 16, role `fly-user`, database `fly-db`. Veto: Basic.
- Assistant changes on in production. Veto: leave the secret unset.
- Resend test sender on his address. Veto: verify a domain.
- Backups: Fly's daily one plus his own `pg_dump`. Veto: Basic plan.
- The move (orchestrator's ruling): a plain-format dump from the compose container's `pg_dump`, restored with `fly mpg connect -f` in one transaction before the first deploy, then the clean-up. Veto: the per-account tool, days of work.
- The clean-up deletes other accounts, sessions, reset links, keys with their activity, and the undo buffer, and may change his address. Veto: keep keys and activity, one line each.
- No Fineli import at go-live. Veto: none needed.
- Deploys: web by Vercel's Git integration, backend after green CI on the tip of `master`, no path filter, the compatibility rule in `CLAUDE.md`. Veto: gate the web on the backend.
- No assistant key in the repository. Veto: none to build.
- The sheet key fix in `useSheetTarget`, and the pool's connection lifetime, ride in this change. Veto: separate pull requests.
- Node 22 pinned in `apps/web/package.json`. Veto: none.
- claude.ai steps in Settings, a reload prompt for an old installed app, and the per-account tool: filed, not built.
- The sign-up refusal's wording as in section d. Veto: one catalog line each.
- The deploy token lasts a year. Veto: shorter.

## Review round 1: findings answered

The design review of af43133 (2026-11-30): approve after changes, one blocker, nine majors, ten minors, seven notes.

| Finding                                                                             | Severity | Answer                                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1 Fineli foods retired locally and missing from a fresh import stop the import     | Blocker  | Fixed by the orchestrator's ruling: the move is a full restore into the empty database, so his catalogue arrives as it is (F). The per-account tool's fix is recorded in the appendix                                                                           |
| M1 path filter and `workflow_run` order can skip a change or deploy an older commit | Major    | Fixed: no path filter, a tip-of-`master` check, job-level concurrency, the reasoning in section e                                                                                                                                                               |
| M2 entry-point names contradict, the command could silently do nothing              | Major    | Falls away with the tool. Its lesson is kept: CI runs the runbook's own files (`dump-local.sh`, the SQL files), and the appendix names the entry files correctly                                                                                                |
| M3 `fly mpg connect` needs `psql`                                                   | Major    | Fixed: `brew install libpq` in the one prerequisite step, with the dump done by the container's `pg_dump` (F.2)                                                                                                                                                 |
| M4 the checks miss `CREATE` on `public` and may run as another role                 | Major    | Fixed: `checks.sql` adds `has_schema_privilege`, trusted extensions, the version and emptiness, and every `fly mpg` command names `--username fly-user --database fly-db`. The checks run before the restore                                                    |
| M5 the sheet key bug is a pattern                                                   | Major    | Verified in the code: `DayTab.tsx` 293, 306, 316 and `SignInMethodsSection.tsx`. Fixed once in `useSheetTarget` with a module counter, with a DayTab test and a browser check (f, W)                                                                            |
| M6 a mistyped address in the list                                                   | Major    | Fixed: the boot line names the count, the recoveries are in `fly-backend.md`, signing in never consults the list, and "a typo never locks him out" is gone. On day one the list protects against strangers, since his account arrives with the restore (d, 0.1) |
| M7 the self-check was mostly circular                                               | Major    | Falls away with the tool. The restore's proof compares the read services' answers before and after, byte for byte, in CI (D.5)                                                                                                                                  |
| M8 a full restore was not weighed                                                   | Major    | Adopted, by the orchestrator's ruling (F)                                                                                                                                                                                                                       |
| M9 the Vercel name and the Fly secrets out of order                                 | Major    | Fixed: the Vercel project is made in step 4, before the secrets in step 8, from the domain Vercel assigns. `NEXT_PUBLIC_API_URL` is set before the first build (A.4, A.6, G)                                                                                    |
| m1 Node version                                                                     | Minor    | Fixed: `engines.node` `22.x` in `apps/web/package.json`, with the build log check, and the root as the fallback place. Which file Vercel reads is marked unverified                                                                                             |
| m2 the image job's export into the same user                                        | Minor    | Falls away: the image job no longer runs the tool                                                                                                                                                                                                               |
| m3 `BFF_SECRET` must outlive the shell                                              | Minor    | Fixed: saved at generation, and what to do if it is lost (A.4, G)                                                                                                                                                                                               |
| m4 claude.ai "No sign in"                                                           | Minor    | Fixed: the runbook says "No sign in" with the `Authorization` header. `Origin` stays unknown                                                                                                                                                                    |
| m5 a second import into another user                                                | Minor    | Recorded in the appendix                                                                                                                                                                                                                                        |
| m6 his laptop at production's migration                                             | Minor    | Fixed: step 1 of the move                                                                                                                                                                                                                                       |
| m7 Open Food Facts products already on production                                   | Minor    | Falls away: the restore goes into an empty database before the app starts. Recorded in the appendix                                                                                                                                                             |
| m8 the docs plan                                                                    | Minor    | Fixed: both re-stamps are definite with their lines, `google-sign-in.md`, `local-development.md` and `.env.example` are named                                                                                                                                   |
| m9 "Fly offers only Managed Postgres"                                               | Minor    | Reworded: unmanaged Postgres still exists and is unsupported                                                                                                                                                                                                    |
| m10 scripts that import `lib/env.ts`                                                | Minor    | Recorded in the appendix for the tool. `restoreProof.ts` runs in CI with a full env and needs no such care                                                                                                                                                      |
| n1 Basic is about 34 dollars more                                                   | Note     | Fixed everywhere                                                                                                                                                                                                                                                |
| n2 regions are about latency                                                        | Note     | Fixed (A.2, 0.3)                                                                                                                                                                                                                                                |
| n3 who gets the failure email                                                       | Note     | Marked unverified (e)                                                                                                                                                                                                                                           |
| n4 a private repository and Vercel Hobby                                            | Note     | A `TODO.md` line (i)                                                                                                                                                                                                                                            |
| n5 build without `--target`                                                         | Note     | Fixed (A.1, D.3)                                                                                                                                                                                                                                                |
| n6 the Developer plan's wake time                                                   | Note     | Recorded (A.3)                                                                                                                                                                                                                                                  |
| n7 scope                                                                            | Note     | Agreed. The restore makes the design smaller still                                                                                                                                                                                                              |

## Review round 2: findings answered

The second review of 3557111 (2026-11-30): approve after changes, two majors, eight minors. Answered in slice M, on branch `golive/m`.

| Finding                                                                                                    | Severity | Answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R2-M1 the proof imports the tests' seeding helpers from outside `__tests__`, so the image build would fail | Major    | Fixed: the proof lives in `apps/backend/src/scripts/goLive/__tests__/proof/` and runs with `tsx` (`go-live:proof`). `.dockerignore` drops it and `tsc` in the image never sees it. The smaller change: moving the seeding helpers out of the test support would put test seeders in the production image                                                                                                                                                                                     |
| R2-M2 no way to start over after a restore that succeeded                                                  | Major    | Fixed: `scripts/go-live/start-over.sql`, refused unless `-v confirm=<database>` names the database. It drops schema `drizzle`, every table, view, sequence, function and type in `public` and every extension but `plpgsql`, and keeps schema `public` with its owner and grants, so the role's rights stay as they were and the role need not own the database. The proof runs restore, start over, `checks.sql`, restore and clean-up again. `checks.sql` prints the owner as an INFO line |
| m1 bare `ANALYZE` warns as a non-superuser                                                                 | Minor    | Fixed: each table in `public` and `drizzle` that the role owns, by name. The proof fails on any `WARNING` line                                                                                                                                                                                                                                                                                                                                                                               |
| m2 `checks.sql` counts tables only                                                                         | Minor    | Fixed: it requires `plpgsql` as the only extension, schema `drizzle` absent, and no table, function or type in `public`                                                                                                                                                                                                                                                                                                                                                                      |
| m3 the password check runs after the commit                                                                | Minor    | Fixed: a refusal inside the transaction, before any change. Tested in Jest and in the proof                                                                                                                                                                                                                                                                                                                                                                                                  |
| m4 a stale `libpq` cannot read `\restrict`                                                                 | Minor    | `dump-local.sh` prints the `pg_dump` version and refuses one that is not 16. The proof restores with psql 18 (CI installs `postgresql-client-18`). The Homebrew upgrade line is the docs slice's                                                                                                                                                                                                                                                                                             |
| m5 the backup command cannot prompt                                                                        | Minor    | Docs slice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| m6 a local migration from an unmerged branch                                                               | Minor    | Fixed: `dump-local.sh` compares the count and the latest `created_at` of `drizzle.__drizzle_migrations` with the checkout's journal, prints both, and refuses a database that is behind or ahead. It notes a checkout that is not on `master`. `counts.sql` also prints both                                                                                                                                                                                                                 |
| m7 two equal empty reads would pass                                                                        | Minor    | Fixed: the proof requires seven days of at least two entries, a planned and an eaten entry on the read day, the recipe's four lines, three target changes and two saved meals before it compares                                                                                                                                                                                                                                                                                             |
| m8 "can stack" stated as fact                                                                              | Minor    | Docs slice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| n2 a failed restore without `ON_ERROR_STOP` exits 0                                                        | Note     | Every SQL file sets `ON_ERROR_STOP` itself, and the proof restores with `-v ON_ERROR_STOP=1`. Any `ERROR` line is a failure, and the first one is the cause                                                                                                                                                                                                                                                                                                                                  |

Departures from the design in slice M:

- `dump-local.sh` takes the output file as its argument instead of a redirect. It writes a `.partial` file and renames it on success, so a failed dump never leaves a file that looks whole. It refuses a path inside the repository and writes the file readable by its owner only, because the dump holds password hashes.
- The proof is one script with its steps in child processes, so each step reads the database its own `DATABASE_URL` names. It seeds Fineli foods with the tests' `insertFineliFood` instead of the Fineli import.
- The production boot compares `GET /days` with `before.json` without each day's `today` field, which names the server's real date. The seeded week lies before both clocks, so every day reads as past on both.

## Code review of slice M: findings answered

- B-1 (the version check through `docker compose exec`): fixed earlier. `dumpLocal.db.test.ts` runs the compose path through a stand-in `docker` in the normal suite.
- B-2 (Fly keeps `plpgsql`, `pg_stat_monitor` and `pgaudit` in every database, docs.fly.io/mpg/extensions): check 8 now requires only `pg_trgm` and `unaccent` to be absent, and an INFO line names the other extensions. Check 10 ignores objects that belong to an extension. `start-over.sql` drops only what the restore made, never another extension or its objects, and refuses in a plain sentence when the role does not own what it would drop. The clean-up's recount reads only the app's own tables. The proof installs `pg_stat_statements` as the superuser before the checks and requires it untouched at the end.
- m-2: `start-over.sql` refuses a database that holds objects but not `public.food_portions`.
- m-3: the guard test requires a `user_id` column on every moved table but `users` and the migrations.
- m-4: physical paths (`pwd -P`), and `*.sql.partial` and `hovimestari-*.sql` in `.gitignore`.
- m-5: a trap removes the partial dump on an interrupt. m-6: the migrations query shows psql's own error.
- m-7: the proof removes its work folder in a `finally`, unless `GO_LIVE_PROOF_KEEP_WORK=true`. m-8: it refuses a source the dump would not read, and checks the dump holds the seeded account.
- m-11 and m-12: the README names the four refusals. A second run takes the new address twice, and the statistics run inside the one transaction, so any ERROR means nothing changed.
- n-1: the files that touch `users` set `VERBOSITY terse`, so an error never prints a row.
- `pgaudit` may log every statement of the restore on Fly. That costs time and log volume only. The runbook can say the restore takes longer than locally.
