# Design: going live

Status: draft, for design review
Branch: `feat/go-live`, cut from `origin/master` at 2f52421
Requested by: Artur, 2026-11-30: "Are we ready for next step, which I'd like to be live deploy? It will require my participation of course, but if you'd prepare the runbooks etc that would be great. For now I can do without google sign-in, but I need the app accessible from anywhere now, so I and Claude could operate it. Another thing we need is to be able to migrate the data I made on test account in local, to my production user then". Two days earlier: deploying and continuous integration is "the next major piece I'd like us to handle before attacking next feature sets", and "We're not making a production grade app here, it's faster for me to test live and give feedback often."
Written: 2026-11-30, against the code at 2f52421. Every fact about Fly.io, Vercel, Resend and Claude below was read from their documentation on 2026-11-30. The source is named where a runbook depends on it, and anything not verified says so.

## For the owner

**Not ready yet, but close: about two days of preparation on our side, then about two and a half hours of yours at the keyboard.** Nothing has ever been deployed or built as a server image, and three things stand between today and a live app you can trust:

1. **The database plan in the Fly runbook no longer exists in the form it describes.** Fly now offers only its Managed Postgres, and not in Stockholm. The nearest places it runs are Frankfurt and Amsterdam. So the app and its database move to Frankfurt. From Helsinki that is about the same distance as Stockholm for anything you will notice.
2. **Anyone on the internet could make an account today.** Sign-up has no gate. We add one small setting: a list of email addresses that may sign up. Everyone else is turned away.
3. **One known bug is reachable once assistant changes are switched on**: three Activity sheets in Settings that cannot be closed. You want Claude to make changes, so this is fixed before going live.

Everything else is preparation we can do and prove without you: a check on every pull request that builds the real server image, starts it the way Fly will and runs its database migrations, the tool that moves your data, the automatic deploy, and rewritten runbooks.

**What happens to your local data.** Everything you made on your test account comes with you: your targets and their history, your own foods with portions and barcodes, favourites, saved meals, recipes with their ingredients and batches, every day with its planned and eaten entries, estimates, the Open Food Facts products you looked up, and your food-name language and time zone. Your password, your sessions and your assistant keys stay behind, and you make new ones on the live app. You export to a file on your laptop with one command, copy it to the server, and import it into your new live account. The import first does a dry run that writes nothing and prints what it would write. The real run is all or nothing. Before it finishes, it checks that every day's totals and every recipe's figures come out exactly as they did on your laptop, and if one differs it writes nothing at all. Running it twice does not double anything. The second run says the data is already there. Your local database is only read, never changed. The one condition: the live app must hold the same Fineli release as your laptop, release 20, imported from the same folder. If your folder is gone and Fineli now serves a newer release, we deal with that first.

**Choices that are yours, each with what we build until you say otherwise:**

1. **Who may sign up.** Recommended: only addresses you list in a setting on the server. Today that is yours. Adding someone later is one command, and nobody else can make an account. The alternatives: anyone may sign up, which also brings the Open Food Facts licence question you left until the app opens to others; or a switch that closes sign-up entirely once your account exists, which means opening it for a while each time someone joins.
2. **Addresses.** Recommended: start on the hosts' own names, `hovimestari.vercel.app` for the app and `hovimestari-backend.fly.dev` for the server Claude connects to. Both looked free today. No domain to buy and no DNS to set, so you are live today. Moving to a domain of your own later costs one reinstall of the app on your phone, one new sign-in, and updating the address in each Claude connection. If you already own a domain you are happy to use, say so and we use `app.` and `api.` under it from the start instead, about 20 extra minutes of DNS.
3. **Region and sizes, and what they cost.** Recommended: Frankfurt, one small always-on server machine (shared CPU, 512 MB) and Fly's smallest Managed Postgres, the Developer plan. It has two database machines with automatic failover, up to 5 GB and a daily backup kept for one day. Our estimate: about 4.30 dollars a month for the server and 4 dollars for the database, about 8.30 dollars before Fly's free allowance of 5 dollars a month for a personal account with a card, so about 3.30 dollars billed. Vercel's free Hobby plan and Resend's free tier cost nothing. The bigger database plan, with backups kept for ten days and restore to any moment, is about 38 dollars a month more.
4. **Assistant changes switched on.** Recommended: on, because you asked for Claude to operate the app. A key you make to read and write then lets Claude log, plan, edit and remove entries, add and edit your own foods, saved meals and recipes, and set targets. Every change shows in Settings under Activity, and you can revoke a key at once. Deleting a food, a saved meal or a recipe still waits for your press in the Library.
5. **Password reset mail.** Recommended: Resend's shared test sender for now. It needs no domain, but it delivers only to the address your Resend account is registered with, so register Resend with the same address you sign in to the app with. A reset for anyone else in the household needs a domain of your own verified in Resend.
6. **Backups.** Recommended: Fly's daily backup, plus your own copy whenever you want one, made with the same export tool and saved on your laptop. The alternative is the bigger database plan above.
7. **Claude sessions working in this repository.** Recommended: no assistant key is committed anywhere. If you want a Claude Code session in the cloud to use the live app, you make a separate key for it and put it in that environment's settings, so revoking it stops that session alone.

**What you will do, in order, with rough times.** Everything is in one runbook, "Go live", which links the others:

1. Answer the choices above. 5 minutes.
2. Make a Fly account with a card, install `flyctl` and sign in. 10 minutes.
3. Create the database in Frankfurt and run four checks on it that our side cannot run. 10 minutes. If a check fails, stop there and tell us.
4. Create the server app, attach the database and set the secrets, each generated on your machine. 10 minutes.
5. Make a Resend account and a key. 10 minutes.
6. Deploy the server for the first time with one command. 10 minutes, most of it waiting.
7. Load Fineli release 20 into the live database from your local folder. 15 minutes.
8. Create the Vercel project, set three values and deploy. 15 minutes.
9. Sign up on the live app with your address. Export your local data, copy it to the server, dry run, import. 20 minutes.
10. Open the app on your phone, add it to the home screen and sign in there once. 5 minutes.
11. Make an assistant key in Settings and connect Claude. 10 minutes.
12. Switch on automatic deploys: make a Fly deploy token and put it in GitHub. 5 minutes.

From then on, a merge to `master` reaches the live app on its own: the web app within a few minutes, the server once its checks have passed. A failed database change leaves the running version untouched and GitHub tells you by email.

**What to open and try once it is live:** sign in on your phone from the home screen app, open yesterday and last week and see your days as they were on your laptop, log a food, scan one barcode you have not scanned before, then ask Claude what you ate yesterday.

## 0. Product decisions the owner may want to shelve

| #    | Fork                                                                                                                                                                 | Recommendation, and why                                                                                                                                                                                                                                             | Cost if flipped                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1  | Who may sign up: open sign-up, an allow list of addresses, a switch that closes sign-up, or invitations                                                              | **An allow list**, `SIGNUP_ALLOWED_EMAILS`, required in production, `*` for anyone. One setting, no window when strangers can join, works for Google later, and keeps the app closed until the Open Food Facts licence question is settled (`TODO.md`).             | Open: set `*`, nothing to build. Closing switch: the same check reading a boolean, one file. Invitations: a table, routes, mail and a Settings screen, days of work.                 |
| 0.2  | Hosts' own names or a domain of his                                                                                                                                  | **Hosts' names now**: live today, no DNS, no purchase. The refresh cookie lives on the web app's own host and the API takes a bearer token, so no cookie crosses sites either way.                                                                                  | Domain later: Vercel and Fly certificates and DNS, `CORS_ORIGIN`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL`, a reinstall of the PWA, a new sign-in, the MCP address in every connection. |
| 0.3  | Region: Frankfurt, Amsterdam, or Stockholm with a Postgres outside Fly                                                                                               | **`fra` for Fly, `fra1` for Vercel functions.** Managed Postgres is not offered in `arn`. Frankfurt has both Fly Managed Postgres and a Vercel region, so the relay, the API and the database sit together.                                                         | `ams`: Vercel has no Amsterdam region, so the relay crosses a border. A Stockholm Postgres from another provider: a second account, a public database endpoint and its credentials.  |
| 0.4  | Database plan: Managed Postgres Developer (4 dollars) or Basic (38 dollars plus storage)                                                                             | **Developer.** One household, at most a few MB of rows. No PgBouncer, so the pool's session settings work as they are.                                                                                                                                              | Basic: a dashboard change, then attach again for the pooled URL only if wanted. The pool's session settings must move to `ALTER ROLE ... SET` first if the pooled URL is used.       |
| 0.5  | Assistant changes in production                                                                                                                                      | **On** (`MCP_WRITES_ENABLED=true`), after the Activity sheet fix (0.11). He asked for Claude to operate the app.                                                                                                                                                    | Off: leave the secret unset. Keys then read only.                                                                                                                                    |
| 0.6  | Reset mail: Resend's shared test sender, or a verified domain of his                                                                                                 | **Test sender**, `onboarding@resend.dev`, with his Resend account on the address he signs in with. Production refuses to start without a Resend key, and the test sender reaches that one address only.                                                             | Own domain: DNS records in Resend and `EMAIL_FROM` on Fly. No code.                                                                                                                  |
| 0.7  | Backups: Fly's daily backup kept for a day plus his own export, or the Basic plan                                                                                    | **Fly's daily backup plus his own export on demand**, using the export tool built for the data move.                                                                                                                                                                | Basic plan, as 0.4. A scheduled GitHub job would copy personal data into GitHub's artifact storage, which is rejected (section g).                                                   |
| 0.8  | The data move: the whole account into an empty live account, or a merge into an account with data                                                                    | **Whole account, empty target.** Simple to reason about, and a second run can recognise its own rows.                                                                                                                                                               | Merge: a rule for every collision (two targets changes on one date, two own foods with one barcode), days of work.                                                                   |
| 0.9  | Deploy order: web and backend deploy independently, each change keeps working against the other side one deploy behind; or the web waits for the backend             | **Independent, with the one-deploy compatibility rule** written into `CLAUDE.md`. Vercel's own Git integration deploys the web, and the backend deploys after CI. The installed app can run an old build for days anyway, so the rule is needed whatever the order. | Web waits: Vercel's Git deploys off, a deploy hook called from the backend workflow, and a token for it.                                                                             |
| 0.10 | A Claude Code session in the cloud gets a key                                                                                                                        | **No key in the repository.** He makes a separate key per place, and a cloud session's key lives in that environment's settings. Committing an `.mcp.json` would hand every agent that runs tests in this repository write access to his real data.                 | None to build either way.                                                                                                                                                            |
| 0.11 | Defect: three Activity sheets that cannot be closed, reachable only with assistant changes on (`TODO.md`)                                                            | **Fix in this change**, because 0.5 switches changes on.                                                                                                                                                                                                            | Leave writes off until a separate fix.                                                                                                                                               |
| 0.12 | Defect: the backend pool never recycles a connection, and Fly's proxy closes a connection after 10 minutes on its own restarts                                       | **Fix in this change**, `maxLifetimeSeconds: 600`, as Fly's client guide says.                                                                                                                                                                                      | None.                                                                                                                                                                                |
| 0.13 | Settings shows setup steps for Claude Code and Claude Desktop only. Claude's help now documents a fixed key in "Request headers" for a custom connector on claude.ai | **File separately.** The go-live runbook covers claude.ai. Adding its steps to Settings is a product change nobody asked for in this request.                                                                                                                       | A third set of steps in Settings and its catalog lines.                                                                                                                              |
| 0.14 | Defect: an installed app running an old web build meets a new API with no way to ask for a reload (`TODO.md`)                                                        | **File separately.** It stays Artur's decision. This design makes the one-deploy compatibility rule explicit so the gap stays small.                                                                                                                                | None here.                                                                                                                                                                           |

