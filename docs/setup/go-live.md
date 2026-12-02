# Go live

This runbook takes Hovimestari live, start to finish: the server and its database on Fly.io in Frankfurt, the web app on Vercel, your laptop's data copied into the live database, the app on your iPhone and Claude connected to it. Artur runs it by hand, in about two and a quarter hours. Keep this page open. Each step says what it does, links the runbook that holds its commands, and says how you know it worked before you go on.

Nothing here can harm your laptop's database, which is only read. The live database is empty until step 6, and a failed copy leaves it empty again. The first time anything serves real traffic is step 8.

## Steps

### Your choices, once

Every command in these runbooks reads its values from one file, so you type each choice once. Make the file now:

```bash
cat > ~/hovimestari-go-live.env <<'EOF'
export REPO="$HOME/code/hovimestari"              # your clone of the repository
export APP=hovimestari-backend                    # the Fly app, and so https://$APP.fly.dev
export REGION=fra                                 # Frankfurt
export YOU=you@example.com                        # the address you will sign in with live
export TESTER=tester@example.com                  # the test user's address, which signs up on the live app
export LOCAL=test@example.com                     # your account's address in the app on your laptop
export WEB_ORIGIN=https://hovimestari.vercel.app  # the web app's address. Step 4 confirms it
export CLUSTER=                                   # the database's id. Step 5 fills it in
export DB_USER=fly-user                           # the database role. Step 5 confirms it
export DB_NAME=fly-db                             # the database. Step 5 confirms it
EOF
nano ~/hovimestari-go-live.env
```

The last command opens the file in the terminal. Change four values after the `=`: `REPO` to the folder of your clone, `YOU` to the address you will sign in with on the live app, `TESTER` to the test user's address, and `LOCAL` to your account's address in the app on your laptop. Leave the rest. Save with **Ctrl+O** and Enter, and leave with **Ctrl+X**. Use the same command whenever a later step changes a value.

