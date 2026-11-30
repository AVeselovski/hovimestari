# Vercel web app

This runbook puts the web app on Vercel: one project, `hovimestari`, serving `apps/web` and deploying every merge to `master`. It also makes `BFF_SECRET`, the secret the web app and the server share. Artur runs it as step 4 of [the go-live runbook](go-live.md), before the server exists. The web app then shows its sign-in page, and signing in works from the server's first deploy on. The end state is the address Vercel gave the project, in `WEB_ORIGIN`.

## Steps

The commands read `APP` and `WEB_ORIGIN` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. In a new terminal, load it first:

```bash
source ~/hovimestari-go-live.env
echo "https://$APP.fly.dev"
```

The line printed is the server's address, which two of the values below use.

### 1. Make the shared secret

```bash
openssl rand -hex 32 | pbcopy
```

This puts a new 64-character secret on the clipboard and nowhere else. **Paste it into a new entry in your password manager now**, named `Hovimestari BFF_SECRET`, and save the entry. The server needs the same value in step 8 of going live, and Fly never shows a secret again. If it is ever lost, [the Fly runbook](fly-backend.md#rotating-bff_secret) makes a new one for both hosts.

### 2. Import the repository

1. Sign in at `https://vercel.com` with the GitHub account that owns the repository. A free Hobby account is enough.
2. Choose **Add New**, then **Project**. Under **Import Git Repository**, choose **Import** beside the Hovimestari repository. If it is not listed, choose **Adjust GitHub App Permissions** and grant Vercel this one repository.
3. On the page that configures the project:
   - **Project Name**: `hovimestari`. The name sets the address, `hovimestari.vercel.app`, when it is free.
   - **Root Directory**: choose **Edit** and pick `apps/web`.
   - **Framework Preset**: Next.js, which Vercel detects.

   <!-- CONFIRM: slice W -->
   - Leave the build and install settings as they are. `apps/web/vercel.json` sets the build command, which builds the shared types before the web app, and the region the app's server code runs in, Frankfurt.

4. Open **Environment Variables** on the same page and add two:

   | Key                   | Value                                         |
   | --------------------- | --------------------------------------------- |
   | `NEXT_PUBLIC_API_URL` | `https://<APP>.fly.dev/api/v1`, with your app |
   | `BACKEND_URL`         | `https://<APP>.fly.dev`, with your app        |

   Use the address the first command printed in place of `https://<APP>.fly.dev`. `NEXT_PUBLIC_API_URL` ends in `/api/v1`. It is built into the page, so it must be right before the first build, and it is where the browser calls the server and where Settings tells an assistant to connect. `BACKEND_URL` has no `/api/v1`. The app's own server code reads it to relay sign-in to the server.

5. Choose **Deploy**. The build takes a few minutes. It is done when the deployment's status reads **Ready**. A status of **Error** shows the build log, and [If the build fails](#if-the-build-fails) says what the common causes mean.

### 3. Read the address

Open the project's page. Under **Domains** it shows the address Vercel gave the project, such as `hovimestari.vercel.app`. If the name was taken, the address is another one, and that is fine.

Put it in `~/hovimestari-go-live.env` as `WEB_ORIGIN`, with `https://` and without a slash at the end, such as `https://hovimestari.vercel.app`. Load the file again. The server sends reset links to this address and answers the browser only from it.

### 4. Check the production branch

Vercel deploys a project's production branch to the address above, and every other branch to a preview address of its own. For a repository without a `main` branch it picks `master`. Check it: open the project's **Settings**, then **Environments**, then **Production**, then **Branch Tracking**. It must name `master`. If it names another branch, change it to `master` and choose **Save**.

### 5. Add the shared secret, for production only

Open the project's **Settings**, then **Environment Variables**, and add one more:

- **Key**: `BFF_SECRET`
- **Value**: the value from your password manager
- **Environments**: **Production** only. Clear **Preview** and **Development**.
- Its type: **Secret**, so nobody can read it back from the dashboard.

Choose **Save**. A preview deployment then never holds the secret, so a preview cannot sign anyone in. That is expected.

A change to a variable reaches only new deployments. Open **Deployments**, then the menu beside the newest one, choose **Redeploy**, and confirm. The redeploy takes a few minutes.

Leave **Automatically expose System Environment Variables** on, under the same settings page. It gives the app `VERCEL`, which makes it ignore `LOCAL_PRODUCTION_RELAY`, a setting for a production build on a laptop only. Never set `LOCAL_PRODUCTION_RELAY` on Vercel.

### 6. Check the Node version

<!-- CONFIRM: slice W -->

The web app runs on Node 22. `apps/web/package.json` names `22.x`, and Vercel's setting for the project follows that over its own default. Open the project's **Settings**, then **Build and Deployment**, and set **Node.js Version** to `22.x` as well, then **Save**. Then open the newest deployment and its **Build Logs**, and look for the Node version near the top.

<!-- CONFIRM: slice W -->

It worked when the build log names Node 22. If it names another version, or none, tell Claude, with the log's first lines. The page about Node versions on Vercel says nothing about what the log shows.

### If the build fails

- **It cannot find `@hovimestari/types`.** The build ran without building the shared types first, because a build command in the dashboard overrides `vercel.json`. Open **Settings**, then **Build and Deployment**, switch the **Build Command** override off, and redeploy.
- **The page calls the wrong address, or none.** `NEXT_PUBLIC_API_URL` was set or changed after the build. Redeploy, and clear **Use existing Build Cache** in the dialog, because the value is built into the page.

### Rotating BFF_SECRET

The value lives on Fly and on Vercel, which cannot change at the same moment:

1. On Fly, set the new value as `BFF_SECRET` and the old one as `BFF_SECRET_PREVIOUS`, as [the Fly runbook](fly-backend.md#rotating-bff_secret) says.
2. On Vercel, open **Settings**, then **Environment Variables**, edit `BFF_SECRET` to the new value, still Production only, and redeploy as in step 5.
3. On Fly, remove `BFF_SECRET_PREVIOUS`.

## Check it works

Before the server's first deploy:

1. Open `WEB_ORIGIN`. It sends you to the sign-in page, under the Hovimestari wordmark.
2. Sign in with any address. It answers "Hovimestari cannot be reached right now. Try again in a moment." until the server is deployed. That is expected.
3. Check the security headers:

   ```bash
   curl -sI "$WEB_ORIGIN/auth/sign-in" | grep -iE 'referrer-policy|x-content-type-options|frame'
   # referrer-policy: strict-origin-when-cross-origin
   # x-content-type-options: nosniff
   # content-security-policy: frame-ancestors 'none'
   # x-frame-options: DENY
   ```

   <!-- CONFIRM: slice W -->

4. Open the newest deployment's details. Its functions run in `fra1`, Frankfurt, beside the server.

After the server's first deploy, signing in works, as step 10 of [the go-live runbook](go-live.md) checks. When sign-in still answers "Hovimestari cannot be reached right now.", the web app cannot reach the server: check that `BACKEND_URL` names the Fly app and that `https://<APP>.fly.dev/health` answers. When it answers "Something went wrong. Try again.", the relay is missing a value or is refused: check that `BACKEND_URL` and `BFF_SECRET` are both set for Production, that `BFF_SECRET` matches the one in your password manager, and that the newest deployment was made after both were set.

## Before production

- A domain of your own changes `CORS_ORIGIN` and `FRONTEND_URL` on Fly and the address above. The installed app on your phone then needs installing again, from the new address.
- Keep `BFF_SECRET` out of Preview and Development for as long as previews are open to anyone with the link.
- On the Hobby plan, a private repository deploys only commits whose author owns the Vercel account. The repository is public. If it becomes private, commits that Claude authored may stop deploying.

Checked on 2026-11-30 against Vercel's pages on monorepos, environment variables, deploying from Git and the production branch, and supported Node.js versions.