## 1. Requirements validation

Verdict: **aligned, with gaps resolved by stated assumptions.** Going live is in scope ("a hosted web app, installable on a phone"). Two things go past the requirements and need wording from Artur: who may sign up, and the operator's data move.

| Requirement                        | How this design meets it                                                                                                                                                         | Note                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Scope: hosted, installable         | Fly.io backend and Managed Postgres in `fra`, Vercel web, HTTPS on both hosts, so the PWA installs and the camera works                                                          |                                                                |
| FR-AUTH-01 sign up with email      | Sign-up works for the addresses the operator lists                                                                                                                               | Drift: the requirement says "a person". Proposed wording below |
| FR-AUTH-02 Google                  | Off on this deployment: no Google values, no button, Google routes answer `google_unavailable`. A first Google sign-in, once Google is on, passes the same list                  | Already "on a deployment that has Google configured"           |
| FR-AUTH-04 reset by email          | Resend, required by the backend in production. With the test sender only the Resend account's own address receives mail                                                          | A household member's reset needs a verified domain (0.6)       |
| FR-AUTH-06 rate limits             | Unchanged. Unrelayed calls key on `Fly-Client-IP`, relayed calls on Vercel's `x-real-ip`                                                                                         | Audit A.9                                                      |
| FR-AUTH-07, NFR-PRIV-02 deletion   | Unchanged. Fly's daily backup keeps a deleted account for up to a day, outside the live database                                                                                 | "From the live database" already covers it                     |
| FR-AI-01 to 17                     | `/mcp` public at the backend's origin. `MCP_WRITES_ENABLED=true` on Fly                                                                                                          |                                                                |
| FR-AI-14 setup steps               | Settings already shows Claude Code and Claude Desktop with the live URL, computed from `NEXT_PUBLIC_API_URL`                                                                     | claude.ai steps live in the runbook (0.13)                     |
| FR-AI-16 operator switches         | Unchanged, set as Fly secrets                                                                                                                                                    | The sign-up list is the same kind of operator setting          |
| FR-FOOD-02, section 5 Fineli       | The Fineli import runs on the Fly machine from the built image                                                                                                                   | Same release as local, for the data move                       |
| Section 5 Open Food Facts          | Looked up from the Fly machine. One real lookup is part of the go-live check                                                                                                     | `TODO.md` item                                                 |
| NFR-SEC-03 refresh token           | Unchanged. httpOnly cookie on the web host, `SameSite=Strict`, set by the relay                                                                                                  |                                                                |
| NFR-SEC-04 logs                    | The export and import log counts and table names, never a row                                                                                                                    |                                                                |
| NFR-PRIV-01 personal data          | The export file goes from his laptop to the Fly machine over `flyctl ssh` and is deleted there after the import. No copy in GitHub, CI or anywhere else                          |                                                                |
| NFR-PWA-01, 02                     | HTTPS origin, the existing manifest and worker                                                                                                                                   | Real iPhone check stays with Artur                             |
| NFR-AI-03 tools in the same change | The sign-up list and the data move are operator settings and commands, not something a user does on screen, so no tool                                                           | See below                                                      |
| Account, Later: data export        | Not built here. The operator's export is a command-line tool, not a screen. Its file format is versioned so a later user-facing export can reuse it, and nothing commits to that |                                                                |

**The problems, stripped of mechanism:**

1. The app runs where his phone, his laptop and a connected Claude can reach it, without Google.
2. He does only what needs his accounts, cards and secrets, from exact runbooks, and everything else is proven before he starts.
3. What he made locally becomes his on the live app, unchanged in every figure.
4. After the first deploy, a merge reaches the live app without him.

No mechanism was prescribed beyond "runbooks", and none of the chosen ones forces a workaround. One proposed path was tested and rejected: the existing runbook's `flyctl postgres create`. It needs the unmanaged Fly Postgres, which Fly's documentation no longer describes and `finanssiappisV2`'s `TODO.md` records as archived with no fixes. Keeping it would mean building the go-live on a product with no future.

**The assistant-tools rule.** The rule binds what a user can do on screen. The sign-up list is a server setting like the two connected-AI switches, and the data move is a command an operator runs on the server. Neither is reachable on screen, so neither ships a tool. An assistant must never be able to move or overwrite an account.

**Changes proposed that nobody asked for** (each also in section h): the sign-up allow list (0.1), the Activity sheet fix (0.11), the pool's connection lifetime (0.12), a written one-deploy compatibility rule (0.9), and backups made with the export tool (0.7).

**Requirements drift, with proposed wording for Artur:**

- New **FR-AUTH-08**: "The system shall let the operator limit sign-up to a list of email addresses, or open it to anyone. A sign-up from an address not on the list is refused, by password and by Google alike."
- **FR-AUTH-01**, unchanged words, read with FR-AUTH-08. No edit needed if FR-AUTH-08 is added.
- Section 5, a new line: "**Moving an account.** The operator can move one person's data from one deployment to another with a command-line tool. It is not a feature of the app and is out of an assistant's reach."
- Section 2, "no administrator role in the app": unchanged. The list is set on the server, outside the app, as the connected-AI switches are.

## a) Overview

Hovimestari goes live on Fly.io (backend, Managed Postgres Developer, Frankfurt) and Vercel (web, Hobby, functions in Frankfurt), on the hosts' own names, with Google off, Resend's test sender, sign-up limited to listed addresses and assistant changes on. Before Artur starts, CI proves the real backend image on every pull request: it builds, migrates a fresh database with Fly's exact release command, boots in production mode, answers its health, provider, sign-up and MCP checks, and runs the Fineli import and the data export from the built files. A new operator tool exports one user's data to a versioned JSON file and imports it into an empty user on another database, matching shared foods by Fineli id and barcode, in one transaction with a dry run and a self-check against the read services. After the first manual deploy, a workflow deploys the backend once CI passes on `master`, and Vercel's Git integration deploys the web. One top-level runbook walks the path and links the rewritten and new runbooks.

## A. The readiness audit

Walked on paper from an empty Fly organisation and an empty Vercel account to a sign-in on a phone, against 2f52421. Severity: **Blocker** stops going live, **Major** breaks or degrades something real, **Minor** is cheap and worth doing, **Unknown** can only be learned at Artur's keyboard, **OK** checked and fine.

### A.1 The image build

