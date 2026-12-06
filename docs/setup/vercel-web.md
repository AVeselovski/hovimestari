# Vercel web app

This runbook puts the web app on Vercel: one project, `hovimestari`, serving `apps/web` and deploying every merge to `master`. It also makes `BFF_SECRET`, the secret the web app and the server share. Artur runs it as step 4 of [the go-live runbook](go-live.md), before the server exists. The web app then shows its sign-in page, and signing in works from the server's first deploy on. The end state is the address Vercel gave the project, in `WEB_ORIGIN`.

## Steps

The commands read `REPO`, `APP` and `WEB_ORIGIN` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
echo "https://$APP.fly.dev"
```

The last line printed is the server's address, which two of the values below use.

The web app reads three values on Vercel, and nothing else of yours:

| Name                  | What it is                                                     | A secret | Environments    |
| --------------------- | -------------------------------------------------------------- | -------- | --------------- |
| `NEXT_PUBLIC_API_URL` | where the browser calls the server, built into the page        | no       | all             |
| `BACKEND_URL`         | where the web app's own server code relays sign-in             | no       | all             |
| `BFF_SECRET`          | what the relay presents to the server, the same value as Fly's | yes      | Production only |

Vercel sets `VERCEL` and `NODE_ENV` itself.

### 1. Make the shared secret

```bash
openssl rand -hex 32 | pbcopy
```

This puts a new 64-character secret on the clipboard and nowhere else. **Paste it into a new entry in your password manager now**, named `Hovimestari BFF_SECRET`, and save the entry. Then clear the clipboard with `pbcopy < /dev/null`. The server needs the same value in step 7 of going live, and neither Fly nor Vercel shows a secret again. If it is ever lost, [the Fly runbook](fly-backend.md#rotating-bff_secret) makes a new one for both hosts.

### 2. Import the repository

1. Sign in at `https://vercel.com` with the GitHub account that owns the repository. A free Hobby account is enough.
2. Choose **Create New**, then **Project**. Under **Import Git Repository**, choose **Import** beside the Hovimestari repository. If it is not listed, choose **Adjust GitHub App Permissions** and grant Vercel this one repository.
3. On the page that configures the project:
   - **Project Name**: `hovimestari`. The name sets the address, `hovimestari.vercel.app`, when it is free.
   - **Root Directory**: choose **Edit** beside it and pick `apps/web`.
   - **Framework Preset**: Next.js, which Vercel detects.
   - Leave the Build Command, the Output Directory and the Install Command as Vercel shows them, with no override switched on. `apps/web/vercel.json` sets the build command, `turbo run build`, which builds the shared types before the web app, and the region the app's server code runs in, `fra1`, Frankfurt.

4. Open **Environment Variables** on the same page and add two:

   | Key                   | Value                                         |
   | --------------------- | --------------------------------------------- |
   | `NEXT_PUBLIC_API_URL` | `https://<APP>.fly.dev/api/v1`, with your app |
   | `BACKEND_URL`         | `https://<APP>.fly.dev`, with your app        |

   Use the address the first command printed in place of `https://<APP>.fly.dev`. `NEXT_PUBLIC_API_URL` ends in `/api/v1`. It is built into the page, so it must be right before the first build, and it is where the browser calls the server and where Settings tells an assistant to connect. `BACKEND_URL` has no `/api/v1`.

5. Choose **Deploy**. The build takes a few minutes. It is done when the deployment's status reads **Ready**. A status of **Error** shows the build log, and [If the build fails](#if-the-build-fails) says what the common causes mean.

### 3. Read the address

Open the project's page. Under **Domains** it shows the address Vercel gave the project, such as `hovimestari.vercel.app`. If the name was taken, the address is another one, and that is fine.

Put it in the file as `WEB_ORIGIN`, with `https://` and without a slash at the end, such as `https://hovimestari.vercel.app`:

```bash
nano ~/hovimestari-go-live.env
```

Save with **Ctrl+O** and Enter, leave with **Ctrl+X**, then load the file again and check the value:

```bash
source ~/hovimestari-go-live.env
echo "$WEB_ORIGIN"
```

The server sends reset links to this address and answers the browser only from it.

### 4. Check the production branch

Vercel deploys a project's production branch to the address above. For a repository without a `main` branch it picks `master`. A push to any other branch deploys nothing, because `apps/web/vercel.json` switches deployments on for `master` alone. The Hobby plan allows 100 deployments a day, and a deployment for every push to every branch uses them up, after which a merge to `master` waits a day to go live. Check it: open the project's **Settings**, then **Environments**, then **Production**, then **Branch Tracking**. It must name `master`. If it names another branch, change it to `master` and choose **Save**.

### 5. Add the shared secret, for production only

Open the project's **Settings**, then **Environment Variables**, and add one more:

- **Type**: **Secret**, so nobody can read it back from the dashboard.
- **Key**: `BFF_SECRET`
- **Value**: the value from your password manager
- **Environments**: **Production** only. Clear **Preview** and **Development**.

Choose **Save**. A preview deployment then never holds the secret, so a preview cannot sign anyone in. That is expected.

