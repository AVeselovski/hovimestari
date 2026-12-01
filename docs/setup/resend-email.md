# Resend email

This runbook needs a domain of your own, verified in Resend.

The live app runs without mail. The sign-in page shows no "Forgot your password?", and a forgotten password is [set by hand](fly-backend.md#set-a-password-by-hand) on the server. This runbook switches reset mail on: the backend then sends the password reset link through Resend, from an address on your domain. It sets two secrets on Fly, `RESEND_API_KEY` and `EMAIL_FROM`, and mail needs both. In local development the backend writes each mail to its console instead, so local work needs none of this.

## Steps

The commands read `REPO` and `APP` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

1. Sign up at `https://resend.com`. The free plan is enough. Confirm the address from the mail Resend sends.
2. Open **Domains** and add your domain. Add the DNS records Resend shows at your DNS provider, and choose **Verify** once they have spread. The domain is ready when Resend marks it verified.
3. Open **API Keys** and choose **Create API Key**.
   - **Name**: `Hovimestari live`.
   - **Permission**: **Sending access**, so the key can send mail and do nothing else.
   - **Domain**: the domain you verified.
4. Choose **Add**. Resend shows the key once. Copy it into a new entry in your password manager, named `Hovimestari RESEND_API_KEY`, and save the entry. Paste it nowhere else. Then clear the clipboard with `pbcopy < /dev/null`.
5. Set both secrets on Fly. The `read` waits for the key's paste and shows nothing. Paste, then press Enter. Put an address on your domain in place of `mail@example.com`.

   ```bash
   read -rs RESEND_API_KEY
   echo "${#RESEND_API_KEY}"
   printf 'RESEND_API_KEY=%s\n' "$RESEND_API_KEY" | fly secrets import --stage -a "$APP"
   unset RESEND_API_KEY
   fly secrets set -a "$APP" EMAIL_FROM="Hovimestari <mail@example.com>"
   ```

   The second line prints the key's length, more than 30, never the key. A `0` means the paste did not land: run the `read` again. `--stage` holds the key until the last command, which restarts the machine with both. The server refuses to start with the key and no sender.

Once the machine has restarted, reset mail is on:

- The sign-in page shows "Forgot your password?" again, and the reset page takes an address and sends the link.
- The server's start-up line reads `password reset mail: on`.
- The link in the mail is built from `FRONTEND_URL`, which is `WEB_ORIGIN`, and opens **Choose a new password** there.

If the key is lost, delete it in **API Keys**, make another the same way, and set it as [changing a secret](fly-backend.md#changing-a-secret) says.

To switch mail off again, remove both. The machine restarts without mail:

```bash
fly secrets unset -a "$APP" RESEND_API_KEY EMAIL_FROM
```

### In local development

To send real mail from your laptop, put a key in `apps/backend/.env` after `RESEND_API_KEY=`, set `EMAIL_FROM` there to an address on your domain, and restart the backend. Use a second key, named for your laptop, so each can be deleted on its own.

## Check it works

Read the start-up line:

```bash
fly logs -a "$APP" --no-tail | grep 'password reset mail:'
```

The last line reads `password reset mail: on`. Then ask for a reset link on the live app: on the sign-in page at `WEB_ORIGIN`, choose "Forgot your password?", type the address in `YOU` and choose **Send reset link**. The mail arrives within a minute or two, and its link opens **Choose a new password** on `WEB_ORIGIN`.

The screen answers the same whether or not a mail went out. If none arrives:

- Open **Emails** in Resend's dashboard. A mail listed as delivered is in your inbox or its spam folder.
- A mail Resend refused is listed there with the reason.
- No mail listed means the server did not reach Resend. Read the server's log:

  ```bash
  fly logs -a "$APP" --no-tail | grep 'password reset mail failed'
  ```

  A line `[auth] password reset mail failed` means the key or the sender is wrong. Set both again, as step 5 does.

## Before production

- Keep the domain's DNS records in place for as long as mail is on.
- A reset link works once, for one hour, as [forgotten password](../features/authentication.md#forgotten-password) says.

Resend's dashboard labels above were not checked against its pages, so they may read a little differently on screen.