- **OK, high confidence, never built here.** `apps/backend/Dockerfile` is byte for byte `finanssiappisV2`'s except for names, and finanssi deploys from it on the same pnpm 10.33.0. Stages: install with the lockfile, build `packages/types` then the backend, a fresh `--prod` install, a `node:22-alpine` runtime as a non-root user. The deps stage copies only the root, backend and types manifests while the workspace lists `apps/web`, which pnpm accepts with `--frozen-lockfile` in finanssi.
- OK: bcrypt ships a `linux-x64` musl prebuild (`bcrypt.musl.node`), so Alpine needs no compiler. The root `prepare` script calls `git`, which Alpine lacks, and ends in `|| true`.
- OK: `packages/types` exports `dist` only, and the build stage builds it first.
- **Major: never built anywhere.** No Docker daemon in the agents' container. Fixed by the CI image job (section D.3).
- OK: the Fineli import is runnable in the image: `node /app/apps/backend/dist/scripts/fineliImport/index.js <dir>` needs only `DATABASE_URL`, `pg`, `drizzle-orm`, `csv-parse` and `dotenv`, all production dependencies. Proven by the image job.
- OK, by design: the MCP smoke is not runnable in the image (`@modelcontextprotocol/client` is a dev dependency, and it refuses any host but localhost). It runs in CI as today.
- OK: Node's full ICU in the official Alpine image is what `calendarDate` and food search sorting rely on. The image job checks a Finnish month name in `Europe/Helsinki`.

### A.2 `apps/backend/fly.toml`

- **Blocker: `primary_region = "arn"`.** Managed Postgres is not offered in `arn` (Fly regions reference, docs.fly.io/reference/regions, MPG column). App and database must share a region to talk over the private network for free. Change to `fra`.
- **Major: `DB_POOL_MAX = "8"`**, sized for a 1 GB database. The Developer plan allows 20 connections in all ("Up to 20 connections, straight to Postgres", docs.fly.io/postgres/developer-plan), shared with the release command and the operator scripts. Set `5`, the code's default. This closes the `TODO.md` item on matching the pool.
- **Minor: no `kill_timeout`.** The backend drains for up to 10 seconds, Fly's default hard stop comes after 5 (`TODO.md`). Set `kill_timeout = 15`.
- OK: health check path `/livez` exists, never touches the database. `/health` exists for the monitoring check.
- OK: `release_command` runs `drizzle-kit migrate` from `apps/backend` with the committed SQL. It runs on a temporary machine before the new version takes traffic (docs.fly.io/launch/deploy). A failure aborts the deploy and the old machine keeps serving. drizzle's node-postgres migrator applies all pending migrations in one transaction, so a failure leaves none applied (unverified on Fly, read from drizzle's migrator).
- OK: `auto_stop_machines = "off"`, `min_machines_running = 1`. There is no cold start, for the web or for an MCP call. The one machine costs the same whether it idles or not.
- OK: one machine, as the in-memory stores need.

### A.3 Postgres

- **Blocker: `flyctl postgres create` in `docs/setup/fly-backend.md`.** Fly's documentation now covers only Managed Postgres (docs.fly.io/postgres), and `finanssiappisV2`'s `TODO.md` records the unmanaged product as archived with no fixes. Use `fly mpg create --plan dev-256` (docs.fly.io/postgres/developer-plan, needs flyctl 0.5.15 or later).
- OK: Developer plan clients connect straight to Postgres with no PgBouncer, so the pool's startup parameters (`statement_timeout` and the rest in `apps/backend/src/db/index.ts`) work as they are ("You don't need PgBouncer settings", same page).
- OK: SSL is on by default and the attached URL needs no `sslmode` (docs.fly.io/postgres/client-configuration).
- **Major: no connection lifetime.** Fly's proxy drains connections for 10 minutes on its own restarts and then cuts them, and Fly asks node-postgres users to set `maxLifetimeSeconds: 600` (same page). Add it.
- OK: auto-pause. A Developer cluster pauses after 15 minutes with no client connection and takes 15 to 25 seconds to wake. The pool keeps `min: 2` connections and the `/health` check queries every 30 seconds, so it never pauses while the backend runs. After an outage of the backend itself, the first requests could wait past the pool's 5-second connect timeout and answer 503 until the cluster is awake, about half a minute. Accepted.
- **Unknown: `fi-x-icu`, `UTF8`, and `CREATE` for the two extensions.** Migration `0001` refuses a server without the ICU collation and creates `pg_trgm` and `unaccent` in `public`. Both are on Fly's extension list for v1 and v2 clusters (docs.fly.io/postgres/extensions). ICU is not mentioned anywhere. The runbook checks all four before the first deploy (section G). If the collation is missing, everything stops there: food search sorts by it, and the fallback is a Postgres outside Fly.
- **Minor: version.** `fly mpg create` defaults to Postgres 17. Local and CI run 16. Create with `--pg-major-version 16`.
- **Major: backups.** Developer keeps one daily backup for one day, and Fly's own page says to keep a `pg_dump` of anything you cannot lose. Covered by the export tool (0.7, section F).
- Storage: 5 GB maximum including the write-ahead log. Today's data is a few MB plus Fineli's 4,238 foods. Recipe cover images in Postgres (`TODO.md`, decided before the image slice) at 150 to 400 KB each would bring the cap into view after a few thousand. Noted in section h.
- Minor: `fly mpg attach` prints the connection string with its password. The runbook says so and has him clear the terminal.

### A.4 Every env var and secret the code reads at 2f52421

Backend (`apps/backend/src/lib/env.ts`, plus `DATABASE_URL` in the scripts and `drizzle.config.ts`):

| Name                        | Required                   | Default                      | Where set in production                  | Value                                                 |
| --------------------------- | -------------------------- | ---------------------------- | ---------------------------------------- | ----------------------------------------------------- |
| `NODE_ENV`                  | no                         | `development`                | `fly.toml [env]`                         | `production`                                          |
| `PORT`                      | no                         | `3001`                       | `fly.toml [env]`                         | `3000`                                                |
| `DATABASE_URL`              | yes                        |                              | Fly secret, written by `fly mpg attach`  | the direct URL                                        |
| `DB_POOL_MAX`               | no                         | `5`                          | `fly.toml [env]`                         | `5`                                                   |
| `JWT_ACCESS_SECRET`         | yes, 32+                   |                              | Fly secret                               | `openssl rand -hex 32`                                |
| `JWT_REFRESH_SECRET`        | yes, 32+                   |                              | Fly secret                               | `openssl rand -hex 32`                                |
| `JWT_ACCESS_EXPIRES_IN`     | no                         | `15m`                        | `fly.toml [env]`                         | `15m`                                                 |
| `JWT_REFRESH_EXPIRES_IN`    | no                         | `7d`                         | `fly.toml [env]`                         | `7d`                                                  |
| `CORS_ORIGIN`               | yes                        |                              | Fly secret                               | the web origin                                        |
| `FRONTEND_URL`              | yes                        |                              | Fly secret                               | the web origin. Reset links are built from it         |
| `BFF_SECRET`                | yes, 32+                   |                              | Fly secret, and the same value on Vercel | generated once into a shell variable                  |
| `BFF_SECRET_PREVIOUS`       | no                         |                              | Fly secret, only during a rotation       |                                                       |
| `GOOGLE_*` (four)           | all or none                | off                          | not set                                  |                                                       |
| `RESEND_API_KEY`            | **yes in production**      |                              | Fly secret, through `fly secrets import` | from Resend                                           |
| `EMAIL_FROM`                | yes with the key           |                              | Fly secret                               | `Hovimestari <onboarding@resend.dev>`                 |
| `OFF_BASE_URL`              | no                         | world.openfoodfacts.org      | not set                                  |                                                       |
| `OFF_USER_AGENT`            | no                         | `Hovimestari/<version>`      | optional Fly secret                      | with a contact, if he chooses (`TODO.md`)             |
| `MCP_ENABLED`               | no                         | `true`                       | not set                                  |                                                       |
| `MCP_WRITES_ENABLED`        | no                         | `false`                      | Fly secret                               | `true` (0.5)                                          |
| **`SIGNUP_ALLOWED_EMAILS`** | **new, yes in production** | open in development and test | Fly secret                               | his address, comma separated for more, `*` for anyone |

Web (`apps/web`):

| Name                                         | Read at               | Where set                      | Value                                                              |
| -------------------------------------------- | --------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `NEXT_PUBLIC_API_URL`                        | build time, inlined   | Vercel, Production and Preview | `https://<APP>.fly.dev/api/v1`. The MCP address is derived from it |
| `BACKEND_URL`                                | run time, server only | Vercel, Production and Preview | `https://<APP>.fly.dev`                                            |
| `BFF_SECRET`                                 | run time, server only | Vercel, **Production only**    | the same value as Fly's                                            |
| `VERCEL`                                     | run time              | Vercel's system variables, on  | makes the relay ignore `LOCAL_PRODUCTION_RELAY`                    |
| `NEXT_DEV_ORIGINS`, `LOCAL_PRODUCTION_RELAY` | development only      | not set                        |                                                                    |

OK: a production web build without `BACKEND_URL` throws instead of calling localhost (`apps/web/src/lib/backend.ts`), and the relay refuses without `BFF_SECRET` or `x-real-ip`.

### A.5 Cookies, sessions and the two hosts

- OK. The browser calls the API cross-origin with a bearer access token and no cookie. The refresh token lives in the `__refresh_token` cookie on the **web app's own host**, `httpOnly`, `Secure`, `SameSite=Strict`, path `/api/auth`, set by the web's route handlers that relay to the backend server to server. No cookie ever crosses the two hosts, so Safari's tracking prevention and Chrome's third-party cookie rules do not apply, and `vercel.app` and `fly.dev` being public suffixes does not matter.
- OK: the installed PWA on iOS keeps its own storage apart from Safari, so he signs in once inside the installed app. The runbook says so.
- Google is off, so its `SameSite=Lax` nonce cookie and the cross-site callback do not arise.

### A.6 CORS