A change to a variable reaches only new deployments. Open **Deployments**, then the menu beside the newest one, choose **Redeploy**, and confirm. The redeploy takes a few minutes.

Leave **Automatically expose System Environment Variables** on, under the same settings page. It gives the app `VERCEL`, which makes it ignore `LOCAL_PRODUCTION_RELAY`, a setting for a production build on a laptop only. Never set `LOCAL_PRODUCTION_RELAY` on Vercel.

### 6. Check the Node version and the build log

The web app runs on Node 22. `apps/web/package.json` asks for `22.x`. Vercel's own default is a newer major, and a `package.json` that names a version wins over the project's setting. Which `package.json` Vercel reads when the root directory is a workspace is not documented, and the repository's root one asks for `>=22`, which Vercel reads as its newest major.

So set the project's own setting too: open **Settings**, then **Build and Deployment**, find **Node.js Version**, pick `22.x` and choose **Save**. It worked when the setting reads `22.x`. The build log names no Node version. If the log shows a warning that quotes `>=22`, Vercel read the root `package.json`: the web app still runs, and Claude pins the root to `22.x` in a pull request.

Open the newest deployment and its build log. These lines in it are normal:

- `Running build in Washington, D.C., USA (East) – iad1`. The build may run in a region other than the app's. The app's server code still runs in `fra1`, as [Check it works](#check-it-works) shows.
- A warning from Turborepo that `BACKEND_URL` and `BFF_SECRET` are set on the Vercel project but missing from `turbo.json`, and so `WILL NOT be available` to the build. The web app reads both when a request comes in, never while it builds, so the build needs neither.
- `Ignored build scripts:` and two packages, such as `@parcel/watcher` and `@swc/core`. pnpm runs install scripts only for the packages the root `package.json` lists under `onlyBuiltDependencies`, and the build needs none of the others.

### If the build fails

- **It cannot find `@hovimestari/types`.** The build ran without building the shared types first, because a build command in the dashboard overrides `vercel.json`. Open **Settings**, then **Build and Deployment**, switch the **Build Command** override off, and redeploy. Also check that **Include files outside the root directory in the Build Step**, under **Root Directory** on the same page, is on, as it is by default.
- **The page calls the wrong address, or none.** `NEXT_PUBLIC_API_URL` was set or changed after the build. Redeploy, and clear **Use existing Build Cache** in the dialog, because the value is built into the page.

### Rotating BFF_SECRET

The value lives on Fly and on Vercel, which cannot change at the same moment:

1. On Fly, set the new value as `BFF_SECRET` and the old one as `BFF_SECRET_PREVIOUS`, as [the Fly runbook](fly-backend.md#rotating-bff_secret) says.
2. On Vercel, open **Settings**, then **Environment Variables**, choose **Edit** from the menu beside `BFF_SECRET`, give the new value, still Production only, and redeploy as in step 5.
3. On Fly, remove `BFF_SECRET_PREVIOUS`.

## Check it works

Before the server's first deploy:

1. Open `WEB_ORIGIN`. It sends you to the sign-in page, under the Hovimestari wordmark. Until the server answers, the page may offer "Forgot your password?". The link goes once the server is deployed, because the live server sends no mail.
2. Sign in with any address. It answers "Hovimestari cannot be reached right now. Try again in a moment." or "Something went wrong. Try again." until the server is deployed. That is expected.
3. Check the security headers:

   ```bash
   curl -sI "$WEB_ORIGIN/auth/sign-in" | grep -iE 'referrer-policy|x-content-type-options|frame'
   ```

   It prints four lines: `referrer-policy: strict-origin-when-cross-origin`, `x-content-type-options: nosniff`, `content-security-policy: frame-ancestors 'none'` and `x-frame-options: DENY`, in any order.

4. Check where the app's server code runs:

   ```bash
   curl -sI "$WEB_ORIGIN/auth/sign-in" | grep -i 'x-vercel-id'
   ```

   The value holds `::fra1::`, Frankfurt, wherever the build ran.

After the server's first deploy, signing in works, as step 9 of [the go-live runbook](go-live.md) checks. When sign-in still answers "Hovimestari cannot be reached right now.", the web app cannot reach the server: check that `BACKEND_URL` names the Fly app and that `https://<APP>.fly.dev/health` answers. When it answers "Something went wrong. Try again.", the relay is missing a value or is refused: check that `BACKEND_URL` and `BFF_SECRET` are both set for Production, that `BFF_SECRET` matches the one in your password manager, and that the newest deployment was made after both were set.

## Before production

- A domain of your own changes `CORS_ORIGIN` and `FRONTEND_URL` on Fly and the address above. The installed app on your phone then needs installing again, from the new address.
- Keep `BFF_SECRET` out of Preview and Development for as long as previews are open to anyone with the link.
- On the Hobby plan, a private repository deploys only commits whose author owns the Vercel account. The repository is public. If it becomes private, commits that Claude authored may stop deploying.

Checked on 2026-11-30 against Vercel's pages on monorepos, configuring a build, environment variables and their Secret type, deploying from Git and the production branch, and supported Node.js versions. The page on supported Node.js versions was read again on 2026-12-02. The page on Git configuration in `vercel.json` was read on 2026-12-06.