The file holds no secret. Load it, then check:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
echo "$APP $YOU $TESTER $LOCAL $WEB_ORIGIN"
```

The last line shows your values. If `cd` answers "No such file or directory", `REPO` is not your clone's folder. **Every runbook starts with the same two lines, `source ~/hovimestari-go-live.env` and `cd "$REPO"`. Run them in every new terminal, and again after you change the file.**

`YOU` and `LOCAL` may be the same address. When they differ, the copy changes your account's address from `LOCAL` to `YOU` on the live app. The app has no screen for changing an address. If `LOCAL` is the test user's address, the copy makes that account yours, and the test user then signs up afresh with `TESTER`.

You also need a password manager open, for two values that are shown once: the secret the web app and the server share, and your assistant key.

Your Fly account stays on Pay As You Go. Leave its billing plan as it is. The database's own plan is chosen in step 5, by the command that creates it, and is the Developer plan at 4 dollars a month. If `fly mpg create` in step 5 turns it down, stop there and tell Claude before you pick another plan, because the next one up costs about ten times as much a month. Nothing is lost by stopping there.

### 1. Read your choices

Five minutes. These are the choices the runbooks are written for. Each can change later:

- Sign-up is limited to two addresses, `YOU` and `TESTER`. You never sign up yourself, because your account arrives with your data. The test user signs up on the live app once it is live, as anyone on the list does.
- The hosts' own names, `hovimestari.vercel.app` and `hovimestari-backend.fly.dev`. No domain to buy.
- Frankfurt, one small server machine and the smallest Managed Postgres plan, the Developer plan. About 4.30 dollars a month for the server and 4 dollars for the database, about 8.30 dollars a month in all. Pay As You Go bills it from the first cent, on top of what the account already runs.
- Assistant changes switched on, so Claude can log and plan for you.
- No mail. The sign-in page shows no "Forgot your password?", and a forgotten password is set again on the server, as [set a password by hand](fly-backend.md#set-a-password-by-hand) says. [The Resend runbook](resend-email.md) switches mail on later, once you have a domain of your own.
- Fly's daily backup, plus a copy of the live database to your laptop whenever you want one.
- No assistant key is ever committed to the repository.

### 2. Get your Mac ready

Fifteen minutes. [Fly backend: before you start](fly-backend.md#before-you-start) installs `flyctl` and the Postgres client and signs you in to Fly. Then bring your clone and your laptop's database up to date, as [step 1 of moving your data](move-your-data.md#1-bring-your-laptops-database-up-to-master) says. Docker Desktop must be running, and `node` and `pnpm` must answer `--version`.

It worked when `fly version` prints 0.5.15 or later, `fly auth whoami` prints your Fly account's address, `psql --version` prints 17.6 or later, `git status --short` prints nothing, and the migrate command ends with no error. Check `psql --version` in the same shell that runs the later steps, as [the Fly runbook](fly-backend.md#before-you-start) says.

### 3. Create the server app on Fly

Five minutes. [Part 1 of the Fly runbook](fly-backend.md#part-1-the-app) creates the app. This claims its name before anything depends on it.

It worked when `fly apps list` lists `$APP`. If Fly says the name is taken, pick another, put it in the file as `APP`, and ask Claude to change the `app` line in `apps/backend/fly.toml` in a pull request. That pull request is merged before step 8.

### 4. Make the shared secret and put the web app on Vercel

Fifteen minutes. [The Vercel runbook](vercel-web.md) generates the secret the web app and the server share, which you save in your password manager at once, then creates the Vercel project with its three values and deploys it. It ends with the address Vercel gave the web app.

It worked when the address opens the sign-in page. Put the address in the file as `WEB_ORIGIN`, without a slash at the end, and load the file again. Signing in fails until step 8, with "Hovimestari cannot be reached right now. Try again in a moment." or "Something went wrong. Try again.". That is expected. Until step 8 the page may also offer "Forgot your password?", which goes once the server answers. The build log's warnings are normal, as [step 6 of the Vercel runbook](vercel-web.md#6-check-the-node-version-and-the-build-log) says.

### 5. Create the database and check it

Ten minutes. [Part 2 of the Fly runbook](fly-backend.md#part-2-the-database) creates the database in Frankfurt, has you put its id in the file as `CLUSTER`, and runs one file of checks that only the live database can answer.

It worked when the checks end with "All checks read OK. The database is ready for the restore.". A first line of `STOP  psql version:` means your `psql` is too old. Fix it as [the Fly runbook](fly-backend.md#before-you-start) says, then run the checks again. **If any other line reads `STOP`, stop here and tell Claude**, with the whole output. Nothing has been copied yet, so nothing is lost.

### 6. Copy your laptop's data into it

Twenty minutes. [Moving your data](move-your-data.md) counts what your laptop holds, dumps your laptop's database to a file, restores it into the live database in one transaction, cleans out what must not go live, and counts again.

It worked when the clean-up prints your live address with `has_password` `t` and `accounts` `1`, and the comparison of the counts in its step 7 prints nothing. The live database is empty again after any failed restore.

### 7. Connect the database and set the server's secrets

Ten minutes. [Steps 1 to 3 of part 3 of the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy) connect the database to the server app and set every value the server needs. The two sign-in secrets are generated on your Mac, the shared secret is pasted from your password manager where it does not show, and the rest come from the file.

It worked when `fly secrets list -a "$APP"` names the eight that part lists.

### 8. Deploy the server

Ten minutes, most of it waiting. Step 4 of the same part deploys the server with one command from your clone. Fly builds the image, applies any database change `master` gained since your dump, usually none, and starts one machine.

It worked when `curl -s "https://$APP.fly.dev/health"` answers `{"status":"ok","db":"ok"}`, and the server's log shows `sign-up: 2 addresses listed` and `password reset mail: off`:

```bash
fly logs -a "$APP" --no-tail | grep -E 'sign-up:|password reset mail:'
```

A failed deploy prints the cause, and [the Fly runbook](fly-backend.md#if-the-first-deploy-fails) says what each one means. The log also shows each health check failing once at boot, which is normal, as [reading the logs](fly-backend.md#reading-the-logs) says.

### 9. Sign in on your laptop

Ten minutes. Open `WEB_ORIGIN` in your laptop's browser. The sign-in page shows no "Forgot your password?", because the live app sends no mail. Sign in with `YOU` and the password you use in the app on your laptop. The app opens on today.

- Open **Week**, step back with **Previous**, and compare last week with the same week in your laptop's app. The figures are the same.
- If your laptop's password was a throwaway, change it now: Settings, **Change password**. The page signs you back in.

If sign-in fails, [sign-in fails on the live address](#sign-in-fails-on-the-live-address) says what each answer means.

### 10. Put the app on your iPhone

Five minutes. Open `WEB_ORIGIN` in Safari on the phone. Tap **Share**, in the **...** menu if it is not in the bar, then **Add to Home Screen**, then **Add**. Open Hovimestari from the home screen and sign in there once. The installed app keeps its own sign-in, apart from Safari's.

It worked when the app opens from the home screen without Safari's address bar and shows today.

### 11. Connect Claude

Ten minutes. [Connecting an assistant](connect-an-assistant.md) makes a key in Settings and connects Claude Code, Claude Desktop, or Claude on the web and the phone apps.

It worked when Claude answers "What did I eat yesterday?" with what the Day tab shows for yesterday, and the key's row in Settings says when it was last used.

### 12. Switch on automatic deploys

Five minutes. [Continuous delivery](continuous-delivery.md) makes a deploy token for the server app and puts it in GitHub, with the switch that turns deploys on. It does it in the browser or with the `gh` command.

It worked when "Deploy backend", run once by hand from GitHub's Actions tab, goes green. From then on a merge to `master` reaches the live app on its own: the web app in a few minutes, the server once its checks pass.

### If something goes wrong

Each case below says what you see and where its steps are. Load the file and go to your clone first, as at the top.

**A check reads `STOP` in step 5.** When it is `psql version`, put libpq's `psql` first on your path, as [the Fly runbook's first steps](fly-backend.md#before-you-start) say, and run the checks again. Any other `STOP`: stop. Send Claude the whole output of the checks, and say which plan and region the database was made with. Nothing has been copied, so nothing is lost. A missing Finnish collation or a refused privilege means the app cannot run on this database as it is, and the plan comes back to Claude.

**The restore fails in step 6.** The live database is still empty, because the restore runs in one transaction. Read the first line that holds `error`, in capitals or small letters. [If the restore is refused](move-your-data.md#if-the-restore-is-refused) lists each cause and its fix. Then run the restore again.

**The restore went in, but with the wrong content.** The wrong address in the clean-up, or a laptop account with no password. [Start over](move-your-data.md#start-over) empties the live database. Then run its steps 4 to 7 again, or steps 3 to 7 when the dump itself must change, as for an account that had no password.

**A script asks for an address you gave it.** The clean-up, the counts or the start-over refuse with a sentence that starts "Give the" or "Name the database to empty", although the command named the value. The value did not reach `psql` through `fly mpg connect`. [If a value does not arrive](move-your-data.md#if-a-value-does-not-arrive) runs the same file from a database prompt, with the values typed there.

**The first deploy fails at its release command.** Nothing serves yet and your copied data is untouched. [If the first deploy fails](fly-backend.md#if-the-first-deploy-fails) says how to read the cause.

**The server will not start.** A value the server refuses stops it before it listens, and its log names the value. [If the machine will not boot](fly-backend.md#if-the-machine-will-not-boot-after-a-secrets-change) sets it again. When sign-up answers "This address cannot sign up here." for your own address, the list holds a well-formed address that is not yours: [if sign-up is refused for your own address](fly-backend.md#if-sign-up-is-refused-for-your-own-address) sets it again.

**You forgot your password.** The live app sends no reset mail. Set a new password on the server, with the account's address in place of `you@example.com`:

```bash
fly ssh console -a "$APP" --pty -C "node /app/apps/backend/dist/scripts/setPassword/index.js you@example.com"
```

It asks `New password: `, then `Type it again: `, and shows nothing as you type. It ends with `Set the password of you@example.com. Every session and assistant connection has ended, so sign in again with the new password.` Every device then signs in again with the new password. Every assistant key has stopped working, so make a new one and connect each assistant again, as [connecting an assistant](connect-an-assistant.md) says. [Set a password by hand](fly-backend.md#set-a-password-by-hand) lists what the command refuses and why.

#### Sign-in fails on the live address

- **"Invalid email or password."** The address or the password is not the one the copy kept. The clean-up printed the kept address in step 6 of moving your data, under `account_kept`. The password is the one your laptop's app takes. If `account_kept` is not the address you meant, run the clean-up again with `keep_email` set to the printed address and `new_email` to the right one.
- **"Hovimestari cannot be reached right now. Try again in a moment."** The web app cannot reach the server. Check that `curl -s "https://$APP.fly.dev/health"` answers `{"status":"ok","db":"ok"}`, then that `BACKEND_URL` on Vercel names `https://$APP.fly.dev`.
- **"Something went wrong. Try again."** The web app's relay is missing a value or the server refuses it. Check, as [the Vercel runbook](vercel-web.md#check-it-works) says, that `BACKEND_URL` and `BFF_SECRET` are set for Production, that `BFF_SECRET` matches the one in your password manager, and that the newest deployment was made after both were set.
- **Sign-in works but the day does not load.** The server answers the browser only from `CORS_ORIGIN`. Check that `WEB_ORIGIN` in the file is the address in the browser's bar, with `https://` and no slash at the end. If it is not, fix it in the file, load it again and set both values on Fly as [changing a secret](fly-backend.md#changing-a-secret) says.