- OK: `CORS_ORIGIN` is the web origin, credentials allowed, preflight cached two hours. Vercel preview deployments are refused by CORS and cannot sign in, since `BFF_SECRET` is Production only. Accepted, as in finanssi.

### A.7 Rate limits behind Fly's proxy

- OK: no `trust proxy`. In production an unrelayed request keys on `Fly-Client-IP`. A relayed sign-in keys on the browser address the web server forwards, which it reads from Vercel's `x-real-ip` and vouches for with `BFF_SECRET`.
- Known, in `TODO.md`: Fly's outbound address may be shared with other Fly apps, so Open Food Facts' limit of 15 reads a minute may be shared. A static egress address is about 3.60 dollars a month (docs.fly.io/about/pricing). Not bought.

### A.8 The MCP endpoint and Claude

- URL: `https://<APP>.fly.dev/mcp`, outside `/api/v1`, a static bearer key `hovi_mcp_…`. Settings shows it, derived from `NEXT_PUBLIC_API_URL`.
- Claude Code: `claude mcp add --transport http hovimestari <URL> --header "Authorization: Bearer <key>"`, which Settings prints with the key. Proven locally.
- Claude Desktop: through `mcp-remote` 0.14.3, which Settings prints. Proven on Artur's Mac against a local server (2026-11-20).
- claude.ai on the web and in the phone apps: Claude's help (support.claude.com, "Getting started with custom connectors using remote MCP", read 2026-11-30) now says, for Pro and Max: Customize, Connectors, Add, Add custom connector, a name and the URL, and "Under Request headers, add fixed credentials such as API keys that Claude sends on every request". It no longer calls request headers a beta. Connections come from Anthropic's cloud for every Claude client, mobile apps included, so the server must be public on port 443, which Fly's is. Free accounts get one custom connector.
- **Unknown: whether Anthropic's connector sends an `Origin` header.** `/mcp` answers 403 to any request with `Origin`, to refuse browsers. If claude.ai sends one, the first connection fails with `POST /mcp 403` in `fly logs`. Then the fix is a small backend change: an `MCP_ALLOWED_ORIGINS` list. Not built now, because nothing shows it is needed. The runbook's check says what to look for.
- **Unknown: whether the connector, given a request header and no sign-in, skips OAuth discovery.** The first connection shows it.
- OK: Claude Code sessions in Anthropic's cloud can reach `fly.dev`. The agents' container answered 200 from `finanssiappis-backend.fly.dev/livez` on 2026-11-30.

### A.9 The service worker and a new deploy

- OK for the first deploy: no old client exists.
- Known, in `TODO.md`: the worker skips waiting and claims clients, pages are network first and assets are content-hashed, so a reload or relaunch gets the new build. A page left open keeps its old JavaScript until then, and an installed app can stay open for days. Section E makes the one-deploy compatibility rule explicit. A reload prompt stays Artur's decision (0.14).

### A.10 Email

- **Major: production refuses to start without `RESEND_API_KEY` and `EMAIL_FROM`.** Only password reset sends mail. Sign-up sends none. With Resend's test sender, `onboarding@resend.dev`, a send to anyone but the Resend account's own address is refused with a 403 ("You can only send testing emails to your own email address", resend.com/docs/knowledge-base/403-error-resend-dev-domain). The backend logs `[auth] password reset mail failed`, and the person sees the usual neutral answer. So: Resend account on his sign-in address (0.6).

### A.11 Google switched off

- OK: no `GOOGLE_*` on Fly. `env.ts` accepts none. `GET /auth/providers` answers `{"google":false}`, the sign-in page shows no button, and the Google routes answer 404 `google_unavailable`. Nothing on Vercel. No dead button and no start-up failure.

### A.12 Open Food Facts from Fly

- Unknown until live (`TODO.md`): outbound HTTPS from Fly is open. The lookup sends `Hovimestari/<version>` unless `OFF_USER_AGENT` is set. The go-live check looks up one product that exists and one that does not, and reads the two log lines.

### A.13 Time zones and the day boundary

- OK: the server runs in UTC and nothing reads the server's own date. "Today" is `calendarDate(now, user.time_zone)`, the device's zone stored at each start. The image job checks the runtime's ICU.

### A.14 Logs

- OK for one household: `fly logs -a <APP>` tails the backend's request log and the MCP tool lines, which hold no key, argument or figure. Vercel's dashboard shows the relay's function logs. No log shipping.

### A.15 The web build on Vercel

- **Major: the build depends on Vercel guessing Turborepo.** `@hovimestari/types` resolves to `dist`, so a plain `next build` in `apps/web` fails unless `packages/types` is built first. Vercel sets `turbo run build` when it detects Turborepo (vercel.com/docs/monorepos/turborepo), and the existing runbook says to leave the build command alone. Pin it in `apps/web/vercel.json` as `turbo run build`, which Vercel scopes to the root directory's workspace, and which `turbo.json`'s `^build` makes build `packages/types` first. CI's `pnpm build` runs the same graph on every pull request.
- **Major: function region.** Vercel functions run in `iad1`, Washington, for every new project, and Hobby gets one region (vercel.com/docs/functions/configuring-functions/region). Every sign-in and session renewal would cross the Atlantic twice. Set `"regions": ["fra1"]` in `apps/web/vercel.json`.
- Minor: `turbo.json`'s build outputs include `.next/**`. Vercel's guide excludes `.next/cache/**`. Add the exclusion.
- Minor: Node version. Vercel reads `engines` `>=22` and may pick a newer major. The runbook sets 22.x in the project's settings for parity with CI.

### A.16 Runbooks and TODO

- **Major: every runbook in `docs/setup/` predates most features.** `fly-backend.md` uses unmanaged Postgres in `arn`, `fineli-import.md` checks with `flyctl postgres connect`, `vercel-web.md` leaves the build command and region alone, `resend-email.md` says production needs a verified domain. Rewritten in the docs slice.
- `TODO.md`: "The app is not deployed, on purpose", the pool item, the `kill_timeout` item and the Activity sheets item are resolved or reworded by this change (section i).

## b) Components and responsibilities

| Component                                                            | Change                                       | Owns                                                                                                           | Depends on                                        |
| -------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `apps/backend/src/lib/env.ts`                                        | modified                                     | `SIGNUP_ALLOWED_EMAILS`: parse, normalise, required in production                                              | zod                                               |
| `apps/backend/src/lib/signUpList.ts`                                 | new                                          | `mayCreateAccount(email): boolean`, one rule for both ways in                                                  | `env`                                             |
| `apps/backend/src/routes/auth.ts`                                    | modified                                     | `POST /auth/register` refuses an unlisted address with 403 `sign_up_closed`, before the existing-account check | `signUpList`                                      |
| `apps/backend/src/lib/passport.ts`                                   | modified                                     | a first Google sign-in of an unlisted address creates nothing and ends in `google_sign_up_closed`              | `signUpList`                                      |
| `apps/backend/src/routes/authGoogle.ts`                              | modified                                     | `signInFailed` takes the new code                                                                              |                                                   |
| `apps/backend/src/lib/errors.ts`, `packages/types/src/errors.ts`     | modified                                     | two codes and their API messages                                                                               |                                                   |
| `apps/backend/src/db/index.ts`                                       | modified                                     | `maxLifetimeSeconds: 600`. The comment on PgBouncer updated for the Developer plan                             | pg 8.23                                           |
| `apps/backend/src/scripts/userData/`                                 | new                                          | the export and import commands, the file format, the self-check, the report                                    | `db/schema`, the read services                    |
| `apps/backend/package.json`                                          | modified                                     | `user:export`, `user:import` scripts                                                                           |                                                   |
| `apps/backend/fly.toml`                                              | modified                                     | `fra`, `DB_POOL_MAX = 5`, `kill_timeout = 15`, comments for Managed Postgres                                   |                                                   |
| `apps/backend/Dockerfile`                                            | modified only if the image job finds a fault |                                                                                                                |
| `.github/workflows/ci.yml`                                           | modified                                     | a second job, `image`                                                                                          | Docker on GitHub's runner                         |
| `.github/workflows/deploy-backend.yml`                               | new                                          | deploy after a green CI on `master`, inert until switched on                                                   | `FLY_API_TOKEN` secret, `DEPLOY_BACKEND` variable |
| `scripts/image-smoke.sh`                                             | new                                          | the image job's checks, runnable by hand on any machine with Docker                                            | Docker, a Postgres                                |
| `turbo.json`                                                         | modified                                     | `!.next/cache/**` in the build outputs                                                                         |                                                   |
| `apps/web/vercel.json`                                               | new                                          | `buildCommand`, `regions`                                                                                      |                                                   |
| `apps/web/messages/en.json`                                          | modified                                     | `errors.sign_up_closed`, `errors.google_sign_up_closed`                                                        |                                                   |
| `apps/web/src/app/(app)/settings/_components/ConnectedAiSection.tsx` | modified                                     | distinct keys for the create and Activity sheets                                                               | `useSheetTarget`                                  |
| `docs/setup/*`, `docs/features/*`, `TODO.md`, `CLAUDE.md`, READMEs   | modified and new                             | section i                                                                                                      |                                                   |

## c) Data model

No schema change and no migration.

The data move's file is the only new data shape. It lives in `apps/backend/src/scripts/userData/format.ts`, not in `packages/types`, because only the backend reads it.

