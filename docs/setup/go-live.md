# Go live

This runbook takes Hovimestari live, start to finish: the server and its database on Fly.io in Frankfurt, the web app on Vercel, reset mail through Resend, your laptop's data copied into the live database, the app on your iPhone and Claude connected to it. Artur runs it by hand, once, in about two and a half hours. Keep this page open. Each step says what it does, links the runbook that holds its commands, and says how you know it worked before you go on.

Nothing here can harm your laptop's database, which is only read. The live database is empty until step 6, and a failed copy leaves it empty again. The first time anything serves real traffic is step 9.

## Steps

### Your choices, once

Every command in these runbooks reads its values from one file, so you type each choice once. Make the file now. Change each value after the `=` to yours: the path to your clone of the repository, the address you will sign in with on the live app, and your account's address on your laptop's app. The other values are the defaults this runbook was written for. `CLUSTER` stays empty until step 5.

```bash
cat > ~/hovimestari-go-live.env <<'EOF'
export REPO="$HOME/code/hovimestari"              # your clone of the repository
export APP=hovimestari-backend                    # the Fly app, and so https://$APP.fly.dev
export REGION=fra                                 # Frankfurt
export YOU=you@example.com                        # the address you will sign in with live, and your Resend account's
export LOCAL=test@example.com                     # your account's address in the app on your laptop
export WEB_ORIGIN=https://hovimestari.vercel.app  # the web app's address. Step 4 confirms it
export CLUSTER=                                   # the database's id. Step 5 fills it in
export DB_USER=fly-user                           # the database role. Step 5 confirms it
export DB_NAME=fly-db                             # the database. Step 5 confirms it
EOF
open -e ~/hovimestari-go-live.env
```

The file holds no secret. Save it after editing, then load it:

```bash
source ~/hovimestari-go-live.env
echo "$APP $YOU $LOCAL $WEB_ORIGIN"
```

The line printed shows your values. **In every new terminal, run `source ~/hovimestari-go-live.env` first.** When a step changes a value, edit the file and run the `source` line again.

`YOU` and `LOCAL` may be the same address. When they differ, the copy changes your account's address from `LOCAL` to `YOU` on the live app. The app has no screen for changing an address.

You also need a password manager open, for three values that are shown once: the secret the web app and the server share, the Resend key and your assistant key.

### 1. Answer the choices

Five minutes. The runbooks are written for these, and each can change later:

- Sign-up is limited to the addresses the server lists. Only `YOU` at first. You do not sign up yourself, because your account arrives with your data.
- The hosts' own names, `hovimestari.vercel.app` and `hovimestari-backend.fly.dev`. No domain to buy.
- Frankfurt, one small server machine and the smallest Managed Postgres plan, about 3.30 dollars a month after Fly's free allowance.
- Assistant changes switched on, so Claude can log and plan for you.
- Reset mail from Resend's shared test sender, which delivers only to the address your Resend account is registered with. So register Resend with `YOU`.
- Fly's daily backup, plus a copy of the live database to your laptop whenever you want one.
- No assistant key is ever committed to the repository.

### 2. Get your Mac ready