#### Going live with an empty account instead

When the restore is refused for a reason [the table](move-your-data.md#if-the-restore-is-refused) does not list, after a second try, you still go live today, with an empty account. Your laptop's data follows later.

1. Check the live database is empty, as step 4 of [moving your data](move-your-data.md) does. A refused restore leaves it empty.
2. Carry on with steps 7 and 8. The first deploy's release command builds every table in the empty database.
3. Load the Fineli foods from your folder, as [the Fineli import runbook](fineli-import.md) says: its steps 1 and 2 on your Mac, then 8 to 10 on Fly, from your clone. Your laptop already has the release in `apps/backend/data/fineli/`, so steps 1 and 2 may be done.
4. In step 9, choose **Create an account** instead of signing in, with `YOU` and a new password. The server lets `YOU` sign up, because it is on the list.
5. Tell Claude, with the first line that holds `error`. Your laptop's data waits for a tool that moves one account at a time, which Claude builds then. Your laptop's database stays as it is meanwhile.

#### Rolling a deploy back

A deploy that breaks the live app goes back to the version before. [Rolling back](continuous-delivery.md#rolling-back) has the steps for the server and for the web app. They work before step 12 too.

## Check it works

What to try once it is live:

1. On your phone, open Hovimestari from the home screen. It opens on today, signed in.
2. Step back to yesterday with **Previous day**, then open **Week** and step back a week with **Previous**. Your days read as they did on your laptop.
3. Log a food from the log sheet, then mark it eaten. The day's figures change.
4. Scan the barcodes of two products you have never scanned: a big brand's, which Open Food Facts surely has, and a small local maker's, which it may not. The first shows the product. The second shows it or offers to add it from its label. "Open Food Facts did not answer." on either means the server could not reach Open Food Facts. Then read the server's log for the two lookups:

   ```bash
   fly logs -a "$APP" --no-tail | grep 'foods/lookup'
   ```

   Each lookup is one line, such as `[req] POST /api/v1/foods/lookup 200 192ms`, followed by Fly's id for the request. A lookup from Fly takes about 200 ms. If either line shows a status other than `200`, tell Claude what the screen and the two lines showed.

5. Ask Claude "What did I eat yesterday?", then ask it to plan one food for tomorrow. Open tomorrow on the phone. The entry is there, and Settings shows the change under **Activity** on the key's row.
6. Let the test user sign up. In a private browser window, open `WEB_ORIGIN`, choose **Create an account**, and sign up with `TESTER` and a new password. The new account opens on a page that asks for its targets, or lets it go on without them. Any other address gets "This address cannot sign up here.".

## Before production

- Write the deploy token's expiry date in your calendar, a year from step 12, with a reminder a week before. [Continuous delivery](continuous-delivery.md#renewing-the-token) says how to renew it.
- Keep the dump file from step 6 until the live app has been in use for a week and you have made [a backup of the live database](fly-backend.md#backing-up-to-your-laptop). Then delete it, as [moving your data](move-your-data.md#8-keep-the-dump-safe) says.
- Before someone else in your household signs up, add their address to the list as [the Fly runbook](fly-backend.md#letting-someone-else-sign-up) says, just before they sign up.
- Open sign-up to anyone only once the Open Food Facts licence question in `TODO.md` is settled.

These pages were checked on 2026-11-30: Fly's `fly mpg create`, `mpg connect`, `mpg attach`, `mpg proxy`, `mpg list`, `mpg restore`, `mpg backup list`, `secrets import`, `tokens create deploy`, `deploy`, `releases` and `logs` references, its Managed Postgres import, extensions, Developer plan, client configuration and secrets pages, Vercel's monorepo, build configuration, environment variable, Git, Node.js version and Instant Rollback pages, and Claude's help article on custom connectors. Fly's `fly auth login` and `tokens create deploy` references, its Developer plan page, Vercel's Node.js version page and Claude's help article on custom connectors were read again on 2026-12-02.