```ts
/** The operator's export of one user's data. Version 1. */
export interface UserDataFile {
  format: "hovimestari-user-data";
  version: 1;
  exportedAt: string; // ISO instant
  /** The newest migration applied to the source, from drizzle.__drizzle_migrations.created_at. The target must match. */
  migration: number;
  /** The user's settings. Never the email, id, password hash, Google id or timestamps. */
  user: { foodNameLanguage: "fi" | "en"; timeZone: string; firstRunDoneAt: string | null };
  /** Shared rows the user's rows point at, keyed by their id in the source. */
  shared: {
    fineliFoods: Array<{
      sourceId: string;
      fineliId: number;
      name: string;
      energyKcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
    }>;
    fineliPortions: Array<{ sourceId: string; fineliId: number; fineliUnit: string; grams: number }>;
    /** Whole rows, generated search columns left out, so a product the target lacks can be kept there. */
    openFoodFactsFoods: Array<Record<string, unknown> & { id: string; barcode: string }>;
  };
  /** The user's own rows, column names as in the Drizzle schema, generated columns and entries.position left out. */
  rows: {
    foods: Row[]; // source = 'user', soft-deleted included
    foodPortions: Row[]; // the user's own portions, on any food
    foodFavourites: Row[];
    foodLookups: Row[];
    targetChanges: Row[];
    savedMeals: Row[]; // archived and soft-deleted included
    recipes: Row[]; // archived and soft-deleted included
    recipeIngredients: Row[];
    recipeTags: Row[];
    cooks: Row[];
    cookIngredients: Row[];
    entries: Row[]; // sorted by the source's position
  };
  /** What the read services answered on the source, compared after the write on the target. */
  check: {
    days: Array<{ date: string; eaten: Totals; planned: Totals; targets: TargetsInForce | null }>;
    recipes: Array<{ id: string; perServing: Totals }>;
  };
}
type Row = Record<string, unknown>;
type Totals = { energyKcal: number; proteinG: number; carbsG: number; fatG: number };
```

Rules the format carries:

- **The user's own rows keep their ids.** They are random UUIDs, so they cannot collide in practice, every reference between the user's rows survives without remapping, and a second run recognises its rows by id. The `user_id` of every row becomes the target user's.
- **Shared rows are matched, never copied by id.** A Fineli food by `fineli_id`. A Fineli portion by its food's `fineli_id` and its `fineli_unit`. An Open Food Facts product by its barcode padded to 14 digits, as `foods_off_barcode_uq` compares it. The import maps each `sourceId` to the target's id and rewrites `food_id` and `portion_id` in favourites, lookups, own portions, ingredient lines, batch lines and entries. A `portion_id` whose row has a `portion_name` is the user's own portion and keeps its id.
- **`entries.position` is left out** and inserted in the source's order, so the target's sequence numbers them and the relative order, which recent items and a day's list read, holds.

What stays behind, and why:

| Table or field                                    | Why it stays                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| `users.email`, `id`, `password_hash`, `google_id` | the target account is his live one, with its own sign-in               |
| `refresh_tokens`, `password_reset_tokens`         | sessions and reset links belong to the local instance                  |
| `assistant_connections`                           | keys are made again on the live app. A local key must never work there |
| `assistant_changes`                               | the record of changes by connections that do not move                  |
| `removed_entries`                                 | a ten-minute undo buffer                                               |

**A guard for the next table.** `userData/tables.ts` lists every user-owned table as either moved or staying behind, with its reason. A test compares that list with `SEEDED_TABLES` from the cascade test, so a new user-owned table fails CI until someone decides whether it moves. Recipe cover images, when they come, will meet this test.

## d) API interface

### `POST /api/v1/auth/register` (changed)

Before the existing-account check, `mayCreateAccount(email)` runs on the normalised address. An unlisted address answers **403 `sign_up_closed`** and writes nothing, whether or not it has an account, so the refusal tells a stranger nothing about who signed up. A listed address goes on as today. The rate limit still counts the request.

### Google, once switched on (changed)

The strategy's create path, `lib/passport.ts`, runs the same rule before its insert. An existing account, matched by Google id or linked, still signs in. A new unlisted address ends at `/auth/sign-in?error=google_sign_up_closed`.

### `SIGNUP_ALLOWED_EMAILS`

```ts
// env.ts, in EnvSchema
/** Who may make an account: addresses, comma separated, or "*" for anyone. Required in production. */
SIGNUP_ALLOWED_EMAILS: optional(z.string()),
```

Parsed once at boot into `{ anyone: true } | { addresses: ReadonlySet<string> }`: entries trimmed and lower-cased like `users.email`, empty entries dropped, each other entry checked with the same email schema sign-up uses. A malformed entry fails boot, so a typo never quietly locks him out. In production, unset or empty fails boot with "SIGNUP_ALLOWED_EMAILS is required in production. List the addresses that may sign up, or set it to *." Unset in development and test means anyone.

### New error codes

`packages/types/src/errors.ts`: `sign_up_closed`, `google_sign_up_closed`. Catalog lines, proposed:

- `errors.sign_up_closed`: "This address cannot sign up here."
- `errors.google_sign_up_closed`: "This Google account's address cannot sign up here."

### The operator commands

```text
pnpm --filter @hovimestari/backend user:export --email <address> --out <file>
pnpm --filter @hovimestari/backend user:import <file> --email <address> [--dry-run]
node /app/apps/backend/dist/scripts/userData/export.js --email <address> --out <file>
node /app/apps/backend/dist/scripts/userData/import.js <file> --email <address> [--dry-run]
```

Both read only `DATABASE_URL`, as the Fineli import does. Exit codes: **0** done, or already imported, or a dry run that would succeed. **1** stopped, nothing written. **2** usage. Every message is plain English, starts with "Export stopped." or "Import stopped." when it stops, and logs no row's content.

## e) Data flow

### Export (on his laptop, or on the Fly machine for a backup)

