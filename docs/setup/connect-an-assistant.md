# Connect an assistant

This runbook connects Claude to the live app: Claude Code in a terminal, Claude Desktop, or Claude on the web together with its phone apps. Each connection uses a key made in the app's Settings, as [connected AI](../features/connected-ai.md) describes. Artur runs it as step 11 of [the go-live runbook](go-live.md), once the app is live, and again for each new place he wants Claude in.

Make one key for each place, such as one for Claude Code and one for Claude on the web. Revoking a key then stops that place alone. A connection added on Claude's website also reaches Claude Desktop and the phone apps signed in to the same Claude account, so one key covers those three.

## Steps

The server's address for assistants is the Fly app's address with `/mcp`. With the variables from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
echo "https://$APP.fly.dev/mcp"
```

Settings shows the same address in its setup steps.

### 1. Make a key

1. Open the live app, signed in, and go to **Settings**. Under **Connected AI**, choose **Connect an assistant**.
2. **Name**: where the key goes, such as `Claude Code on my laptop` or `Claude on the web`.
3. **Access**: **Read and write** lets Claude log, plan and change things for you, each after asking. **Read only** lets it read and change nothing.
4. **Key expires after**: `90 days` is the longest a key that can make changes lasts. A read-only key can last `1 year`.
5. Read **Before you connect** and tick the box under it: "I understand it can change my data, and I want to connect." for a key that can make changes, or "I understand and I want to connect." for a read-only one. Then choose **Create key**.
6. The sheet **Your key** shows the key, once. Choose **Copy the key** and paste it into a new entry in your password manager, named after the key's name. Under **Set up your assistant** the sheet shows the steps for Claude Code and Claude Desktop, with the live address and your key already in them.
7. Follow the steps for your assistant below while the sheet is open. Then choose **I have copied it**. The key is never shown again, and the app keeps only a fingerprint of it. Once the key is where it goes, clear the clipboard with `pbcopy < /dev/null`.

A lost key cannot be shown again. Revoke its row in Settings and make a new one.

### 2a. Claude Code

Under **Claude Code** the sheet says "Run this in a terminal." and shows one command. Choose **Copy the key** again, or copy the key from your password manager, and run these three lines in a terminal on the computer where you use Claude Code, after the two lines at the top of this page. The first waits for a paste and shows nothing, so the key stays out of your shell's history:

```bash
read -rs KEY
claude mcp add --transport http --scope user hovimestari "https://$APP.fly.dev/mcp" --header "Authorization: Bearer $KEY"
unset KEY
```

`--scope user` makes it work in every project. The sheet's own **Copy the command** gives the same command with the key written out. If you run that one instead, it stays in your shell's history. Then clear the clipboard:

```bash
pbcopy < /dev/null
```

Check it:

```bash
claude mcp list
```

The list names `hovimestari` with the live address, connected. Start Claude Code and ask the first question in [step 3](#3-ask-the-first-question).

### 2b. Claude Desktop

Claude Desktop reaches the server through a small bridge it runs with Node.js, so Node.js must be on the computer. Under **Claude Desktop** the sheet says: "In Claude, open Settings, then Developer, then Edit Config. Add this to the file. If the file already has mcpServers, put the entry inside it. Save and restart Claude. It needs Node.js on your computer." Choose **Copy the entry** and do that. The entry holds your key, so the config file is as private as the key.

After the restart, a new chat lists `hovimestari` among its tools. Ask the first question in [step 3](#3-ask-the-first-question).

A connection added on Claude's website, as in step 2c, reaches Claude Desktop too, with no bridge and no Node.js. Use one or the other on a computer, not both.

### 2c. Claude on the web and the phone apps

Add the connection on Claude's website, `https://claude.ai`, in a browser. **Add custom connector** is on that website, under **Customize**. Claude Desktop and the phone apps then use the connection as it is.

1. On `https://claude.ai`, open **Customize**, then **Connectors**.
2. Choose **+ Add**, then **Add custom connector**.
3. Name it `Hovimestari`, and give the address the first command printed, `https://<APP>.fly.dev/mcp`. Choose **Continue**.
4. Claude shows the sign-in settings it detected. Choose **Continue**. The server's log shows a `401` and three `404` answers from this probe, which are normal, as [if it does not connect](#if-it-does-not-connect) says.
5. Under **Authentication**, choose **No sign in**.
6. Under **Request headers**, add one header. Its name is `Authorization`. Its value is `Bearer`, a space, and your key from the password manager.
7. Choose **Add**.

In a chat, choose **+** at the lower left, then **Connectors**, and switch **Hovimestari** on for that chat. On the phone, the same **+** menu in a chat lists it. Ask the first question in [step 3](#3-ask-the-first-question).

A free Claude account holds one custom connector.

### 3. Ask the first question

Ask:

> What did I eat yesterday?

Claude first reads your context, then yesterday. Its answer names what yesterday's Day tab shows, with the same figures, and says which entries were eaten and which only planned. Then try a change, if the key can make one:

> Plan 200 g of rahka for tomorrow.

Claude says what it will change and waits for your yes. After your yes, tomorrow's Day tab shows the planned entry, and Settings shows it under **Activity** on the key's row.

### If it does not connect

Read the server's log for the calls while you try again:

```bash
fly logs -a "$APP" | grep -E '/mcp|/\.well-known/'
```

- **`POST /mcp 401` while the connector is being added on Claude's website**: this one is normal. Before Claude uses the header, it probes the address for a sign-in method. The log shows one `POST /mcp 401`, and a `404` on each of `/.well-known/oauth-protected-resource/mcp`, `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`. Once the connector is added, Claude's calls carry the header and answer `200`.
- **`POST /mcp 401` once the connection is in use**: the key is not reaching the server as it should. Check that the header's value is `Bearer`, one space and the whole key, with nothing after it. A revoked or expired key gets 401 too, and Claude shows the server's answer: "This key was revoked." or "This key has expired. Create a new one in Settings."
- **`POST /mcp 403`**: the server refuses any request that names a web page as its origin. If this happens with Claude on the web, Anthropic's servers send such a header. Claude Code and Claude Desktop work meanwhile. Tell Claude, with the log line, because the server then needs a small change.
- **`POST /mcp 404`**: connected AI is switched off on the server. [Changing a secret](fly-backend.md#changing-a-secret) says how to switch it on.
- **No line at all**: the request never reached the server. Check the address ends in `/mcp` and names the live app.
- **Claude reads but cannot make changes**: the key reads only, or assistant changes are switched off on the server, which Settings then says on the key's row. Make a key with **Read and write**.

### A Claude Code session in the cloud

No key is ever committed to the repository. A Claude Code session in Anthropic's cloud that should use the live app gets a key of its own, made here, so revoking it stops that session alone. Give it to the session only through the secure form the session offers for keys, never in a chat message.

## Check it works

In Settings, under **Connected AI**, the key's row says when it was last used, within five minutes of the first question. With a key that can make changes, its row counts the changes Claude made, and **Activity** lists each one.

## Before production

- A key that can make changes expires after at most 90 days. Claude then answers that the key has expired. Make a new key and replace the old one where it was used.
- Revoke a key at once if it may have been seen by anyone. The assistant loses access on its next request.

Checked on 2026-12-02 against Claude's help article "Getting started with custom connectors using remote MCP".
