# Resend email

The backend sends one email, the password reset link, through Resend. This runbook makes a Resend account and an API key for `RESEND_API_KEY`, and names the sender for `EMAIL_FROM`. Artur runs it as step 7 of [the go-live runbook](go-live.md). The live server refuses to start without both. In local development an empty key writes each mail to the backend's console instead, so local work needs none of this.

The live app sends from Resend's shared test sender, `onboarding@resend.dev`. It needs no domain, and Resend delivers its mail only to the address the Resend account is registered with. So the account is registered with the address you sign in with, `YOU` in `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write.

## Steps

The last check reads `APP` from `~/hovimestari-go-live.env`. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

1. Sign up at `https://resend.com` with the address in `YOU`. The free plan is enough. Confirm the address from the mail Resend sends.
2. Open **API Keys** and choose **Create API Key**.
   - **Name**: `Hovimestari live`.
   - **Permission**: **Sending access**, so the key can send mail and do nothing else.
   - **Domain**: all domains.
3. Choose **Add**. Resend shows the key once. Copy it into a new entry in your password manager, named `Hovimestari RESEND_API_KEY`, and save the entry. Paste it nowhere else. Then clear the clipboard with `pbcopy < /dev/null`. [Part 3 of the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy) reads it from there into the server's secrets, with `EMAIL_FROM` set to `Hovimestari <onboarding@resend.dev>`.

If the key is lost, delete it in **API Keys**, make another the same way, and set it on Fly as [changing a secret](fly-backend.md#changing-a-secret) says.

### In local development

To send real mail from your laptop, put a key in `apps/backend/.env` after `RESEND_API_KEY=`, set `EMAIL_FROM=onboarding@resend.dev` there, and restart the backend. Use a second key, named for your laptop, so each can be deleted on its own.

## Check it works

After the server's first deploy, ask for a reset link on the live app: on the sign-in page at `WEB_ORIGIN`, choose "Forgot your password?", type the address in `YOU` and choose **Send reset link**. The mail arrives within a minute or two, and its link opens **Choose a new password** on `WEB_ORIGIN`.

The screen answers the same whether or not a mail went out. If none arrives:

- Open **Emails** in Resend's dashboard. A mail listed as delivered is in your inbox or its spam folder.
- A mail Resend refused is listed there with the reason. "You can only send testing emails to your own email address" means the address asked for is not the Resend account's own.
- No mail listed means the server did not reach Resend. Read the server's log:

  ```bash
  fly logs -a "$APP" --no-tail | grep 'password reset mail failed'
  ```

  A line `[auth] password reset mail failed` means the key or the sender is wrong. Set both again, as [changing a secret](fly-backend.md#changing-a-secret) says.

## Before production

- A reset for anyone but you needs a domain of your own. In Resend, open **Domains**, add the domain, add the DNS records Resend shows at your DNS provider, and choose **Verify** once they have spread. Then set `EMAIL_FROM` on Fly to an address on it, such as `Hovimestari <mail@your-domain>`, as [changing a secret](fly-backend.md#changing-a-secret) says. No code changes.
- The reset link in the mail is built from `FRONTEND_URL` on Fly, which is `WEB_ORIGIN`.

Checked on 2026-11-30 against Resend's page on the test sender's 403 error and its page on API keys. Those pages do not name the dashboard's buttons, so the labels above may read a little differently on screen.
