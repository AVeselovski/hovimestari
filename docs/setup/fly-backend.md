# Fly backend

This runbook puts the backend on Fly.io: one app, `$APP`, on one `shared-cpu-1x` machine with 512 MB in Frankfurt, and a Managed Postgres database on the Developer plan in the same region. It has three parts, which [the go-live runbook](go-live.md) runs as its steps 3, 5, 7 and 8, then the tasks of every day after: logs, a database prompt, secrets, setting a password, backups and restores. The end state is `https://$APP.fly.dev/health` answering `{"status":"ok","db":"ok"}`.

The backend runs on exactly one machine. The one-time codes that finish Google sign-in and the rate limiters' budgets live in process memory, so a second machine would fail codes minted on the other and split the budgets.

## Steps

The commands read `REPO`, `APP`, `REGION`, `CLUSTER`, `DB_USER`, `DB_NAME`, `YOU`, `TESTER` and `WEB_ORIGIN` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

`fly` and `flyctl` are the same program. Every command below works with either name.

### Before you start

1. Make a Fly account at `https://fly.io/app/sign-up` and add a payment card under **Billing**. The runbooks are written for an account on Pay As You Go, Fly's billing for an account with a card. Fly's Free plan is a billing plan for the whole account, and these runbooks do not use it.
2. Install `flyctl` and sign in. The browser opens for the sign-in.

   ```bash
   brew install flyctl
   fly version
   fly auth login
   fly auth whoami
   ```

   `fly version` must print `v0.5.15` or later, the first version that creates a database on the Developer plan. On an older one, run `brew upgrade flyctl`. The automatic deploys use 0.5.19, and any later version works here too.

   `fly auth login` waits while you approve the sign-in in the browser. If the command stops before you approve it, finish the sign-in with `fly auth login --code` and the one-time code the approval page shows. `fly auth whoami` prints your Fly account's address.

3. Install the Postgres client. `fly mpg connect` runs `psql` from your path, and the copy of your data needs a recent one. `brew upgrade` brings an older install up to date.

   ```bash
   brew install libpq
   brew upgrade libpq
   echo 'export PATH="$(brew --prefix libpq)/bin:$PATH"' >> ~/.zshrc
   ```

   Open a new terminal, load the file and go to your clone again, as at the top, and check:

   ```bash
   psql --version
   ```

   It must print `psql (PostgreSQL)` and a version of 17.6 or later, which libpq installs. An older `psql` cannot read the first line of a recent dump, and the copy fails with `invalid command \restrict`.

   `fly mpg connect` runs the first `psql` on the path of the shell it runs in. A shell that does not read `~/.zshrc`, such as a script or an assistant running commands for you, can still find an older Homebrew `psql` first, such as the one from `postgresql@14`. So check `psql --version` in the same shell that runs the copy. If it shows an older version there, put libpq first on that shell's path and check again:

   ```bash
   export PATH="$(brew --prefix libpq)/bin:$PATH"
   psql --version
   ```

### Part 1: the app

```bash
fly apps create "$APP" --org personal
fly apps list
```

The list shows `$APP` with the status `pending`. Nothing runs yet and nothing is billed for it.

If Fly answers that the name is taken, choose another, such as `hovimestari-api-` and a word of your own. Put it in the file as `APP` with `nano ~/hovimestari-go-live.env`, load the file again and run both commands again. Then ask Claude to change the `app` line in `apps/backend/fly.toml` to the new name, in a pull request. Merge it before the first deploy, because the deploy reads the name from that file.

### Part 2: the database

1. Create the database. Postgres 16 matches your laptop's, so the copy of your data restores into the same version. It takes a few minutes and waits until the database is ready.

   ```bash
   fly mpg create --name hovimestari-db --plan dev-256 --region "$REGION" --pg-major-version 16 --org personal
   ```

   It prints the plan it chose, `Selected Plan: Developer`, and the organization by its slug, the short name Fly gave your personal organization, in place of the word `personal`. It ends by printing the database's connection string, password included. Clear the terminal with **Cmd+K**. Never copy that line anywhere.

   `dev-256` is the Developer plan, Fly's smallest database plan, at 4 dollars a month. It is a choice for this one database, made by this command, and every account on Pay As You Go can pick it. The dashboard offers the same plan under **Developer** when a Managed Postgres database is created there. If Fly turns the plan down, stop and tell Claude. The next plan up, Basic, costs about 38 dollars a month.

