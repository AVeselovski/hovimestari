# Continuous delivery

This runbook switches on automatic deploys, so a merge to `master` reaches the live app without anyone at a keyboard. Vercel deploys the web app from every merge on its own. GitHub deploys the server once CI has passed on the newest commit of `master`, with a Fly deploy token it holds as a secret. Artur runs it once, as step 12 of [the go-live runbook](go-live.md), after the first deploy worked. It also says what each failure looks like, how to roll back, and how to renew the token each year.

## Steps

The commands read `REPO` and `APP` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

### 1. Make the deploy token

The token can deploy this one app and nothing else, for one year:

```bash
fly tokens create deploy -a "$APP" -x 8760h | tr -d '\n' | pbcopy
```

The token is on the clipboard and was never shown. It starts with `FlyV1` and a space, and the whole text is the token.

### 2. Save it in GitHub

1. On GitHub, open the repository, then **Settings**, then **Secrets and variables**, then **Actions**.
2. On the **Secrets** tab, choose **New repository secret**. **Name**: `FLY_API_TOKEN`. **Secret**: paste. Choose **Add secret**.
3. Clear the clipboard:

   ```bash
   pbcopy < /dev/null
   ```

4. Note today's date a year on in your calendar, with a reminder a week before. [Renewing the token](#renewing-the-token) says what to do then.

### 3. Switch deploys on

On the same page, open the **Variables** tab and choose **New repository variable**. **Name**: `DEPLOY_BACKEND`. **Value**: `true`. Choose **Add variable**.

Until this variable reads `true`, the deploy workflow starts and does nothing.

### 4. Deploy once by hand

A run by hand deploys the newest commit of `master`, and only once CI has passed on a push of that commit. First open the repository's **Actions** tab and check that the newest **CI** run on `master` is green.

Then open **Deploy backend** in the list of workflows. Choose **Run workflow**, keep the branch `master`, and choose **Run workflow** again. The run takes a few minutes.

It worked when the run is green and its last step, "Check the live server and its database", prints `GET https://<APP>.fly.dev/health: {"status":"ok","db":"ok"}`.

When the run is red at its first step with "Deploy refused" and "CI has not passed on a push of" a commit, CI has not passed on the newest commit yet. Wait for it, or rerun it from its own run page, then run this again.

### Steps 1 to 4 with the gh command

The `gh` command does steps 1 to 4 from your clone, once it is signed in to GitHub with `gh auth login`. The token never shows and never touches the clipboard. First check that the newest CI run on `master` is green, as step 4 says:

```bash
gh run list --workflow ci.yml --branch master --limit 1
```

Then make the token and save it, switch deploys on and deploy once:

```bash
fly tokens create deploy -a "$APP" -x 8760h | tr -d '\n' | gh secret set FLY_API_TOKEN
gh variable set DEPLOY_BACKEND --body true
gh workflow run "Deploy backend" --ref master
```

`gh run watch` follows the run, or open it on the **Actions** tab. It worked as step 4 says. Note the renewal date in your calendar, as step 2 says.

### What a merge does

When a pull request merges into `master`:

1. Vercel builds the web app from the merge and makes it live, a few minutes later. A merge that changes nothing the web app is built from, such as a change to the server alone, is skipped there.
2. GitHub runs CI on the merge.
3. When CI passes, the workflow "Deploy backend" starts. It checks that the commit CI passed is still the newest on `master`, then deploys it to Fly. Fly runs the database changes first, on a temporary machine, and then replaces the server's one machine.
4. The workflow checks that the live server answers `{"status":"ok","db":"ok"}`.

The workflow deploys with `flyctl` 0.5.19, whatever version your Mac has.

So the web app is live about five to ten minutes before the server. Every change keeps the new web app working against the server one deploy behind, because of that gap and because an installed app can run an old build for days.

When two merges land close together, CI may pass on them in either order. Only the run for the newest commit deploys, and it carries every commit before it. The other prints "Deploy skipped" and that its commit "is no longer the tip of master", which is expected.

