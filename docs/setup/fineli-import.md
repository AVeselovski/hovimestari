# Fineli import

This runbook loads a Fineli release into the food catalogue, first on your own machine and then on Fly. Artur runs it by hand, once per new Fineli release. Going live needs no import, because [moving your data](move-your-data.md) brings your laptop's catalogue as it is. Fineli is the Finnish food composition database of the Finnish Institute for Health and Welfare (THL), published as open data under the Creative Commons Attribution 4.0 licence. The import is safe to repeat: a second run of the same release changes nothing. How the import treats each food is in [the foods feature doc](../features/foods.md#the-fineli-import).

## Steps

1. Download the release in a browser. Fineli's site refuses scripts, so curl and similar tools get an error page. Open `https://fineli.fi/fineli/en/avoin-data`, the open data page. Under "Download Fineli Open Data packages" it lists three zips. Take "Basic package 2", the one with 74 food components, a zip of about 1.9 MB. The import is built and tested on that package. Note the release number or date the page shows.

   The other two zips hold fewer food components, and the import is not tested on them. "Basic package 1" has 55 and "Ingredients for food industry" has 40. The "Download CSV" button on the foods page, `https://fineli.fi/fineli/en/elintarvikkeet`, gives a different export, and the import cannot read it.

2. Unzip it into `apps/backend/data/fineli/`, from the repository root. The folder is ignored by git. Empty it first, so no file from an earlier release stays behind. Replace the zip's path with where your browser saved it:

   ```bash
   rm -rf apps/backend/data/fineli
   mkdir -p apps/backend/data/fineli
   unzip ~/Downloads/fineli-open-data.zip -d apps/backend/data/fineli
   ls apps/backend/data/fineli
   ```

   The listing must show `food.csv`, `foodname_FI.csv`, `foodname_EN.csv`, `component_value.csv`, `foodaddunit.csv` and `descript.txt` directly in the folder. `descript.txt` gives the release number in the report. If the zip put the files in a subfolder, move them up one level, because the steps below read them from this folder.

   The listing also shows `contribfood.csv` when the release has it. That file holds Fineli's recipes, and the import reads its recipe counts from it. A folder without it takes the counts of release 18 that the repository holds.

3. Prepare the local backend and its database, from the repository root. `pnpm env:init` writes `apps/backend/.env`, which holds the `DATABASE_URL` the import uses, and never overwrites a file that exists. The migrations read constants from the shared types package, so it is built first. [The local development runbook](local-development.md) explains each step.

   ```bash
   pnpm install
   pnpm env:init
   pnpm --filter @hovimestari/types build
   pnpm db:up
   pnpm --filter @hovimestari/backend db:migrate
   ```