2. Find the database's id:

   ```bash
   fly mpg list --org personal
   ```

   One row names `hovimestari-db` with its id, region `fra`, the status `ready` and the plan `dev-256`. Other databases in the organization have rows of their own. Put its id in the file as `CLUSTER` with `nano ~/hovimestari-go-live.env`, and load the file again.

3. Confirm the role and the database the app will use. In the Fly dashboard, open **Managed Postgres**, then `hovimestari-db`, then its **Connect** tab. The connection URL there reads `postgresql://fly-user:` then the password, then `@direct.` and a host, then `/fly-db`. If the name after `postgresql://` or the name after the last `/` differs, put the dashboard's names in the file as `DB_USER` and `DB_NAME`, and load it again. Copy nothing else from that page.

4. Run the checks. They read the version of your `psql`, then the database's version, encoding, collation, extensions and privileges, as the role the app will use, and change nothing.

   ```bash
   fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/checks.sql
   ```

   A database that has had no connection for 15 minutes pauses. The first command after that waits 15 to 25 seconds while it wakes.

   It worked when the output reads like this. `<your psql's version>` stands for the version `psql --version` prints, 17.6 or later. `16.x` stands for the database's exact version, which starts `16.`. Your role and owner may have other names:

   ```text
   OK    psql version: <your psql's version>
   OK    server version: 16.x
   OK    server encoding: UTF8
   OK    collation fi-x-icu: present
   OK    extension pg_trgm: available, trusted
   OK    extension unaccent: available, trusted
   OK    create in database fly-db as fly-user (acting as schema_admin): allowed
   OK    create in schema public as fly-user (acting as schema_admin): allowed
   OK    extensions pg_trgm and unaccent (not yet installed): not installed
   OK    schema drizzle (absent): absent
   OK    objects of its own in schema public (0): 0
   INFO  other extensions present: pg_stat_monitor, pgaudit, plpgsql
   INFO  owner of database fly-db: <a role name>
   All checks read OK. The database is ready for the restore.
   ```

   The first line names the `psql` that `fly mpg connect` ran, which is the one the copy of your data uses when it runs in the same terminal. Fly signs `fly-user` in and then acts as the role `schema_admin`, so everything the copy creates belongs to `schema_admin`. That is expected. The two `INFO` lines are for the record. Fly keeps its own extensions in every database, and the restore leaves them alone.

   **If the first line reads `STOP  psql version:`**, the `psql` is too old to read your data's dump, and no other check runs. The next line says what to do: put the `psql` from Homebrew's `libpq` first on your path, as step 3 of [before you start](#before-you-start) does, and check it with `psql --version`. Then run the checks again in that terminal.

   **If any other line starts `STOP`, stop and tell Claude**, with the whole output. The output then ends with an `ERROR` line, "A check above reads STOP. Do not restore until it reads OK.", and a `CONTEXT` line after it. A missing `fi-x-icu` means food search cannot run on this database. A `refused` privilege may be fixable in the dashboard. Nothing has been written, so stopping costs nothing.

### Part 3: the secrets and the first deploy

You need `CLUSTER` and `WEB_ORIGIN` in the file, `BFF_SECRET` from [the Vercel runbook](vercel-web.md) in your password manager, and your data copied in and cleaned up, as [moving your data](move-your-data.md) says.

The server reads seven values it cannot start without in production, and one switch you chose. All eight are Fly secrets, so they stay out of the repository:

| Name                    | What it is                                           | A secret | Where it comes from         |
| ----------------------- | ---------------------------------------------------- | -------- | --------------------------- |
| `DATABASE_URL`          | the database's address, with its password            | yes      | `fly mpg attach`, in step 1 |
| `JWT_ACCESS_SECRET`     | signs sign-in tokens                                 | yes      | generated in step 3         |
| `JWT_REFRESH_SECRET`    | signs the tokens that keep you signed in             | yes      | generated in step 3         |
| `BFF_SECRET`            | the secret the web app presents to the server        | yes      | your password manager       |
| `CORS_ORIGIN`           | the one web address the server answers browsers from | no       | `WEB_ORIGIN`                |
| `FRONTEND_URL`          | the web app's address, where Google sign-in returns  | no       | `WEB_ORIGIN`                |
| `SIGNUP_ALLOWED_EMAILS` | the addresses that may sign up                       | no       | `YOU` and `TESTER`          |
| `MCP_WRITES_ENABLED`    | lets assistant keys make changes, your choice        | no       | `true`                      |

`apps/backend/fly.toml` sets the rest in its `[env]` block, in the repository: `NODE_ENV`, `PORT`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` and `DB_POOL_MAX`. Everything else the server reads is optional and stays unset: `MCP_ENABLED` is on by default, the Google values wait for [switching Google on](#switching-google-on), and `BFF_SECRET_PREVIOUS` is set only during [a rotation](#rotating-bff_secret). `RESEND_API_KEY` and `EMAIL_FROM` stay unset, so the server sends no mail and has no password reset by mail. Mail needs both set together, as [the Resend runbook](resend-email.md) says.

1. Connect the database to the app. This sets the app's `DATABASE_URL` secret to the role and the database that own your copied data.

   ```bash
   fly mpg attach "$CLUSTER" -a "$APP" --username "$DB_USER" --database "$DB_NAME"
   ```

   It prints the connection string with its password. Clear the terminal with **Cmd+K**. If it answers that the app already has a `DATABASE_URL`, an earlier try set it: run `fly secrets unset DATABASE_URL --stage -a "$APP"` and attach again.

2. Read the shared secret from your password manager into the shell. The `read` waits for a paste and shows nothing. Paste, then press Enter.

   ```bash
   read -rs BFF_SECRET
   echo "${#BFF_SECRET}"
   ```

   The last line prints the length, never the value. It must be `64`. A `0` means the paste did not land: run the `read` again.

3. Set the secrets. The two JWT secrets are generated here and never seen. `--stage` stores each secret for the first deploy, since no machine runs yet.

   ```bash
   {
     printf 'JWT_ACCESS_SECRET=%s\n' "$(openssl rand -hex 32)"
     printf 'JWT_REFRESH_SECRET=%s\n' "$(openssl rand -hex 32)"
     printf 'BFF_SECRET=%s\n' "$BFF_SECRET"
   } | fly secrets import --stage -a "$APP"
   unset BFF_SECRET
   fly secrets set --stage -a "$APP" \
     CORS_ORIGIN="$WEB_ORIGIN" \
     FRONTEND_URL="$WEB_ORIGIN" \
     SIGNUP_ALLOWED_EMAILS="$YOU,$TESTER" \
     MCP_WRITES_ENABLED=true
   fly secrets list -a "$APP"
   ```

   The list names exactly the eight of the table: `BFF_SECRET`, `CORS_ORIGIN`, `DATABASE_URL`, `FRONTEND_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MCP_WRITES_ENABLED` and `SIGNUP_ALLOWED_EMAILS`. It shows a digest for each, never a value. Until the first deploy, each one reads `Staged`. A missing name means its command above did not run: run that command again.

4. Deploy, from your clone on an up-to-date `master`. The image copies workspace siblings such as `packages/types`, so the deploy runs from the repository's root.

   ```bash
   cd "$REPO"
   git switch master
   git pull
   git status --short
   fly deploy --remote-only --ha=false --config apps/backend/fly.toml
   ```

   `git status --short` prints nothing on a clean clone. Fly builds the image on its own builder, which takes a few minutes. Then it runs the release command on a temporary machine, which finds every database change already applied after the copy and changes nothing, and starts one machine. `--ha=false` keeps the first deploy to one machine. Later deploys keep the count. It worked when the output says the release command `completed successfully`, and the command ends without an error and names the app's address, `https://$APP.fly.dev/`.

5. Check it, as [Check it works](#check-it-works) says.

### If the first deploy fails

The deploy stops and prints the cause. Nothing serves until a deploy succeeds, so nothing is lost.

- **The build fails.** The output ends in a Docker build error. Send Claude the last 40 lines. The `image` check on every pull request builds the same file, so this is rare.
- **The release command fails.** The output says the release command failed and shows its last log lines. It changed nothing in the database, and your copied data is as the clean-up left it. After the copy it has nothing to apply, so a failure means it could not reach the database or could not read its table of changes. First check that `fly secrets list -a "$APP"` names `DATABASE_URL`. If it does not, run step 1, then the deploy again. If it does, send Claude the output's last 40 lines.
- **The machine does not start, or fails its checks.** Read the server's own log:

  ```bash
  fly logs -a "$APP" --no-tail
  ```

  A missing or malformed secret stops the server before it listens, and the log names it, such as `SIGNUP_ALLOWED_EMAILS is required in production.` or `SIGNUP_ALLOWED_EMAILS entry 2 of 2 is not an email address.` Set that secret again as [the next section](#if-the-machine-will-not-boot-after-a-secrets-change) says, then run the deploy again. Each health check failing once at boot is normal, as [reading the logs](#reading-the-logs) says.

### If the machine will not boot after a secrets change

Setting a secret restarts the machine. A value the server refuses stops it at start, and the app is down until the value is right. The log names the secret:

```bash
fly logs -a "$APP" --no-tail
```

For the sign-up list the log says either `SIGNUP_ALLOWED_EMAILS entry 2 of 2 is not an email address.`, with the position of the entry and never the address, or `SIGNUP_ALLOWED_EMAILS is either * alone, for anyone, or a list of addresses.` An empty list says `SIGNUP_ALLOWED_EMAILS is required in production.` Set it again with a good value. The machine restarts with it:

```bash
fly secrets set -a "$APP" SIGNUP_ALLOWED_EMAILS="$YOU,$TESTER"
```

Any other secret works the same way. `fly status -a "$APP"` then shows the machine `started`, and `/health` answers again.

### If sign-up is refused for your own address

The sign-up page answers "This address cannot sign up here." when the list holds a well-formed address that is not the one you typed. The server starts with such a list, so only sign-up shows it. Signing in never reads the list, so an account that exists keeps working. Set the list again:

```bash
fly secrets set -a "$APP" SIGNUP_ALLOWED_EMAILS="$YOU,$TESTER"
fly logs -a "$APP" --no-tail | grep 'sign-up:'
```

The last line reads `sign-up: 2 addresses listed` once the machine has restarted. The log gives the count and never the address.

### Letting someone else sign up

Add the person's address to the two listed, separated by a comma, **just before they sign up**. Sign-up sends no mail to confirm an address. Anyone who guessed a listed address that has no account yet could make that account first, so an address waits on the list for as short a time as you can make it.

```bash
fly secrets set -a "$APP" SIGNUP_ALLOWED_EMAILS="$YOU,$TESTER,someone@example.com"
fly logs -a "$APP" --no-tail | grep 'sign-up:'
```

The machine restarts, and the log line reads `sign-up: 3 addresses listed`. Their account then works whatever the list says later. `SIGNUP_ALLOWED_EMAILS='*'` lets anyone sign up. The live app sends no mail, so a password they forget is [set by hand](#set-a-password-by-hand), as yours is.

### Reading the logs

```bash
fly logs -a "$APP"
```

It streams until you press Ctrl+C. `--no-tail` prints what Fly has kept and stops. Each request is one line, such as `[req] POST /mcp 200 14ms`. No line holds a password, a key or a token.

Fly writes lines of its own into the same log. Two of them come with every start of a machine and are normal:

- Each of the two health checks fails once, a few seconds before the server's first lines: `Health check 'servicecheck-00-http-3000' on port 3000 has failed`, and the same for `'db'`. Both pass from then on, and `fly status` counts them as passing.
- A `WARN` that says `could not enable checksum offload` and ends in `EOPNOTSUPP`.

### A database prompt

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME"
```

It opens `psql` on the live database, as the app's own role. Quit with `\q`. Everything you type there changes live data at once, so take [a backup](#backing-up-to-your-laptop) before anything that writes.

### A shell on the machine

```bash
fly ssh console -a "$APP"
```

It opens a shell in the running server, where the built app lives under `/app`. [The Fineli import runbook](fineli-import.md) uses it to import a new Fineli release, and [setting a password by hand](#set-a-password-by-hand) runs one command there.

### Set a password by hand

The live app sends no reset mail. A person who forgets a password gets a new one from this command, which runs on the server in a terminal. Put the account's address in place of `you@example.com`:

```bash
fly ssh console -a "$APP" --pty -C "node /app/apps/backend/dist/scripts/setPassword/index.js you@example.com"
```

It asks `New password: `, then `Type it again: `, and shows nothing as you type. The password follows the sign-up rules: at least 8 characters, and at most 72 bytes. On success it prints:

```text
Set the password of you@example.com. Every session and assistant connection has ended, so sign in again with the new password.
```

The account's every session has ended, so every device signs in again with the new password. Every assistant key of the account is revoked, so make a new key and connect each assistant again, as [connecting an assistant](connect-an-assistant.md) says.

Every refusal is one sentence that ends "Nothing changed.", and the password stays as it was:

- `Run this in a terminal, so the password is typed and never piped. Nothing changed.` The command ran without `--pty`. Run it as above.
- `No account has the address x@example.com. Nothing changed.` No account has that address. Check it for a typing error.
- `The two passwords differ. Nothing changed.` Run the command again.
- `The password must be at least 8 characters. Nothing changed.` Run it again with a longer password.
- `x is not an email address. Nothing changed.` The address has a typing error.

Ctrl+C at either question ends the command with "Nothing changed." too.

### Changing a secret

`fly secrets set -a "$APP" NAME=value` sets a value that is not secret, such as `SIGNUP_ALLOWED_EMAILS`. A secret value is read silently and imported, so it never shows on screen or in the shell's history:

```bash
read -rs VALUE
printf 'NAME=%s\n' "$VALUE" | fly secrets import -a "$APP"
unset VALUE
```

Replace `NAME` with the secret's name. Each change restarts the machine, which is what applies it. `fly secrets unset -a "$APP" NAME` removes one.

Assistant changes are on with `MCP_WRITES_ENABLED=true`. `fly secrets unset -a "$APP" MCP_WRITES_ENABLED` switches them off at once: keys made to write then only read, and their record stays readable. `fly secrets set -a "$APP" MCP_ENABLED=false` switches connected AI off altogether, and no key works until it is unset again.

New JWT secrets sign everyone out, which is all a rotation of them costs. This sets both and restarts the machine:

```bash
{
  printf 'JWT_ACCESS_SECRET=%s\n' "$(openssl rand -hex 32)"
  printf 'JWT_REFRESH_SECRET=%s\n' "$(openssl rand -hex 32)"
} | fly secrets import -a "$APP"
```

### Rotating BFF_SECRET

Fly and Vercel cannot change the value at the same moment, so the backend accepts the old one beside the new one for the switch:

1. Make the new value and save it in your password manager at once, beside the old one:

   ```bash
   openssl rand -hex 32 | pbcopy
   ```

   Once the entry is saved, clear the clipboard with `pbcopy < /dev/null`.

2. On Fly, set the new value as `BFF_SECRET` and the old one as `BFF_SECRET_PREVIOUS`. Paste the old value at the first `read` and the new one at the second.

   ```bash
   read -rs OLD
   read -rs NEW
   printf 'BFF_SECRET=%s\nBFF_SECRET_PREVIOUS=%s\n' "$NEW" "$OLD" | fly secrets import -a "$APP"
   unset OLD NEW
   ```

3. On Vercel, set the new value and redeploy, as [the Vercel runbook](vercel-web.md#rotating-bff_secret) says.
4. On Fly, remove the old one:

   ```bash
   fly secrets unset -a "$APP" BFF_SECRET_PREVIOUS
   ```

A lost `BFF_SECRET` is replaced the same way, with `BFF_SECRET_PREVIOUS` left out. Sign-in fails on the web app from the moment Fly has the new value until Vercel's redeploy is live.

### Backing up to your laptop

The Developer plan keeps one daily backup for one day. Your own copy keeps what you cannot lose. It needs a Postgres 16 `pg_dump` on your Mac, which this installs beside the client from [before you start](#before-you-start) without changing which `psql` runs:

```bash
brew install postgresql@16
```

In one terminal, open a tunnel to the database and leave it running:

```bash
source ~/hovimestari-go-live.env
fly mpg proxy "$CLUSTER"
```

It listens on port `16380` of your Mac. In a second terminal, dump the database through it. `pg_dump` asks for the password. Copy it from the dashboard's **Connect** tab, the part of the URL between `fly-user:` and `@`, and paste it at the prompt, where it does not show. Then clear the clipboard with `pbcopy < /dev/null`.

```bash
source ~/hovimestari-go-live.env
mkdir -p -m 700 ~/hovimestari-backups
"$(brew --prefix postgresql@16)/bin/pg_dump" \
  --host=127.0.0.1 --port=16380 --username="$DB_USER" --dbname="$DB_NAME" --password \
  --format=plain --no-owner --no-privileges --no-comments --encoding=UTF8 \
  --file="$HOME/hovimestari-backups/hovimestari-$(date +%F).sql"
grep -c 'PostgreSQL database dump complete' ~/hovimestari-backups/hovimestari-$(date +%F).sql
```

The last command prints `1`. A `0` means the dump stopped part way: run it again. Then stop the tunnel with Ctrl+C in the first terminal.

The file holds every account's password hash and every food log on the live app. Keep it in that folder, which only your user can read, and never commit, upload or attach it anywhere. A backup restores into an empty database exactly as your laptop's copy did. Restoring one over the live app is destructive: it replaces everything on the live app with the backup, and anything since the backup is lost. Nobody has run this path yet. To do it:

1. Take a fresh backup first, as above, and keep it beside the one you restore.
2. In the terminal that will restore, check that `psql --version` prints 17.6 or later, as [before you start](#before-you-start) says. An older `psql` fails the restore after the next step has emptied the live database.
3. [Start over](move-your-data.md#start-over), which empties the live database.
4. Restore the file as [step 5 of moving your data](move-your-data.md#5-restore-into-the-live-database) does, with this file in place of the dump.
5. Skip the clean-up of step 6. The backup is already clean, and the clean-up would delete every other account in it and every assistant key.
6. Restart the server with `fly apps restart "$APP"`.

### Restoring Fly's own backup

Fly's backup restores into a new database beside the old one, which stays as it is:

```bash
fly mpg backup list "$CLUSTER" --all
fly mpg restore "$CLUSTER" --backup-id <the id from the list> --name hovimestari-db-restored
fly mpg list --org personal
```

The restore prints the new database's id and builds it in the background. Wait until `fly mpg list` shows it ready. Check its role and database names on its **Connect** tab, as in part 2. Then point the app at it:

```bash
export NEW_CLUSTER=<the new id>
fly secrets unset DATABASE_URL --stage -a "$APP"
fly mpg attach "$NEW_CLUSTER" -a "$APP" --username "$DB_USER" --database "$DB_NAME"
fly apps restart "$APP"
```

Clear the terminal with **Cmd+K** after the attach. Put the new id in the file as `CLUSTER` with `nano ~/hovimestari-go-live.env`, and load it again. Once the app serves from it, delete the old database in the dashboard, because each one is billed.

### Switching Google on

Google needs the client from [the Google sign-in runbook](google-sign-in.md), with these two redirect addresses in the console:

```text
https://<APP>.fly.dev/api/v1/auth/google/callback
https://<APP>.fly.dev/api/v1/auth/link/google/callback
```

Then set all four values. Paste the client secret at the `read`:

```bash
read -rs GOOGLE_CLIENT_SECRET
printf 'GOOGLE_CLIENT_SECRET=%s\n' "$GOOGLE_CLIENT_SECRET" | fly secrets import --stage -a "$APP"
unset GOOGLE_CLIENT_SECRET
fly secrets set -a "$APP" \
  GOOGLE_CLIENT_ID=<the client ID from the console> \
  GOOGLE_CALLBACK_URL="https://$APP.fly.dev/api/v1/auth/google/callback" \
  GOOGLE_LINK_CALLBACK_URL="https://$APP.fly.dev/api/v1/auth/link/google/callback"
```

The server refuses to start with some of the four set and others missing. A first Google sign-in passes [the sign-up list](../features/authentication.md#who-may-sign-up) as a password sign-up does.

## Check it works

```bash
curl -s "https://$APP.fly.dev/health"; echo
curl -s "https://$APP.fly.dev/api/v1/auth/providers"; echo
fly logs -a "$APP" --no-tail | grep -E 'sign-up:|password reset mail:'
fly status -a "$APP"
```

The first command answers `{"status":"ok","db":"ok"}`, the second `{"google":false,"passwordReset":false}`, and the third shows `sign-up: 2 addresses listed` and `password reset mail: off` at the ends of its lines. `fly status` lists exactly one machine, in `fra`, with the state `started` and both health checks passing. After the first deploy, the release command has applied nothing to your copied data. The table of applied database changes holds as many rows as your laptop's, the `migrations applied` line that step 2 of [moving your data](move-your-data.md) saved:

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -c 'SELECT count(*) FROM drizzle.__drizzle_migrations'
grep '^migrations applied:' ~/counts-local.txt
```

The two show the same number. A live number that is higher means `master` gained a database change after you dumped, and the release command has applied it to your data, which is right. A lower one is wrong: tell Claude, with both lines.

## Before production

- Keep one machine. Before a second one, the one-time codes and the rate limiters need a shared store.
- Take [a backup](#backing-up-to-your-laptop) before any change you type at a database prompt.
- The app and the database are billed until they are deleted. Deleting the database deletes every account on it.
- Fly's outbound address may be shared with other apps, so Open Food Facts may count their calls against the app's budget. A static outbound address is about 3.60 dollars a month and is not bought.

Checked on 2026-11-30 against Fly's references for `fly mpg create`, `mpg list`, `mpg connect`, `mpg attach`, `mpg proxy`, `mpg backup list`, `mpg restore`, `secrets import`, `deploy` and `logs`, and its pages on Managed Postgres's Developer plan, extensions, client configuration, importing data and secrets. Fly's reference for `fly auth login` and its page on the Developer plan were read again on 2026-12-02.