1. Find the user by email. Not found: stop.
2. Read `max(created_at)` from `drizzle.__drizzle_migrations`.
3. In one read-only transaction (`REPEATABLE READ`), read every moved table for the user, then the shared rows they point at.
4. Compute the `check` block with the read services the routes use, on a `ReadContext` built for that user (its stored zone, `now`, the zone's today): for every date that has an entry, the day's two readings and the targets in force, through the service `GET /days` calls, and for every recipe not deleted, its per-serving figures through the service `GET /recipes/:id` calls.
5. Write the file, mode `0600`. Print counts per table and the file's path.

### Import (on the Fly machine)

1. Parse the file. Wrong `format` or `version`: stop.
2. Read the target's newest migration. Different from the file's: stop, saying which side is behind and that a deploy or a local `db:migrate` fixes it.
3. Open one transaction. Find the target user by email and lock its row `FOR UPDATE`. Not found: stop, "Sign up on this app with that address first."
4. **Is the target empty?** Count the user's rows in every moved table. All zero: go on. Otherwise, if every own row id in the file is already present for this user: answer "Already imported. Nothing was written." and exit 0. Otherwise: stop, listing the counts per table, and say the target must hold nothing of the user's before an import.
5. **Match shared rows.** Every Fineli food by `fineli_id`, and its four values must be equal. Every Fineli portion by food and unit. Each Open Food Facts product by padded barcode, or else keep it with the file's row. Any Fineli food or portion missing or different: stop before writing anything, listing up to 20 by Fineli id and name, with the count of the rest, and say both databases need the same Fineli release.
6. Copy the settings onto the target user. Insert the rows table by table in dependency order, with ids mapped: foods, food portions, favourites, lookups, target changes, saved meals, recipes, ingredient lines, tags, cooks, batch lines, entries in the source's position order.
7. **Self-check.** Compute the same `check` block on the target, inside the transaction, and compare it with the file's, value for value. Any difference: roll back and stop, listing the first differences.
8. With `--dry-run`, roll back here. Otherwise commit and run `ANALYZE` on the tables written.
9. Report: the file's export time, the migration, counts per table, shared rows matched and Open Food Facts products kept, the dates the days span, "Dry run: nothing was written." or "Written to the database."

A constraint the database refuses at step 6 rolls back everything and stops with the constraint's name. A dropped connection during commit says the outcome is unknown and that a second run will tell, as the Fineli import does.

### Deploys after the first

1. A pull request merges into `master`. Vercel's Git integration builds the web from that commit and promotes it in a few minutes.
2. GitHub runs CI on the push. When it passes, `deploy-backend.yml` starts through `workflow_run`, checks out the exact commit CI tested, and stops early when the merge changed nothing under `apps/backend/`, `packages/types/`, `pnpm-lock.yaml`, `package.json` or the workflow itself.
3. `flyctl deploy --remote-only --config apps/backend/fly.toml` builds on Fly's builder, runs the release command, and replaces the one machine.
4. The workflow checks `https://<APP>.fly.dev/health` answers `{"status":"ok","db":"ok"}`.
5. A failed migration aborts the deploy. The old version keeps serving, the workflow goes red, and GitHub emails the owner of the repository.

The web is live about five to ten minutes before the backend. So each change keeps the new web working against the old API, and the new API working against the old web, for one deploy. That is the rule the `TODO.md` item on recent recipes already chose, written down once in `CLAUDE.md`.

## f) Frontend architecture

Three small web changes.

1. **The Activity sheet keys.** `ConnectedAiSection.tsx` renders the create sheet with `key={createSheet.shown.key}` and the Activity sheet with `key={activitySheet.shown.key}`. Both hooks count from 1, so opening each once gives two siblings the same key, and React keeps the wrong one. Prefix each: ``key={`create-${createSheet.shown.key}`}`` and ``key={`activity-${activitySheet.shown.key}`}``. A test opens Connect an assistant, closes it, opens Activity, and asserts one Activity dialog that Close closes. It fails on the code at 2f52421.
2. **Two catalog lines** for the new codes (section d). The sign-up page already shows `errors.<code>` under the form, and the sign-in page already shows its `?error=` code. No layout change. The page doc for sign-up says that sign-up can be refused for an address.
3. **`apps/web/vercel.json`:**

   ```json
   { "$schema": "https://openapi.vercel.sh/vercel.json", "buildCommand": "turbo run build", "regions": ["fra1"] }
   ```

Nothing else on screen changes. Settings' Connected AI section already shows the live MCP URL and the Read and write choice once the server allows it.

## D. The delivery work in detail

### D.1 `fly.toml`

`primary_region = "fra"`, `DB_POOL_MAX = "5"` with its comment naming the Developer plan's 20 connections, `kill_timeout = 15` at the top level, and the `[env]` comment listing `SIGNUP_ALLOWED_EMAILS` and `MCP_WRITES_ENABLED` among the secrets. Nothing else.

### D.2 `apps/backend/src/db/index.ts`

`maxLifetimeSeconds: 600`. The comment on startup parameters says the Developer plan connects straight to Postgres, and that the pooled URL of a bigger plan would need them moved to `ALTER ROLE ... SET` first.

### D.3 The CI image job

A second job in `ci.yml`, `image`, on every pull request and every push to `master`, in parallel with `ci`. Its own `postgres:16` service with trust authentication. Steps, all in `scripts/image-smoke.sh` so a person with Docker can run them too:

1. Build `apps/backend/Dockerfile` with the repository root as context, with Docker's GitHub Actions layer cache.
2. Make a fresh database `hovimestari_image` (`UTF8`, `C.UTF-8`).
3. Run the release command **read from `fly.toml`** inside the image against it, so the two cannot drift.
4. Start the image with `NODE_ENV=production` and every required value generated at run time (`openssl rand -hex 32` for the secrets, a made-up Resend key, `SIGNUP_ALLOWED_EMAILS` naming one generated address), on the host network.
5. Check, failing on any difference: `/livez` 200; `/health` `{"status":"ok","db":"ok"}`; `/api/v1/auth/providers` `{"google":false}`; `POST /mcp` without a key 401 and with an `Origin` 403; a relayed sign-up of the listed address 201; a relayed sign-up of another address 403 `sign_up_closed`.
6. In the running container: the Fineli import with `--dry-run` on the test fixtures, mounted read-only, exit 0; the user export of the signed-up user, exit 0; the user import `--dry-run` of that file into the same user, which answers "Already imported", exit 0.
7. `node -e` prints the Finnish name of January in `Europe/Helsinki` and fails unless it is "tammikuu".
8. Print the image size.

The made-up Resend key is a random string generated in the step, never written in a file, so the secret scan has nothing to find.

### D.4 `deploy-backend.yml`

```yaml
name: Deploy backend
on:
  workflow_run: { workflows: ["CI"], types: [completed], branches: [master] }
  workflow_dispatch:
concurrency: { group: deploy-backend, cancel-in-progress: false }
permissions: { contents: read }
jobs:
  deploy:
    if: >-
      vars.DEPLOY_BACKEND == 'true' && (github.event_name == 'workflow_dispatch' ||
      (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push'))
    # steps: checkout the tested commit (head_sha, fetch-depth 2); skip when no backend path changed
    # (not on dispatch); setup-flyctl pinned to a release commit, never @master;
    # flyctl deploy --remote-only --config apps/backend/fly.toml with FLY_API_TOKEN; the health check.
```

Inert until `DEPLOY_BACKEND` is `true`, so merging this change before the first deploy fails nothing. `finanssiappisV2`'s workflow deploys on every push in parallel with CI and uses `setup-flyctl@master`. Both are changed here: a deploy waits for green CI, and an unpinned action never sees the deploy token.

The secret: `fly tokens create deploy -a <APP> -x 8760h`, a token for this one app that lasts a year (docs.fly.io/launch/continuous-deployment-with-github-actions). Saved as the repository secret `FLY_API_TOKEN`. A `TODO.md` line notes when it runs out.

### D.5 What is in this change and what waits

In this change: everything above, inert where it needs his accounts. Waits for the first manual deploy to work: setting `DEPLOY_BACKEND` and `FLY_API_TOKEN` (go-live step 12). Waits for Artur at any time: a domain, a verified sender, the bigger plan.

## F. The data move, decided

- **Mechanism: an export file and an import, by script.** He runs the export on his laptop, where his local database is. He copies the file to the Fly machine with `flyctl ssh sftp shell` and runs the import there, where `DATABASE_URL` already is, so the production password never leaves Fly. This is the path the Fineli runbook already uses. A second use is likely: a household member's account, a move to a domain or another host, and his own backups (0.7), so the tool is general and versioned rather than a one-off SQL script.
- **Identity:** the user by email on each side. His own rows by their ids. Fineli by Fineli id with equal values, stopping before any write when one is missing or differs. Open Food Facts by padded barcode, keeping a product the target lacks.
- **What must not move:** section c.
- **The target must be empty**, and a second run recognises its own rows and writes nothing.
- **One transaction, a dry run, a self-check, a report:** section e.
- **Tested here without his data:** section j, slice B2.
- **Fineli release:** his local catalogue holds release 20 from his folder `apps/backend/data/fineli`. The live app imports the same folder. If the folder is gone and Fineli now serves a newer release, he imports the new release locally first, which keeps Fineli ids stable, then exports. The import's stop names any food that differs, so a mismatch can never write.

## G. The runbooks

One top-level runbook, **`docs/setup/go-live.md`**, walks the whole path and links the others for their detail. Every runbook names his choices once, at the top, as shell variables he fills:

```bash
export APP=hovimestari-backend        # the Fly app; looked free on 2026-11-30
export DB=hovimestari-db              # the Managed Postgres cluster's name
export REGION=fra
export WEB_ORIGIN=https://hovimestari.vercel.app   # looked free on 2026-11-30
export YOU=you@example.com            # the address you sign in with, and your Resend account's
```

If he picks another `APP`, `fly.toml`'s `app` line changes to match, one line that Claude makes in a pull request before the first deploy.

| Order | Runbook                                  | State     | Before you start                                           | The steps, in short                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | How you know it worked                                                                                                             | When it did not                                                                                                                                                                          |
| ----- | ---------------------------------------- | --------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | `go-live.md`                             | new       | the choices answered                                       | the twelve steps of "For the owner", each linking the runbook below, with the checks after each                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | the final check: sign in on the phone, a past day matches, a barcode lookup, Claude answers                                        | each linked runbook's own section                                                                                                                                                        |
| 1     | `fly-backend.md`                         | rewritten | Fly account with a card, flyctl 0.5.15 or later            | `fly auth login`. `fly mpg create --name $DB --plan dev-256 --region $REGION --pg-major-version 16 --org personal`. `fly mpg list` for the cluster id. The four checks with repeated `-c` through `fly mpg connect <id>`: `SHOW server_encoding`, the `fi-x-icu` row, the two extensions available, `has_database_privilege(current_user, current_database(), 'CREATE')`. `fly apps create $APP --org personal`. `fly mpg attach <id> -a $APP`, then clear the terminal. `fly secrets set` with the generated secrets, `CORS_ORIGIN`, `FRONTEND_URL`, `SIGNUP_ALLOWED_EMAILS=$YOU`, `EMAIL_FROM`, `MCP_WRITES_ENABLED=true`, and `fly secrets import` for `RESEND_API_KEY`. `fly deploy --remote-only --ha=false --config apps/backend/fly.toml` from the repository root. Rotating `BFF_SECRET`, as today. Backing up with the export tool. Rolling back with `fly releases` and `fly deploy --image` of the previous release | `curl https://$APP.fly.dev/health` answers ok, `/api/v1/auth/providers` answers `{"google":false}`, `fly status` lists one machine | a check that fails at the database step stops everything, and he tells Claude. A failed release command: `fly logs`. A machine that will not boot: the missing value is named in the log |
| 2     | `resend-email.md`                        | rewritten | his sign-in address                                        | account on `$YOU`, a sending-access key, the test sender. Own domain as a later section                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | a reset link for `$YOU` arrives, after go-live step 9                                                                              | Resend's log, and `[auth] password reset mail failed` in `fly logs`                                                                                                                      |
| 3     | `fineli-import.md`                       | updated   | `apps/backend/data/fineli` with release 20                 | as today, steps 8 to 10, with `fly mpg connect` for the checks. Compare the Fly dry run with the local report: release 20 reads 4,238 foods                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | the egg query answers the same on both                                                                                             | as today                                                                                                                                                                                 |
| 4     | `vercel-web.md`                          | rewritten | the backend answers, `BFF_SECRET` in his manager           | import the repository, root `apps/web`, leave the build command to `vercel.json`, Node 22.x, the three variables, production branch `master`, deploy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | the sign-in page opens, and the deployment summary names `fra1` for functions                                                      | as today's table of answers. A build that cannot find `@hovimestari/types`: the build command was overridden in the dashboard                                                            |
| 5     | `move-your-data.md`                      | new       | his live account exists and is empty, Fineli imported live | sign up on the live app, and on the first-run page go on without targets. Locally: `pnpm --filter @hovimestari/backend user:export --email <local test address> --out ~/hovimestari-export.json`. `fly ssh sftp shell -a $APP`, `put` it to `/tmp/`. `fly ssh console -a $APP -C "node /app/apps/backend/dist/scripts/userData/import.js /tmp/hovimestari-export.json --email $YOU --dry-run"`, read the report, then without `--dry-run`. Remove `/tmp/hovimestari-export.json` on the machine. Keep the local file as a backup                                                                                                                                                                                                                                                                                                                                                                                               | the report ends "Written to the database.", and a past day on the phone shows what it showed on the laptop                         | each stop message says what to do: deploy or migrate, import the same Fineli release, empty the target. Nothing is written by a stop                                                     |
| 6     | `connect-an-assistant.md`                | new       | the app live, a key made in Settings                       | Claude Code: the command Settings shows. Claude Desktop: the config Settings shows. claude.ai and the phone apps: Customize, Connectors, Add custom connector, the URL, "Request headers" `Authorization` with `Bearer ` and the key. Ask "What did I eat yesterday?"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | the answer matches the Day tab, and the key's last use shows in Settings                                                           | a 403 on `POST /mcp` in `fly logs` means the connector sends an `Origin`, and he tells Claude (section h). A 401 means the header is wrong                                               |
| 7     | `continuous-delivery.md`                 | new       | the first deploy worked                                    | `fly tokens create deploy -a $APP -x 8760h`. GitHub, Settings, Secrets and variables, Actions: secret `FLY_API_TOKEN`, variable `DEPLOY_BACKEND` = `true`. What a merge does, the order, what a failed deploy looks like, rolling back, renewing the token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | the next merge's "Deploy backend" run is green, or run it by hand once from the Actions tab                                        | the run's log. A red run leaves the old version live                                                                                                                                     |
| -     | `google-sign-in.md`                      | unchanged | Google stays off                                           |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                                                                                                    |                                                                                                                                                                                          |
| -     | `local-development.md`, `local-https.md` | unchanged |                                                            |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                                                                                                    |                                                                                                                                                                                          |

Runbook rules: every secret is generated inline with `openssl rand -hex 32` into a shell variable or piped through `fly secrets import`, never pasted into a file. No runbook holds a key, a token or a password, not even an example one. Every command cites the page it was checked against, in the runbook's own words. The go-live runbook ends with the checks from "For the owner", one product barcode that exists and one that does not, and the `TODO.md` items it closes.

## g) Constraints and decisions

- Full ESM, `NodeNext` with `.js` imports in the backend, `Bundler` without them in the web.
- The backend image builds from the repository root. `turbopack.root` stays pinned.
- No literal secret in any committed file: CI generates every value at run time, and the runbooks generate theirs inline.
- One backend machine, as the in-memory stores need.
- The scripts in `userData/` reach the database only through Drizzle and the existing read services, so the self-check reads exactly what the screen reads.
- The export and import live in `src/scripts/`, never in `src/mcp/` or `src/routes/`, so no route or tool can reach them.
- An established tool over a homegrown one wherever there is one: Fly's own `mpg` commands, `fly secrets import`, Vercel's Git integration, Docker's layer cache action, flyctl's GitHub action. The one bespoke piece is the data move, a deliberate exception, because no general tool remaps shared rows by Fineli id and barcode.

### Rejected alternatives

| Alternative                                                      | Why it was rejected                                                                                                                                        |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unmanaged `fly postgres create` in `arn`, as the runbook says    | No longer in Fly's documentation, recorded as archived with no fixes in finanssi. Building the go-live on it buys a migration later                        |
| A Postgres from another provider in Stockholm                    | A second account and bill, a public database endpoint, and a password to keep. A few milliseconds are not worth it                                         |
| Managed Postgres Basic from day one                              | About 38 dollars more a month for backups and pooling one household does not need yet. A dashboard upgrade later                                           |
| `pg_dump` of his rows for the data move                          | Shared rows' ids differ between databases. A dump cannot remap Fineli foods, portions or Open Food Facts products, and would bring sessions and keys along |
| The data move through the REST API                               | Cannot keep ids or past entries' stored figures. Hundreds of requests against rate limits, and recipes and batches rebuilt by hand                         |
| The import run from his laptop through `fly mpg proxy`           | Needs the production password on his laptop. The ssh path keeps it on Fly and is the one the Fineli runbook already uses                                   |
| Merge into a live account with data                              | A collision rule for every unique constraint. An empty target and an "already imported" answer give the same safety for a one-household move               |
| A scheduled GitHub job that dumps the database                   | Puts his food log in GitHub's artifact storage, and a Fly token able to reach the database in CI. His own export on demand is enough for one household     |
| Open sign-up                                                     | Strangers' accounts, the shared Open Food Facts budget, and the licence question he deferred until the app opens to others                                 |
| A switch that closes sign-up                                     | Same size as the list, but each new household member needs a window when anyone can join                                                                   |
| Invitations                                                      | A table, routes, mail and a screen, for a household of two                                                                                                 |
| Hiding "Create an account" when sign-up is limited               | Hides it from the household member it is for. The refusal line is enough                                                                                   |
| Deploy the backend on every push, as finanssi does               | Deploys a commit CI may yet fail                                                                                                                           |
| Gate the web deploy on the backend's                             | A Vercel deploy hook and its token, and it does not help an installed app holding an old build for days. The compatibility rule is needed anyway           |
| Committing `.mcp.json` with the key from an environment variable | Every agent session that runs tests here would hold write access to his real data                                                                          |
| Accepting any `Origin` on `/mcp` now, for claude.ai              | Reopens browser access and DNS rebinding for a need nobody has seen. A configured list, if the first connection shows it is needed                         |

### Non-questions

- Settled by `CLAUDE.md`: Fly.io and Vercel, as in finanssi. No literal secrets. No inference, no chat.
- Settled by the owner: Google off for now. Artur creates the accounts, the apps and any domain himself from runbooks.
- Settled by the code: the refresh cookie is first-party on the web host. CORS names the web origin. The MCP endpoint takes a bearer key and no browser.
- Settled by Fly: Managed Postgres is not offered in `arn`.

## h) Open questions and risks

1. **Who may sign up.**
   > **Assumption:** the allow list, with his address. One-line flip if you disagree: set `SIGNUP_ALLOWED_EMAILS=*`.
2. **Hosts' names or a domain.**
   > **Assumption:** hosts' names. Flip: the go-live runbook gains a domain section, and four values change.
3. **Region and plan.**
   > **Assumption:** `fra`, Developer plan. Flip to Basic: one dashboard change.
4. **Assistant changes on.**
   > **Assumption:** on. Flip: leave `MCP_WRITES_ENABLED` unset.
5. **Reset mail for anyone but him.**
   > **Assumption:** test sender, his address only. Flip: verify a domain in Resend and set `EMAIL_FROM`.
6. **A cloud Claude Code session's access.**
   > **Assumption:** none in the repository. He adds a key to an environment himself if he wants one. Flip: nothing to build.
7. **Does Claude need Fly access to read logs?** "So I and Claude could operate it" is read as using the app through MCP. Deploys are automatic.
   > **Assumption:** no Fly token for Claude sessions. He pastes a log when one is needed. Flip: a read-only Fly token in a cloud environment's settings, if Fly offers one for logs (unverified).
8. **The requirement wordings** for FR-AUTH-08 and the data move line (section 1).
   > **Assumption:** built as proposed. The requirements stay as they are until he approves.
9. **The sign-up refusal's wording** (section d).
   > **Assumption:** as proposed, one catalog line each.

**Risks.**

> **Risk:** Managed Postgres lacks `fi-x-icu`. Mitigation: the first database step checks it before anything else is created around it. If it is missing, the go-live stops and the design comes back for a Postgres outside Fly.

> **Risk:** claude.ai's connector sends `Origin` and gets 403. Mitigation: the connect runbook names the log line, and the fix is a small, separate backend change. Claude Code and Claude Desktop work meanwhile.

> **Risk:** the image fails on Fly's builder after passing on GitHub's. Both build the same Dockerfile from the same context with BuildKit. Mitigation: the first deploy is at his keyboard with `fly logs`, and the image job's output narrows the cause.

> **Risk:** web and backend out of step for the minutes between their deploys, and for days on an installed app. Mitigation: the one-deploy compatibility rule in `CLAUDE.md`, checked by the reviewer.

> **Risk:** Developer plan maintenance "any time" drops connections. Mitigation: the pool's error listeners and `maxLifetimeSeconds`. A request in flight may fail once and the screen retries as it does offline.

> **Risk:** the 5 GB cap, once cover images are stored in Postgres. Mitigation: a line in the `TODO.md` image storage item, decided before the image slice.

> **Risk:** the deploy token runs out after a year and deploys turn red. Mitigation: a dated `TODO.md` line.

> **Risk:** concurrent work. `TODO.md`, `apps/web/messages/en.json`, `packages/types/src/errors.ts` and `.github/workflows/ci.yml` are edited by most branches. Each engineer re-reads before editing and rebases rather than refactoring across files.

## i) Docs

- New runbooks: `docs/setup/go-live.md`, `docs/setup/move-your-data.md`, `docs/setup/connect-an-assistant.md`, `docs/setup/continuous-delivery.md`, each from `docs/_templates/setup.md`.
- Rewritten runbooks: `docs/setup/fly-backend.md`, `docs/setup/vercel-web.md`, `docs/setup/resend-email.md`. Updated: `docs/setup/fineli-import.md` (the Fly checks).
- `docs/features/authentication.md`: a new `### Who may sign up` under In detail, the two codes under Errors, `SIGNUP_ALLOWED_EMAILS` under How it works, and beside the cascade rule a sentence that a new user-owned table is also listed as moved or staying in the data move. Re-stamp `apps/backend/src/mcp/appRules.ts` if a section names it.
- `docs/features/connected-ai.md`: under The endpoint, the live address and that it is public. Under The two switches, that production has writes on. Re-stamp.
- `docs/app/auth.md`: the sign-up page can refuse an address, linking `features/authentication.md#who-may-sign-up`.
- `docs/features.md`: the Authentication line adds "sign-up limited to the addresses the server lists".
- `docs/design/link-map.md`: rows for "who may sign up, the sign-up list" (`features/authentication.md#who-may-sign-up`), "going live" (`setup/go-live.md`, doc), "moving a person's data, export, import" (`setup/move-your-data.md`, doc), "deploys, continuous delivery, rollback" (`setup/continuous-delivery.md`, doc), "connecting an assistant" (`setup/connect-an-assistant.md`, doc).
- `apps/backend/README.md`: the two commands and the table guard. The deploy section points at the runbooks. `apps/web/README.md`: `vercel.json`.
- `CLAUDE.md`, under Pull requests: the one-deploy compatibility rule, in two sentences.
- `TODO.md`: delete the pool item, the `kill_timeout` item and the Activity sheets item. Reword "The app is not deployed, on purpose" to "Run the go-live runbook", for Artur. Reword "Whether to switch on assistant changes in production" to point at the go-live step, deleted once he has run it. Keep "Look one real barcode up after the first deploy", pointing at the go-live check. Add: the deploy token's expiry, the `Origin` question for claude.ai, claude.ai steps in Settings (0.13), and the 5 GB cap on the image storage item.

## j) Implementation plan

The orchestrator invokes each engineer. Each engineer invokes the validator. The validator invokes the ui-validator for a user-visible change and the reviewer otherwise, and the ui-validator invokes the reviewer. After the reviewer passes, the orchestrator invokes the documentation-specialist. A design review by the reviewer, at the orchestrator's call, comes before step 1. Every agent step is logged in `logs.txt`.

Slices B1, B2 and D can run in parallel. W waits for B1's error codes in `packages/types`.

### Slice B1: the sign-up list and the pool (`backend-engineer`)

Files: `lib/env.ts`, `lib/signUpList.ts`, `routes/auth.ts`, `lib/passport.ts`, `routes/authGoogle.ts`, `lib/errors.ts`, `packages/types/src/errors.ts`, `db/index.ts`, `.env.example` (an empty `SIGNUP_ALLOWED_EMAILS=` with its comment), tests beside each.

Tests: the env schema refuses production without the list and a malformed entry, and parses `*`, case and spaces. The register route: listed address 201, unlisted 403 `sign_up_closed` with no row written, an unlisted address that has an account also 403, `*` open, a mixed-case listed address 201. The Google create path refuses an unlisted new address and still signs in an existing one. Each refusal test fails on 2f52421.

### Slice B2: the data move (`backend-engineer`)

Files: `scripts/userData/{format,tables,export,import,check,cli,report}.ts`, `exportIndex.ts` and `importIndex.ts` entry points built to `dist/scripts/userData/export.js` and `import.js`, `package.json` scripts, `scripts/userData/__tests__/`.

Tests, on real Postgres (`*.db.test.ts`), two throwaway databases on one server:

- **The round trip.** Both databases migrated and given the same Fineli subset with different UUIDs. On the source, a user made through the write services with: two targets changes; an own food with a barcode and an own portion; an own portion on a Fineli food; a Fineli favourite; an Open Food Facts product with its lookup, kept only on the source; a saved meal, and one soft-deleted that a past entry uses; a recipe with a Fineli line by portion, a not-counted line and a tag; an archived recipe; a batch with a changed line; entries of all four kinds, planned and eaten, on three dates, one from the batch and one by portion; an estimate with a note. Export, write the file, read it back, import into an empty user who signed up on the target. Then for both users compare, through the read services the routes call: `GET /days` over the range, each day, the recipes list and each recipe, the saved meals, own foods, favourites, recent items and the targets list. Equal after mapping shared food ids, with own ids equal. The pinned invariant: **every day's eaten and planned totals are identical before and after.**
- Positions: the day's entry order and the recent items' order are identical.
- Second run: "Already imported", exit 0, row counts unchanged.
- Dry run: exit 0 and every table's count unchanged.
- A Fineli food missing on the target: exit 1, the food named, no row written. A Fineli food with a different value: the same.
- A target with a targets change of its own: exit 1, counts listed, nothing written.
- A file whose entry figures were altered: the self-check stops it, nothing written.
- A file from another migration level, and a file of another version: exit 1.
- The file holds no `passwordHash`, `tokenHash`, `keyHash`, `email` or `googleId` key anywhere, and no row of `refresh_tokens`, `assistant_connections`, `assistant_changes` or `removed_entries`.
- The table guard: moved and staying tables together equal `SEEDED_TABLES`.

### Slice D: delivery (`backend-engineer`)

Files: `apps/backend/fly.toml`, `.github/workflows/ci.yml`, `.github/workflows/deploy-backend.yml`, `scripts/image-smoke.sh`, `turbo.json`, and the Dockerfile only if the image job finds a fault. Proof: the pull request's own `image` job is green, with each check of D.3 in its log. The deploy workflow's `if:` keeps it from running until `DEPLOY_BACKEND` is set, which the validator reads from the file. The engineer writes the job so a failure prints the container's log.

### Slice W: web (`frontend-engineer`)

Files: `ConnectedAiSection.tsx` and its test, `apps/web/messages/en.json`, `apps/web/vercel.json`. User-visible: the refusal line on the sign-up page and the Activity sheet. The ui-validator checks, at 390 and 1280 wide, in both themes: a refused sign-up shows its line under the form; with `MCP_WRITES_ENABLED=true` locally, open Connect an assistant, close it, open Activity, and one sheet opens and closes with Close, Escape and a press outside.

### Slice Docs (`documentation-specialist`, after the reviewer passes)

Section i, in full, with `pnpm docs:check` clean on every doc changed. The runbooks' commands are checked against the pages cited in this design, and anything a runbook could not verify says so in plain words.

### What is proven before Artur does anything, and what only he can finish

Proven here: the image builds, migrates with Fly's release command, boots in production mode, refuses an unlisted sign-up, answers MCP's refusals, runs the Fineli import and the data export from the built files, and has a working ICU. The data move round-trips a full account with identical figures. The web builds with the command Vercel will run. Every unit and database test passes.

Only at his keyboard: the Fly and Vercel accounts, the database's ICU and extension checks, the first deploy, the Resend key, the Fineli import on Fly, his real data's import, the phone install, the claude.ai connection, and the deploy token.

| Step | Agent                    | Invoked by                               | Work                        | Exit check                                       |
| ---- | ------------------------ | ---------------------------------------- | --------------------------- | ------------------------------------------------ |
| 1    | backend-engineer         | orchestrator                             | B1                          | the refusal tests fail on 2f52421 and pass after |
| 2    | backend-engineer         | orchestrator                             | B2                          | the round trip and every stop case green         |
| 3    | backend-engineer         | orchestrator                             | D                           | the pull request's `image` job green             |
| 4    | frontend-engineer        | orchestrator                             | W                           | the sheet test fails on 2f52421 and passes after |
| 5    | validator                | each engineer                            | against sections 1, A and j | pass, or at most 2 fix cycles then escalate      |
| 6    | ui-validator             | validator, for W                         | the two states above        | both widths, both themes                         |
| 7    | reviewer                 | ui-validator, or validator for B1, B2, D | diff review, docs included  | no open critical or major findings               |
| 8    | documentation-specialist | orchestrator                             | section i                   | `pnpm docs:check` reports zero findings          |

## Resolved defaults (orchestrator's brief and this design, 2026-11-30, owner may veto)

- Sign-up: an allow list, required in production. Veto: `*`, or the closing switch (one file).
- Hosts' names, no domain. Veto: a domain section in the go-live runbook.
- Fly `fra` and Vercel `fra1`. Veto: `ams`, which leaves the relay in another country.
- Managed Postgres Developer, Postgres 16. Veto: Basic, a dashboard change.
- Assistant changes on in production. Veto: leave the secret unset.
- Resend test sender on his address. Veto: verify a domain.
- Backups: Fly's daily one plus his own export. Veto: Basic plan.
- Data move: whole account into an empty live account, own ids kept, shared rows matched, a self-check, strict Fineli equality. Veto: merge, days of work.
- Deploys: web by Vercel's Git integration, backend after green CI on `master`, the compatibility rule in `CLAUDE.md`. Veto: gate the web on the backend.
- No assistant key in the repository. Veto: none to build.
- The Activity sheet fix and the pool's connection lifetime ride in this change. Veto: separate pull requests.
- claude.ai steps in Settings, and a reload prompt for an old installed app: filed separately, not built.
- The sign-up refusal's wording as in section d. Veto: one catalog line each.
- The deploy token lasts a year. Veto: shorter, and renew more often.