Fifteen minutes. [Fly backend: before you start](fly-backend.md#before-you-start) installs `flyctl` and the Postgres client and signs you in to Fly. Then bring your clone and your laptop's database up to date, as [step 1 of moving your data](move-your-data.md#1-bring-your-laptops-database-up-to-master) says. Docker Desktop must be running.

It worked when `fly auth whoami` prints your Fly account's address, `psql --version` prints 17.6 or later, or any 18, and the migration check of that step shows the same two figures on both lines.

### 3. Create the server app on Fly

Five minutes. [Part 1 of the Fly runbook](fly-backend.md#part-1-the-app) creates the app. This claims its name before anything depends on it.

It worked when `fly apps list` lists `$APP`. If Fly says the name is taken, pick another, put it in the file as `APP`, and ask Claude to change the `app` line in `apps/backend/fly.toml` in a pull request. That pull request is merged before step 9.

### 4. Make the shared secret and put the web app on Vercel

Fifteen minutes. [The Vercel runbook](vercel-web.md) generates the secret the web app and the server share, which you save in your password manager at once, then creates the Vercel project with its three values and deploys it. It ends with the address Vercel gave the web app.

It worked when the address opens the sign-in page. Put the address in the file as `WEB_ORIGIN`, without a slash at the end, and run the `source` line again. Signing in answers "Hovimestari cannot be reached right now. Try again in a moment." until step 9. That is expected.

### 5. Create the database and check it

Ten minutes. [Part 2 of the Fly runbook](fly-backend.md#part-2-the-database) creates the database in Frankfurt, fills `CLUSTER` in the file, and runs one file of checks that only the live database can answer.

It worked when every line of the checks reads as that part says. **If a check fails, stop here and tell Claude**, with the output. Nothing has been copied yet, so nothing is lost.

### 6. Copy your laptop's data into it

Twenty minutes. [Moving your data](move-your-data.md) counts what your laptop holds, dumps your laptop's database to a file, restores it into the live database in one transaction, cleans out what must not go live, and counts again.

It worked when the live counts equal your laptop's for your account and for the food catalogue, the live database has one user, and the cleared tables read zero. If the restore is refused, that runbook says what each refusal means. The live database is empty again after any refusal.

### 7. Make the Resend key

Ten minutes. [The Resend runbook](resend-email.md) makes a Resend account on `YOU` and a key that can only send. The key goes straight into your password manager.

It worked when the key is saved there. The mail itself is checked in step 10.

### 8. Connect the database and set the server's secrets

Ten minutes. [Part 3 of the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy) connects the database to the server app and sets every secret the server needs. Each is generated on your Mac or read from your password manager, and none is typed where it shows.

It worked when `fly secrets list -a "$APP"` names the ten secrets that part lists.

### 9. Deploy the server

Ten minutes, most of it waiting. The same part of the Fly runbook deploys the server with one command from your clone. Fly builds the image, finds every database change already applied, and starts one machine.

It worked when `curl -s "https://$APP.fly.dev/health"` answers `{"status":"ok","db":"ok"}` and `fly logs -a "$APP" --no-tail` shows `sign-up: 1 address listed`. A failed deploy prints the cause, and [the Fly runbook](fly-backend.md#if-the-first-deploy-fails) says what each one means.

### 10. Sign in on your laptop

Ten minutes. Open `WEB_ORIGIN` in your laptop's browser. Sign in with `YOU` and the password you use in the app on your laptop. The app opens on today.

- Open **Week**, step back with **Previous**, and compare last week with the same week in your laptop's app. The figures are the same.
- If your laptop's password was a throwaway, change it now: Settings, **Change password**. The page signs you back in.
- Sign out, choose "Forgot your password?" and ask for a reset link for `YOU`. The mail arrives within a minute or two, and its link opens **Choose a new password** on `WEB_ORIGIN`. You need not use it.

When sign-in answers "Invalid email or password.", the address or the password is not the one the copy kept. Check the address the clean-up printed in step 6. When it answers "Hovimestari cannot be reached right now. Try again in a moment.", the web app cannot reach the server: check step 9's health check, then `BACKEND_URL` on Vercel. When the reset mail does not arrive, [the Resend runbook](resend-email.md#check-it-works) says where to look.

### 11. Put the app on your iPhone

Five minutes. Open `WEB_ORIGIN` in Safari on the phone. Tap the Share button, then **Add to Home Screen**, then **Add**. Open Hovimestari from the home screen and sign in there once. The installed app keeps its own sign-in, apart from Safari's.

It worked when the app opens from the home screen without Safari's address bar and shows today.

### 12. Connect Claude

Ten minutes. [Connecting an assistant](connect-an-assistant.md) makes a key in Settings and connects Claude Code, Claude Desktop, or Claude on the web and the phone apps.

It worked when Claude answers "What did I eat yesterday?" with what the Day tab shows for yesterday, and the key's row in Settings says when it was last used.

### 13. Switch on automatic deploys

Five minutes. [Continuous delivery](continuous-delivery.md) makes a deploy token for the server app and puts it in GitHub, with the switch that turns deploys on.

It worked when "Deploy backend", run once by hand from GitHub's Actions tab, goes green. From then on a merge to `master` reaches the live app on its own: the web app in a few minutes, the server once its checks pass.

### If something goes wrong

**A database check fails in step 5.** Stop and tell Claude, with the output. A missing Finnish collation means the app cannot run on this database at all, and the plan comes back to Claude.

**The restore is refused for a reason [moving your data](move-your-data.md#if-the-restore-is-refused) does not list.** You still go live today, with an empty account, and your laptop's data follows later:

1. Check the live database is empty, as step 4 of moving your data does. A refused restore leaves it empty.
2. Carry on with steps 7, 8 and 9. The first deploy builds every table in the empty database.
3. Load the Fineli foods, as [the Fineli import runbook](fineli-import.md) says in steps 1 and 2 on your Mac, then 8 to 10 on Fly. Your laptop already has the release in its folder, so steps 1 and 2 may be done.
4. In step 10, choose **Create an account** instead of signing in, with `YOU` and a new password. The server lets `YOU` sign up, because it is on the list.
5. Tell Claude. Your laptop's data waits for a tool that moves one account at a time, which Claude builds then. Your laptop's database stays as it is meanwhile.

**The copy went in, but with the wrong content.** A dump taken before the database changes were applied, the wrong address in the clean-up, or a laptop account with no password. [Start over](move-your-data.md#start-over) empties the live database so the copy can run again.

**A deploy breaks the live app.** [Continuous delivery](continuous-delivery.md#rolling-back) rolls the server or the web app back to the version before.

**The server will not start after you change a secret.** [The Fly runbook](fly-backend.md#if-the-machine-will-not-boot-after-a-secrets-change) reads the cause from the logs and sets the secret again.

## Check it works

What to try once it is live:

1. On your phone, open Hovimestari from the home screen. It opens on today, signed in.
2. Step back to yesterday with **Previous day**, then open **Week** and step back a week with **Previous**. Your days read as they did on your laptop.
3. Log a food from the log sheet, then mark it eaten. The day's figures change.
4. Scan the barcodes of two products you have never scanned: a big brand's, which Open Food Facts surely has, and a small local maker's, which it may not. The first shows the product. The second shows it or offers to add it from its label. "Open Food Facts did not answer." on either means the server could not reach Open Food Facts. Then read the server's log for the two lookups:

   ```bash
   fly logs -a "$APP" --no-tail | grep 'foods/lookup'
   ```

   Each lookup is one line, such as `[req] POST /api/v1/foods/lookup 200 412ms`. Tell Claude what the screen and the two lines showed. Nobody has seen the server reach Open Food Facts from Fly yet.

5. Ask Claude "What did I eat yesterday?", then ask it to plan one food for tomorrow. Open tomorrow on the phone. The entry is there, and Settings shows the change under **Activity** on the key's row.

## Before production

- Write the deploy token's expiry date in your calendar, a year from step 13, with a reminder a week before. [Continuous delivery](continuous-delivery.md#renewing-the-token) says how to renew it.
- Keep the dump file from step 6 until the live app has been in use for a week and you have made [a backup of the live database](fly-backend.md#backing-up-to-your-laptop). Then delete it, as [moving your data](move-your-data.md#8-keep-the-dump-safe) says.
- Before someone else in your household signs up, add their address to the list as [the Fly runbook](fly-backend.md#letting-someone-else-sign-up) says, just before they sign up. Their reset mail needs a domain of your own in Resend.
- Open sign-up to anyone only once the Open Food Facts licence question in `TODO.md` is settled.

These pages were checked on 2026-11-30: Fly's `fly mpg create`, `mpg connect`, `mpg attach`, `mpg proxy`, `mpg list`, `mpg restore`, `mpg backup list`, `secrets import`, `tokens create deploy`, `deploy`, `releases` and `logs` references, its Managed Postgres import, Developer plan, client configuration and secrets pages, Vercel's monorepo, environment variable, Git, Node.js version and Instant Rollback pages, Resend's test domain page, and Claude's help article on custom connectors.
