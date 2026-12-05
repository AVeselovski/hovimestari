# Move your data

This runbook copies the whole database of the app on your laptop into the empty live database, once, before the server's first deploy. Your account comes across with its password, every day, food, saved meal, recipe and target you made, and the Fineli foods exactly as your laptop has them. A clean-up then removes what must not go live: every other account on your laptop, every sign-in session, every reset link, every assistant key with its record of changes, and the ten-minute undo buffer. It can also change your account's address. Artur runs it as step 6 of [the go-live runbook](go-live.md), after the live database has passed its checks.

Your laptop's database is only read. The restore runs in one transaction, so a failed restore leaves the live database as empty as it was, and you run it again.

## Steps

The commands read `REPO`, `APP`, `CLUSTER`, `DB_USER`, `DB_NAME`, `LOCAL` and `YOU` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write. `LOCAL` is your account's address on your laptop and `YOU` the one you will sign in with live. They may be the same. In every new terminal, load the file and go to your clone first:

```bash
source ~/hovimestari-go-live.env
cd "$REPO"
```

Every SQL file below stops at its first error. **Any line that holds the word `error`, in capitals or in small letters, means the step failed, and the first such line names the cause.** Errors from the database read `ERROR:`. Errors from `psql` itself read `error:`.

### Before you start