4. Do a dry run. It reads the release, works out every change and writes nothing:

   ```bash
   pnpm --filter @hovimestari/backend fineli:import --dry-run
   ```

   pnpm prints two lines starting with `>` before the command's own output. Read the report under them. It starts with "Fineli import from" and the folder, and ends with "Dry run: nothing was written." and the credit to Fineli and THL. If the import stops instead, the line under pnpm's two lines starts with "Fineli import stopped." or "Fineli import failed." and says what went wrong. pnpm then adds its own `ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL` lines with the exit status, which you can ignore. [If the import stops](#if-the-import-stops) says what each message means.

5. Import for real:

   ```bash
   pnpm --filter @hovimestari/backend fineli:import
   ```

   The report ends with "Written to the database." and the credit. The command then runs `VACUUM ANALYZE foods`, so search uses its index straight away. On release 18, in a development container, the import took about three seconds and used at most 160 MB of memory.

6. Read the report closely. It lists:

   - the release number from `descript.txt`, and the encoding each file was read in,
   - how many of the foods read were added, changed, unchanged, brought back, retired because the name now starts with "(arc)", or left out, and a last line that adds these up to the number read,
   - every food left out, with the reason, such as a food with no protein value,
   - the catalogue foods it retired: those no longer in the release, and, named one by one, those the release still lists but without usable values,
   - how many household measures were added, changed, unchanged and removed, and how many were left out for each reason,
   - the recipe counts: where they came from, how many foods have one, the five foods most recipes use, and how many stored counts changed,
   - how many foods have Fineli's classes, and for each grocery aisle how many foods and recipe uses it holds,
   - how many foods had their name changed in case only and in nothing else, as "Names changed in case only",
   - every food whose Finnish name changed in more than case under the same Fineli id, as "Renamed under the same id",
   - the credit to Fineli and THL that the licence asks for.

   Some releases write every food name in capitals. The import stores those names in sentence case, so "KANANMUNA, KEITETTY" reads "Kananmuna, keitetty". An import over a catalogue that holds such names in capitals rewrites each of them once. That run counts them under "Names changed in case only", lists none of them as renamed, and counts each food under "Changed". A food whose name starts with "(ARC)" and was imported live is retired in the same run, and counted on the report's "(arc)" line.

   The recipe counts block starts with one of two lines:

   ```text
   Recipe counts: from contribfood.csv in the folder (10797 rows read)
   Recipe counts: committed counts of release 18.0. The folder has no contribfood.csv and is release 20.0
   ```

   The first is a folder with its own recipe file. The second is a folder without one, which takes the counts of release 18.0 by Fineli id. It ends with the folder's release number as `descript.txt` gives it, or with "an unnamed release" when `descript.txt` gives none.

   A folder with its own recipe file prints one more line under the first, "Recipe rows left out as water or salt". A recipe's food count leaves out its water and salt, which `food.csv` marks in its `IGCLASS` column as `WATER` and `SALT`. Release 18 leaves out 1,847 of its 10,797 rows. A 0 on this line, or a figure far below a tenth of the rows, means the release marks water and salt with other words. The import still runs, and every recipe with water or salt then counts one food too many. Say so before anything is built on the counts. To use the counts of release 18.0 meanwhile, move `contribfood.csv` out of the folder and run the import again.

   The next line holds two figures. "Foods with a count" says how many of the foods read have a count. "Counts for ids not in this release" says how many ids the counts name that this release does not list. With the committed counts on a later release, those are foods of release 18 that the release in the folder lacks. Then come the five "Most used" foods, each with the number of recipes that use it. On release 18 they read:

   ```text
   Most used:
     Ruokasuola, jodioitu 1081
     Vesi, vesijohtovesi 689
     Ruoanvalmistusrasva, keskiarvo 546
     Jauho, vehnäjauho, puolikarkea 463
     Sipuli, keltasipuli 463
   ```

   Read the five names. They should be kitchen staples, such as salt, water, a cooking fat, flour, onion, the shelled egg, sugar and light milk. This matters most with the committed counts, because they are release 18's and land on this release's foods by Fineli id. The figures are then the ones above, so check that each still stands beside the same food: 1081 beside iodised salt, 689 beside tap water, 546 beside the cooking fat, and 463 beside both the wheat flour and the yellow onion. A line is missing only when this release lacks that food, and the next most used food then takes the fifth place. A name that is not a staple means an id now names another food. Stop there and say so, because the counts are then on the wrong foods. With the committed counts the import makes part of this check itself: above "Most used", one line reads "The most used foods of release 18 have the same names in this release.", or a line that starts "Warning:" is followed by one line for each id that this release names differently or lacks. The check covers the ten most used foods of release 18. The import goes on either way, so read a warning before you run without `--dry-run`.

   The last line of the block, "Stored counts changed", says how many foods already in the catalogue got a new count. Each of them is also counted under "Changed", unless the same run counts it as back after being retired or as retired for "(arc)". The first import onto a catalogue that has no counts yet changes a few thousand foods this way, 2,556 on release 18. A new count alone never lists a food as renamed or retired.

   The grocery block follows the recipe counts. Its first line is "Foods given a class:" with two counts: the foods that have one of Fineli's classes, then all the foods kept, which are the foods read less those left out. The two should be equal or nearly so. Then comes "Grocery aisles:" and one line per aisle, each indented by two spaces, in this order: Fruit and vegetables, Bread, Meat and fish, Dairy and eggs, Frozen, Pantry, Drinks and Other. Each line gives the aisle's name, how many foods it holds and how many recipe uses, in this shape:

   ```text
   Foods given a class: <foods with a class> of <foods kept>
   Grocery aisles:
     Fruit and vegetables <foods> foods, <uses> recipe uses
   ```

   A count of one reads "1 food" or "1 recipe use". The grocery list puts each Fineli food in an aisle by its classes. Other should hold a small share of the recipe uses. When most foods land in Other, or "Foods given a class" reads 0 of the foods kept, the release names its classes differently. Say so before anyone relies on the list's aisles. The import still runs, and the list then shows those foods under Other.

   Check each renamed food is still the same food. Fineli's id is how the import recognises a food, so if THL ever gave an old id to a different food, the catalogue would change that food's name and figures under every entry that points at it.

7. Run the same command again. The report must show nothing added, changed or removed.

8. Import on Fly. The Fly commands below read `APP`, `CLUSTER`, `DB_USER` and `DB_NAME` from `~/hovimestari-go-live.env`, which [the go-live runbook](go-live.md#your-choices-once) has you write, so load it and go to your clone first, with `source ~/hovimestari-go-live.env` and `cd "$REPO"`. The backend image holds the built command, so the release is copied to the machine and imported there, and the database password never leaves Fly. Make a folder on the machine, then copy into it the five files the import needs and `descript.txt`, which holds the release number. Copy `contribfood.csv` too when the local folder has it. The folder on Fly must hold the same files as the local one. If only one of them has `contribfood.csv`, the two databases take their recipe counts from different sources. `fly ssh sftp shell` opens a prompt that takes `put` commands:

   ```bash
   fly ssh console -a "$APP" -C "mkdir -p /tmp/fineli"
   cd apps/backend/data/fineli
   fly ssh sftp shell -a "$APP"
   ```

   At the prompt, type these one line at a time. The last one only when the local folder has `contribfood.csv`. Then press Ctrl+D to leave:

   ```text
   put descript.txt /tmp/fineli/descript.txt
   put food.csv /tmp/fineli/food.csv
   put foodname_FI.csv /tmp/fineli/foodname_FI.csv
   put foodname_EN.csv /tmp/fineli/foodname_EN.csv
   put component_value.csv /tmp/fineli/component_value.csv
   put foodaddunit.csv /tmp/fineli/foodaddunit.csv
   put contribfood.csv /tmp/fineli/contribfood.csv
   ```

   Back in your terminal, return to your clone:

   ```bash
   cd "$REPO"
   ```

9. Do a dry run on Fly, then the import, and read each report as in step 6:

   ```bash
   fly ssh console -a "$APP" -C "node /app/apps/backend/dist/scripts/fineliImport/index.js /tmp/fineli --dry-run"
   fly ssh console -a "$APP" -C "node /app/apps/backend/dist/scripts/fineliImport/index.js /tmp/fineli"
   ```

   The command reads `DATABASE_URL` from the machine's secrets. If it answers "DATABASE_URL is not set", the database is not attached to the app: see [part 3 of the Fly runbook](fly-backend.md#part-3-the-secrets-and-the-first-deploy).

10. Remove the copy from the machine:

    ```bash
    fly ssh console -a "$APP" -C "rm -rf /tmp/fineli"
    ```

### If the import stops

The command answers exit code 1, says "Fineli import stopped." and writes nothing when:

- A file or a column is missing. The message names the file, the column and the columns it found. A new release may have renamed a file or a column. The importer reads files and columns by name, so a rename needs a change in `apps/backend/src/scripts/fineliImport/readRelease.ts` for the five files every release has, and in `recipeFile.ts` beside it for `contribfood.csv`.
- `contribfood.csv` is in the folder and cannot be used. Every such message ends with "To import with the committed counts of release 18.0 instead, move contribfood.csv out of the folder." Move it out and run the command again. The message starts with one of these:
  - "contribfood.csv has no FOODID column" or "no CONFDID column", with the columns it found. The release names the columns differently.
  - "food.csv has no IGCLASS column". The recipe file needs that column to tell water and salt from foods.
  - "contribfood.csv has a header row and no recipe rows", or "contribfood.csv is empty. It has no header row." The file is cut off.
  - "contribfood.csv row" and a number, then "has FOODID" or "has CONFDID" and a value "which is not a number". That row is damaged or the file is not Fineli's.
  - "contribfood.csv could not be read", with the reason, such as a row with too few values.
- The database lacks a table or a column the import reads. The message says "its migrations have not all been run" and "Nothing was written.", and ends with what Postgres said, which names the missing table or column. A dry run stops the same way. Run `pnpm --filter @hovimestari/backend db:migrate` from the repository root, then the import again. On Fly a deploy runs the migrations, so deploy the app before the import.
- A file does not look separated by semicolons. Fineli's files are, so the file is not the one the import expects.
- A file is UTF-8 with some bytes that are not. The message names the file and the first bad line. The file was damaged on the way, so download and unzip the release again.
- The release would retire more than 10 % of the Fineli foods in the catalogue. A wrong folder or a cut-off file looks exactly like that. Check the folder first. If THL really dropped that many foods, run the command again with `--allow-retire`.
- The release would rename more than 5 % of the Fineli foods in the catalogue, and more than ten. A file read in the wrong encoding looks like that: every name with å, ä or ö changes. The message shows three of the renames. If they read correctly and THL really renamed that many foods, run the command again with `--allow-rename`.

It answers exit code 1 and says "Fineli import failed. Most likely nothing was written." with the database's message when the database fails during the import, for example when the connection drops. The import runs in one transaction, so a failure rolls it back. The one exception is a connection lost while the transaction commits, which leaves the outcome unknown. A dry run shows the catalogue as it is now: it reports nothing to add or change when the import did get written. Run the import again once the database answers. It is safe to repeat.

It says "The import was written. Refreshing statistics failed:" with the database's message, and answers exit code 3, when the import was written but `VACUUM ANALYZE foods` failed. The report above that line is true. Search works but may scan the whole table until the next run or the database's own autovacuum. Run the same import again: it changes nothing and refreshes the statistics.

A wrong option or two folders answer exit code 2 with the usage line.

### When to run the import again

Run the import again after an update of the app that changes what the import reads or stores, such as the recipe counts or Fineli's classes, which the grocery list reads for its aisles. The release already in the folder is the one to import, so steps 1 and 2 are skipped. After pulling the update:

1. Run the commands of step 3. The last of them runs the migrations. Such an update can bring one, and the import stops on a database that lacks it.
2. Do the dry run of step 4, and read its recipe counts block and its grocery block as step 6 says.
3. Import for real, as in step 5. This run reports the foods it rewrote under "Changed". The first run on a catalogue without classes counts about every Fineli food there.
4. Run the import once more, as in step 7. This run changes nothing, and its grocery block prints the same counts as the run before.

Do the same on Fly with steps 8 to 10, after the update is deployed there.

## Check it works

Look at one food in the database. On your machine, from the repository root:

```bash
docker compose exec db psql -U postgres -d hovimestari -c "SELECT name, energy_kcal, protein_g FROM foods WHERE fineli_id = 858;"
docker compose exec db psql -U postgres -d hovimestari -c "SELECT p.fineli_unit, p.grams FROM food_portions p JOIN foods f ON f.id = p.food_id WHERE f.fineli_id = 858;"
```

In release 18, Fineli id 858 is "Kananmuna, kuoreton", a hen's egg, with `134.17` kcal and `12.610` g protein per 100 g. Its measures include `KPL_M`, a medium egg, at `55.0` g. A release that writes its names in capitals gives every name in sentence case here too, never in capitals.

Look at the recipe counts of the same food:

```bash
docker compose exec db psql -U postgres -d hovimestari -c "SELECT name, fineli_recipe_uses, fineli_recipe_foods FROM foods WHERE fineli_id IN (858, 1561);"
```

With the counts of release 18, 858 has `395` uses and no recipe of its own, so its second figure is empty. Fineli id 1561 is "Kaurapuuro, vesi, suolaton", an oat porridge made of oats and water, with `0` uses and `1` food in its recipe.

On Fly, open [a database prompt](fly-backend.md#a-database-prompt) and type the same queries there.

## Before production

- The importer's tests run on release 18 (2015). Release 20 of Basic package 2 has been imported on a local machine. Before the first import of a release on Fly, do the dry run there and compare its report with the local one. A large difference is worth understanding before the real run. Release 18's report reads 4,058 foods read, 8 left out and 27 named "(arc)". Release 20's local report reads 4,238 foods read, 6 left out, 76 named "(arc)" and none renamed. Its folder holds `contribfood.csv`, so its recipe counts come from the release: 11,138 rows read, 1,919 left out as water or salt, and 2,644 foods with a count.