### What each failure looks like

- **CI fails on `master`.** Nothing deploys, and the server stays as it was. GitHub emails you about the red run. The web app is live already, so fix the cause in a new pull request soon. The next green run deploys every commit since.
- **The deploy fails at "Deploy to Fly.io".** The run is red. Its log says the release command failed and shows the last lines the database change printed. The database change rolled back, and the old version keeps serving. Send Claude the log, and the fix goes in a new pull request.
- **Fly's builder drops the build.** The run is red at "Deploy to Fly.io" with `error building: failed to receive status: rpc error: code = Unavailable` and a message that ends in `EOF`. The image was never built, so the live server is untouched. Run the workflow again: **Re-run jobs** on the run's page, or `gh run rerun` and the run's id, which `gh run list --workflow "Deploy backend"` shows.
- **The deploy succeeds but the health check fails.** The run is red at "Check the live server and its database". The new version is live and not answering as it should. Read `fly logs -a "$APP" --no-tail`, and [roll back](#rolling-back) if the app is broken.
- **The web app's build fails on Vercel.** Vercel marks the deployment **Error** and emails you. The previous web app keeps serving.

"Run workflow" on **Deploy backend** deploys the newest commit of `master` only when CI passed on it, and refuses otherwise, as step 4 says. To deploy a commit CI failed on, deploy by hand from your clone, as [the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy) does in its step 4, and only once the cause is understood.

### Rolling back

**The server.** List the recent releases with the image each one ran, then deploy the image of the last good one, from your clone:

```bash
fly releases -a "$APP" --image
fly deploy --config apps/backend/fly.toml --image <the image of the good release> --rollback
```

The release command runs again with the old image and changes nothing, because the old version's database changes are all applied already. A database change made by the bad version stays in the database. The next merge deploys the newest commit again, so revert the bad change on `master` in a pull request too.

**The web app.** On the Vercel project's page, the production deployment's tile offers **Instant Rollback**. On the Hobby plan it goes back to the previous production deployment. Choose it, check the details, and choose **Confirm Rollback**. While rolled back, new merges do not go live on Vercel. Once a fix has merged and built, open **Manage** on the same tile, pick the new deployment and choose **Confirm** to make it live and turn the automatic deploys back on.

### Renewing the token

A deploy token lasts a year. Once it has expired, the deploy step fails with an authorization error and the old version keeps serving. Renew it before then:

```bash
fly tokens create deploy -a "$APP" -x 8760h | tr -d '\n' | pbcopy
```

On GitHub, open **Settings**, **Secrets and variables**, **Actions**, then `FLY_API_TOKEN`'s **Update**, paste and save. Clear the clipboard with `pbcopy < /dev/null`, and run **Deploy backend** by hand once, as in step 4. With `gh`, the token goes straight to GitHub instead:

```bash
fly tokens create deploy -a "$APP" -x 8760h | tr -d '\n' | gh secret set FLY_API_TOKEN
gh workflow run "Deploy backend" --ref master
```

The old token keeps working until it expires. To end it sooner, find it with `fly tokens list -a "$APP"` and remove it with `fly tokens revoke` and its id.

### Switching deploys off

On GitHub, set the variable `DEPLOY_BACKEND` to `false`. Merges still deploy the web app. Deploy the server by hand from your clone, as [the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy) does in its step 4.

## Check it works

After the next merge to `master`, open the **Actions** tab. A green **CI** run for the merge is followed by a green **Deploy backend** run. `fly releases -a "$APP"` lists a new release a few minutes later.

## Before production

- Keep the token's renewal date in your calendar.
- A pull request never deploys and never reads the token. Only a push to `master`, which needs write access to the repository, starts a deploy.

Checked on 2026-11-30 against Fly's references for `fly tokens create deploy`, `fly tokens list`, `fly tokens revoke`, `fly releases` and `fly deploy`, and Vercel's page on Instant Rollback. GitHub's page names are as GitHub shows them in a repository's settings. Fly's reference for `fly tokens create deploy` was read again on 2026-12-02.