- The live database has passed every check in [part 2 of the Fly runbook](fly-backend.md#part-2-the-database), and `CLUSTER` in the file holds its id.
- Docker Desktop is running, with your laptop's database in it.
- `psql --version` prints 17.6 or later, in the same shell that runs the steps below, as [the Fly runbook's first steps](fly-backend.md#before-you-start) say. The dump's first lines need it.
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

`git status --short` prints nothing on a clean clone. `pnpm db:up` may warn of orphan containers, such as `hovimestari-web-1`, that the repository's compose file does not define. The warning is harmless. The migrate command ends with no error. The dump in step 3 compares the database with this checkout once more and refuses one that is behind it or ahead of it.

### 2. Count what your laptop holds

```bash
docker compose exec -T db psql -X -U postgres -d hovimestari -v email="$LOCAL" -f - < scripts/go-live/counts.sql > ~/counts-local.txt
cat ~/counts-local.txt
wc -l < ~/counts-local.txt
```

The file holds 32 lines, one count each, such as `account: entries: 412`. The first lines count your account's rows, table by table, the grocery list's among them. Lines starting `shared:` count the Fineli foods and the products from Open Food Facts. Lines starting `cleaned:` count what the clean-up removes. The last two name the database changes applied, `migrations applied` and `latest migration`. The last command prints `32`.

If it answers "No account has the address" and an address, `LOCAL` in the file is not your laptop account's address. Fix it, load the file again and run this step again.

`~/counts-local.txt` holds counts and the dates of your first and last entry, nothing else. Step 7 compares it with the live database. You may delete it once step 7 matches.

### 3. Dump your laptop's database

```bash
scripts/go-live/dump-local.sh ~/hovimestari-local.sql
```

The dump runs `pg_dump` inside the database's own container, so it is the same Postgres 16 as the database it reads. It prints, each line starting `dump-local:`:

- the source, `database hovimestari in the compose service db`
- the `pg_dump` version, which starts `pg_dump (PostgreSQL) 16.`
- a `checkout:` line with the branch, the number of database changes this checkout has and the latest one
- a `database:` line with the number your database has applied. The two numbers are the same.
- `wrote` and the file's path, with its size in bytes and lines. It is a few megabytes or more, most of it the Fineli foods.

It refuses in a plain sentence and writes nothing when Docker is not running, the local database is not running, the database is behind this checkout or holds a change this checkout does not have, `pg_dump` is not version 16, or the file would land inside the repository. Each sentence says what to do. A line `note: this checkout is on` another branch means step 1's `git switch master` did not run: run step 1 again, then this step.

The file holds your password hash and your whole food log. Only your user can read it. [Keep the dump safe](#8-keep-the-dump-safe) says when it goes.

### 4. Check the live database is empty

Run the checks once more. They change nothing.

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/checks.sql
```

It worked when eleven lines start `OK`, two lines start `INFO`, and the last line reads "All checks read OK. The database is ready for the restore.". The lines are the ones [part 2 of the Fly runbook](fly-backend.md#part-2-the-database) shows. The first names the version of your `psql`, the one step 5 restores with when it runs in this same terminal.

When the first line reads `STOP  psql version:`, your `psql` is too old to read the dump, and no other check runs. Put the `psql` from Homebrew's `libpq` first on your path, as [the Fly runbook's first steps](fly-backend.md#before-you-start) do, check it with `psql --version`, and run this step again in that terminal.

If another line starts `STOP`, the output ends with an `ERROR` line, "A check above reads STOP. Do not restore until it reads OK.", and a `CONTEXT` line after it. When the `STOP` is on `extensions pg_trgm and unaccent`, `schema drizzle` or `objects of its own in schema public`, the database holds an earlier restore: [start over](#start-over) first. Any other `STOP`: stop and tell Claude, with the output.

### 5. Restore into the live database

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f ~/hovimestari-local.sql -- -q --single-transaction
echo "exit $?"
```

`fly mpg connect` runs your `psql` through a tunnel to the database and stops at the first error. `--single-transaction` makes the whole restore one transaction. A dump of a few megabytes takes under a minute, the tunnel included.

It worked when the last line reads `exit 0` and **no line holds the word `error`**, in capitals or in small letters. A few result rows are normal and harmless: a `set_config` column with an empty row, and `setval` rows with numbers.

It failed when the last line reads an exit other than `0`, or any line holds `error`. On a failure Fly also prints an exit status, such as `Error: exit status 3`. **The first line that holds `error` is the cause.** It reads `ERROR:` when the database refused, and `error:` when `psql` itself did, such as `invalid command \restrict`. The transaction rolled back, so the live database is empty again. Find the cause in [If the restore is refused](#if-the-restore-is-refused), fix it, and run this step again.

### 6. Clean up

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/after-restore.sql -- -v keep_email="$LOCAL" -v new_email="$YOU"
```

It keeps the account with the address `LOCAL`, deletes every other account with all of its rows, empties the tables of sessions, reset links, assistant keys, their record of changes and the undo buffer, and sets the kept account's address to `YOU` in lower case. It runs in one transaction.

It worked when it prints four tables. The first repeats the two addresses you gave, under `keep_email` and `new_email`. The second has six rows, each a `what` and a `deleted` count: other accounts with all their rows, sessions, password reset links, assistant connections, recorded assistant changes and entries in the undo buffer. The third has one row: `account_kept` is your live address, `has_password` is `t` and `accounts` is `1`. The last, under `next_time`, reads "To run it again, give the new address as both keep_email and new_email.".

If `account_kept` is not the address you meant, run this step again with `keep_email` set to the address it printed and `new_email` set to the right one.

A refusal is one `ERROR` line that says "Nothing was changed.", and changes nothing:

- "No account has the address" and the address: `LOCAL` is not the address in your laptop's app. Fix it in the file, load it again and run this step again. After a run that worked, the address is `YOU`: to run it again, give `YOU` as both values.
- "has no password, and the live app signs in with a password only": add a password in your laptop's app as [before you start](#before-you-start) says, then [start over](#start-over) and run steps 3 to 6 again, because the dump holds the account as it was.
- "is not an email address": `YOU` has a typing error. Fix it, load the file again and run this step again.
- "Deleting the other accounts would also remove" some rows of the account you keep: stop and tell Claude, with the line.
- "Give the address of the account to keep" or "Give the address for the live app": the value did not reach `psql`. Run the file as [If a value does not arrive](#if-a-value-does-not-arrive) says.

### 7. Compare the counts

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/counts.sql -- -v email="$YOU" > ~/counts-live.txt
grep '^cleaned:' ~/counts-live.txt
diff <(grep -E '^(account|shared|cleaned|migrations applied|latest migration): ' ~/counts-local.txt) \
     <(grep -E '^(account|shared|cleaned|migrations applied|latest migration): ' ~/counts-live.txt) \
  | grep '^[<>]' | grep -v '^[<>] cleaned: '
```

It worked when:

- the `grep '^cleaned:'` line shows `cleaned: accounts: 1` and a `0` on each of the other five,
- the last command prints nothing.

The last command compares the two files line by line and leaves out the `cleaned:` lines, which differ by design. So every count of your account, every count of foods and the two lines of database changes are the same on both sides. Any line it prints means the copy is not what your laptop holds. Tell Claude, with both files, before you go on. If the first command answers "Give the account's address", run it as [If a value does not arrive](#if-a-value-does-not-arrive) says.

### 8. Keep the dump safe

The dump is `~/hovimestari-local.sql`, outside the repository, readable by your user only. It holds your password hash and your whole food log.

- Never commit it, upload it, attach it to an issue or a chat, or put it in a synced folder.
- Keep it until the live app has been in use for a week and you have made your own [backup of the live database](fly-backend.md#backing-up-to-your-laptop). It is your copy of the day you went live until then.
- Then delete it, with the count files:

  ```bash
  rm ~/hovimestari-local.sql ~/counts-local.txt ~/counts-live.txt
  ```

Your laptop's database is unchanged by all of this. Assistant keys made on your laptop never work on the live app, because the clean-up deleted them there. Make new ones in the live app's Settings.

### Start over

When a restore went in but holds the wrong content, empty the live database and run steps 4 to 7 again. Typical causes: a dump taken before step 1, the wrong address set, or an account without a password. If the dump itself was wrong, make it again with step 3 first.

Every Fly database is called `fly-db`, so check that `CLUSTER` is the right one. The row with this id must name `hovimestari-db`:

```bash
fly mpg list --org personal
```

Then:

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME" -f scripts/go-live/start-over.sql -- -v confirm="$DB_NAME"
```

It worked when it prints "The database is empty again. Run checks.sql next, then the restore.". It drops what the restore made and leaves Fly's own extensions in place. Step 4's checks then read OK again.

A refusal ends with "Nothing was changed.":

- "This is database" one name "and confirm names" another: `confirm` must name the database the command connects to, `DB_NAME`.
- "holds objects but not the app's tables. It is not the app's database.": the cluster is not the app's. Check `CLUSTER`.
- "The role" and "does not own": the restore was made by another role. Stop and tell Claude, with the line.
- "Name the database to empty": the value did not reach `psql`. Run the file as [If a value does not arrive](#if-a-value-does-not-arrive) says.

Never run it on your laptop's database, which is the only copy.

If the server is already deployed, it answers errors while the database is empty, which harms nothing. After step 7 matches, restart it so it starts clean on the new copy:

```bash
fly apps restart "$APP"
```

### If a value does not arrive

The clean-up, the counts and the start-over each take values through `-v` after `--`, which `fly mpg connect` hands to `psql`. If a value does not arrive, the file refuses with a sentence that asks for it, such as "Give the address for the live app", and changes nothing. Then open a database prompt, from your clone:

```bash
fly mpg connect "$CLUSTER" --username "$DB_USER" --database "$DB_NAME"
```

At the prompt, set the values with your own addresses in place of the examples, then run the file. Type each line and press Enter before the next. If a table ends in `(END)`, press `q`. After a refusal, type `\q` and open the prompt again before you try once more, because the refused run leaves its transaction open until you quit. For the clean-up:

```text
\set keep_email 'test@example.com'
\set new_email 'you@example.com'
\i scripts/go-live/after-restore.sql
\q
```

For the counts, the second line writes them to the file step 7 compares:

```text
\set email 'you@example.com'
\o ~/counts-live.txt
\i scripts/go-live/counts.sql
\o
\q
```

For the start-over, after checking `CLUSTER` as that section says:

```text
\set confirm 'fly-db'
\i scripts/go-live/start-over.sql
\q
```

Each prints what its step says. Then go on with the next step as written.

### If the restore is refused

The first line that holds `error`, in any case, names the cause. Each of these leaves the live database empty.

| The first error says                                                                         | Why                                                      | What to do                                                                                                                                                      |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `invalid command \restrict`                                                                  | the `psql` this shell runs is older than 17.6            | put libpq's `psql` first on this shell's path, as [the Fly runbook's first steps](fly-backend.md#before-you-start) do, check `psql --version`, run step 5 again |
| `unrecognized configuration parameter "transaction_timeout"`                                 | the dump was made by a `pg_dump` newer than 16           | make the dump with step 3's script, which uses the container's own `pg_dump`                                                                                    |
| `already exists`                                                                             | the live database is not empty                           | [start over](#start-over), then step 4                                                                                                                          |
| `permission denied to create extension`, `permission denied for database` or `schema public` | the role lacks a privilege the checks should have caught | stop and tell Claude, with the output of step 4                                                                                                                 |
| `must be owner of extension`                                                                 | the dump holds a comment on an extension                 | make the dump with step 3's script, then stop and tell Claude if it repeats                                                                                     |
| `role "postgres" does not exist`                                                             | the dump names owners                                    | make the dump with step 3's script                                                                                                                              |
| `could not translate host name`, a timeout, or `connection refused`                          | the tunnel to Fly did not open                           | check `fly auth whoami`, wait a minute, run step 5 again                                                                                                        |

Refused for a reason not in this table, after a second try: go live without your data for now, as [going live with an empty account](go-live.md#going-live-with-an-empty-account-instead) says, and tell Claude, with the first line that holds `error`.

## Check it works

After the server's first deploy, step 9 of [the go-live runbook](go-live.md) is the proof. You sign in on the live app with `YOU` and the password you use on your laptop, and last week reads as it does in your laptop's app.

## Before production

- Delete the dump and the count files when [keep the dump safe](#8-keep-the-dump-safe) says.
- This runbook is for an empty live database only. Once the live app is in use, never run it again: a restore over live data would replace it. Moving data into a live database that already holds other accounts needs a tool Claude has not built.

Checked on 2026-11-30 against Fly's references for `fly mpg connect` and `fly mpg list`, and its pages on importing data into Managed Postgres and on its extensions.
