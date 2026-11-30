# Move your data

This runbook copies the whole database of the app on your laptop into the empty live database, once, before the server's first deploy. Your account comes across with its password, every day, food, saved meal, recipe and target you made, and the Fineli foods exactly as your laptop has them. A clean-up then removes what must not go live: every other account on your laptop, every sign-in session, every reset link, every assistant key with its record of changes, and the ten-minute undo buffer. It can also change your account's address. Artur runs it as step 6 of [the go-live runbook](go-live.md), after the live database has passed its checks.

Your laptop's database is only read. The restore runs in one transaction, so a refusal leaves the live database as empty as it was, and you run it again.

## Steps

The commands read `REPO`, `APP`, `CLUSTER`, `DB_USER`, `DB_NAME`, `LOCAL` and `YOU` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. `LOCAL` is your account's address on your laptop and `YOU` the one you will sign in with live. They may be the same. In a new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

### Before you start

- The live database has passed every check in [part 2 of the Fly runbook](fly-backend.md#part-2-the-database).
- Docker Desktop is running, with your laptop's database in it.
- `psql --version` prints 17.6 or later, or any 18, as [the Fly runbook's first steps](fly-backend.md#before-you-start) set up.
- Your laptop's account has a password. The live app has no Google sign-in, so an account without one could not sign in. In your laptop's app, open Settings: **Password** reads "Set". If it reads "Not set", choose **Add password** there first.

### 1. Bring your laptop's database up to master

The live server runs the code on `master`, so your laptop's database must hold exactly the database changes `master` has, no fewer and no more.

```bash
git switch master
git pull
git status --short
pnpm install
pnpm --filter @hovimestari/types build
pnpm db:up
pnpm --filter @hovimestari/backend db:migrate
```

`git status --short` prints nothing on a clean clone. Then compare the changes your database has applied with the ones `master` lists:

```bash
docker compose exec -T db psql -U postgres -d hovimestari -At -c 'SELECT count(*), max(created_at) FROM drizzle.__drizzle_migrations'
git show origin/master:apps/backend/drizzle/migrations/meta/_journal.json \
  | node -e 'const e = JSON.parse(require("fs").readFileSync(0, "utf8")).entries; console.log(`${e.length}|${e.at(-1).when}`)'
```

The two lines must be the same: a count and a long number, such as `13|1795604585707`. Note the count, because the live database must show it after the restore too. When your database's line is larger, it holds a change from a branch that never reached `master`, and that change would go live with your data. When it is smaller, the migrate command did not run to the end. Either way, stop and tell Claude, with both lines.

### 2. Count what your laptop holds

<!-- CONFIRM: slice M -->

```bash
mkdir -p -m 700 ~/hovimestari-move
docker compose exec -T db psql -U postgres -d hovimestari -v email="$LOCAL" -f - < scripts/go-live/counts.sql | tee ~/hovimestari-move/counts-local.txt
```

<!-- CONFIRM: slice M -->

It prints how many rows your account holds in every table, the foods by where they come from, and the tables the clean-up empties. The same output is saved in `~/hovimestari-move/counts-local.txt` for step 7. If it says no account has the address, `LOCAL` in the file is not your laptop account's address.

### 3. Dump your laptop's database

The dump runs inside the database's own container, so `pg_dump` is the same Postgres 16 as the database it reads.

<!-- CONFIRM: slice M -->

```bash
scripts/go-live/dump-local.sh > ~/hovimestari-move/hovimestari-local.sql
grep -c 'PostgreSQL database dump complete' ~/hovimestari-move/hovimestari-local.sql
ls -lh ~/hovimestari-move/hovimestari-local.sql
```

The `grep` prints `1`, and the file is a few megabytes or more, most of it the Fineli foods. A `0` means the dump stopped part way: check Docker is running and run the dump again.

The file holds your password hash and your whole food log. [Keep the dump safe](#8-keep-the-dump-safe) says where it lives and when it goes.

### 4. Check the live database is empty

Run the checks once more. They change nothing.

<!-- CONFIRM: slice M -->

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/checks.sql
```

Every line reads as in [part 2 of the Fly runbook](fly-backend.md#part-2-the-database), with `tables` at `0` and `plpgsql` the only extension. If either is not so, the database is not empty: [start over](#start-over) first.

### 5. Restore into the live database

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f ~/hovimestari-move/hovimestari-local.sql -- -q --single-transaction
echo "exit $?"
```

It takes a minute or two. `fly mpg connect` runs your `psql` through a tunnel to the database, stops at the first error, and `--single-transaction` makes the whole restore one transaction.

It worked when the last line reads `exit 0` and **no line contains `ERROR`**. A few result rows are normal and harmless: a `set_config` column with an empty row, and several `setval` rows with numbers.

It failed when any line contains `ERROR`, or the command ends with `Error: exit status 3` and `exit 1`. **The first `ERROR` line is the cause.** The lines after it are echoes of the same failure. The transaction rolled back, so the live database is empty again. Find the cause in [If the restore is refused](#if-the-restore-is-refused), fix it, and run this step again.

### 6. Clean up

<!-- CONFIRM: slice M -->

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/after-restore.sql -- -v keep_email="$LOCAL" -v new_email="$YOU"
```

<!-- CONFIRM: slice M -->

It keeps the account with the address `LOCAL`, deletes every other account with all of its rows, empties the five tables of sessions, reset links, assistant keys, their record of changes and removed entries, and sets the kept account's address to `YOU` in lower case. It ends with one row: your address, and `has_password` `t`.

A refusal changes nothing and says why:

- "No account has the address" and the address: `LOCAL` is not the address in your laptop's app. Fix it in the file, load it again and run this step again.
- "is not an email address": `YOU` has a typing error. Fix it and run this step again.
- An account without a password is refused, with a message telling you to add a password on your laptop. Add it in your laptop's app as [before you start](#before-you-start) says, then [start over](#start-over) and run steps 3 to 6 again, because the dump holds the account as it was.

A second run after a run that worked refuses with "No account has the address" when `YOU` differs from `LOCAL`, because the address has changed. Nothing is changed by it.

### 7. Compare the counts

<!-- CONFIRM: slice M -->

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/counts.sql -- -v email="$YOU" | tee ~/hovimestari-move/counts-live.txt
diff ~/hovimestari-move/counts-local.txt ~/hovimestari-move/counts-live.txt
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -c 'SELECT count(*), max(created_at) FROM drizzle.__drizzle_migrations'
```

It worked when:

- every count for your account and every count of foods is the same on both sides,
- the live database has one user,
- the five cleared tables read `0` live,
- the last command shows the same count and number as step 1.

`diff` prints only the lines that differ: the number of users, the cleared tables, and the address when `YOU` differs from `LOCAL`. Any other line that differs means the copy is not what your laptop holds. Tell Claude, with both files, before you go on.

### 8. Keep the dump safe

The dump and the count files are in `~/hovimestari-move`, which only your user can read. The dump holds your password hash and your whole food log.

- Never commit it, upload it, attach it to an issue or a chat, or put it in a synced folder.
- Keep it until the live app has been in use for a week and you have made your own [backup of the live database](fly-backend.md#backing-up-to-your-laptop). It is your copy of the day you went live until then.
- Then delete the folder:

  ```bash
  rm -r ~/hovimestari-move
  ```

Your laptop's database is unchanged by all of this. Assistant keys made on your laptop never work on the live app, because the clean-up deleted them there. Make new ones in the live app's Settings.

### Start over

When a restore went in but holds the wrong content, empty the live database and run steps 3 to 7 again. Typical causes: a dump taken before step 1, the wrong account kept, the wrong address set, or an account without a password.

<!-- CONFIRM: slice M -->

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/start-over.sql
```

<!-- CONFIRM: slice M -->

It drops everything the restore made and leaves the database as `fly mpg create` made it. Step 4's checks then show `tables` at `0` again.

If the server is already deployed, it answers errors while the database is empty, which harms nothing. After step 7 matches, restart it so it starts clean on the new copy:

```bash
fly apps restart "$APP"
```

### If the restore is refused

The first `ERROR` line names the cause. Each of these leaves the live database empty.

| The first error says                                                                         | Why                                                      | What to do                                                                          |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `invalid command \restrict`                                                                  | `psql` is older than 17.6                                | `brew upgrade libpq`, open a new terminal, check `psql --version`, run step 5 again |
| `unrecognized configuration parameter "transaction_timeout"`                                 | the dump was made by a `pg_dump` newer than 16           | make the dump with step 3's script, which uses the container's own `pg_dump`        |
| `already exists`                                                                             | the live database is not empty                           | [start over](#start-over), then step 4                                              |
| `permission denied to create extension`, `permission denied for database` or `schema public` | the role lacks a privilege the checks should have caught | stop and tell Claude, with the output of step 4                                     |
| `must be owner of extension`                                                                 | the dump holds a comment on an extension                 | stop and tell Claude                                                                |
| `role "postgres" does not exist`                                                             | the dump names owners                                    | make the dump with step 3's script                                                  |
| `could not translate host name`, a timeout, or `connection refused`                          | the tunnel to Fly did not open                           | check `fly auth whoami`, wait a minute, run step 5 again                            |

Refused for a reason not in this table, after a second try: go live without your data for now, as [the go-live runbook](go-live.md#if-something-goes-wrong) says, and tell Claude, with the first `ERROR` line.

## Check it works

After the server's first deploy, step 10 of [the go-live runbook](go-live.md) is the proof. You sign in on the live app with `YOU` and the password you use on your laptop, and last week reads as it does in your laptop's app.

## Before production

- Delete `~/hovimestari-move` when [keep the dump safe](#8-keep-the-dump-safe) says.
- This runbook is for an empty live database only. Once the live app is in use, never run it again: a restore over live data would replace it. Moving data into a live database that already holds other accounts needs a tool Claude has not built.

Checked on 2026-11-30 against Fly's references for `fly mpg connect` and `fly mpg list`, and its page on importing data into Managed Postgres.
