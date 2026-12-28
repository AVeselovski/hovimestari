# @hovimestari/backend

The REST API behind the web app: Node.js and Express 5 in TypeScript, Drizzle ORM on PostgreSQL 16, JWT sessions, optional Google OAuth 2.0 and optional email through Resend. Feature behaviour lives in the [feature docs](../../docs/features.md). This README covers the source layout, the endpoints, the database, tests and deployment.

## Source structure

```text
src/
├── index.ts                    Entry point: the last-resort handlers, the HTTP server, its keep-alive timeouts and the stats log
├── app.ts                      The Express app: the request log, /mcp while MCP_ENABLED, CORS, the JSON parser, Google when configured, /livez, /health, the routes, the error handler
├── db/
│   ├── index.ts                Drizzle client, the pg pool and its settings, poolStats()
│   ├── types.ts                Db, the database or a transaction, and Tx, a transaction only, for code that holds a lock
│   └── schema/
│       ├── index.ts            Re-exports every table
│       ├── assistantConnections.ts  assistant_connections: a user's connection keys, stored as hashes, with access, expiry, last use and revocation
│       ├── assistantChanges.ts  assistant_changes: the record of an assistant's changes, with the ids it touched and the request key
│       ├── users.ts            Accounts, with the sign-in method and lower-case email CHECKs, the food-name language, the time zone, the grocery store, when the first run was passed, and what the gap's list leaves out with its two CHECKs
│       ├── targets.ts          target_changes: one row per dated change of a user's targets
│       ├── foods.ts            foods, food_portions, food_favourites and food_lookups, with Fineli's classes and the generated search columns
│       ├── savedMeals.ts       saved_meals: a user's meal with its description and its figures for one meal, archived, a favourite or hidden
│       ├── recipes.ts          recipes, recipe_ingredients and recipe_tags: a user's recipe, its lines on foods or not counted, and its tags
│       ├── groceries.ts        grocery_lists, grocery_batches, grocery_marks, grocery_items and grocery_choices: a user's list, its counts, ticks and changes, items, and aisle choices
│       ├── cooks.ts            cooks and cook_ingredients: a batch of a recipe, its stored basis, and its lines with the recipe line each started as
│       ├── entries.ts          entries: one row per entry on a day (a food, a saved meal, a recipe or an estimate), its basis and amount, the batch a recipe entry came from, with the CHECKs per kind
│       ├── removedEntries.ts   removed_entries: a removed entry's whole row, kept ten minutes for a restore
│       ├── untrackedDays.ts    untracked_days: one row per date a user marked untracked
│       ├── refresh-tokens.ts   One row per token, grouped by sign-in into families, stored as a hash
│       └── password-reset-tokens.ts  One row per reset link, stored as a hash
├── lib/
│   ├── env.ts                  Typed env vars, parsed with Zod. Google all or none, the Resend key with its sender, and passwordResetEnabled
│   ├── errors.ts               AppError (message, status, code, line), ERROR_MESSAGES, appError(code, status) and lineError(code, status, line)
│   ├── parseBody.ts            parseBody and parseQuery: a body or a query string parsed with a shared schema, answering its error code, and a recipe line's index, on failure
│   ├── requestContext.ts       contextForUser(user, now), the pure service context, and contextFor(req), which reads the user first
│   ├── writeStatus.ts          statusOf(outcome): 201 for an add that wrote, 200 for a repeat
│   ├── userTime.ts             calendarDate(now, zone), the fallback zone and the stored-zone check
│   ├── failureOf.ts            What an unexpected error logs: stack, code and constraint, never row values or a data error's message
│   ├── lastResort.ts           Logs an unhandled rejection or uncaught exception through failureOf, then exits 1
│   ├── shutdown.ts             On SIGTERM or SIGINT: finish requests in flight, end the pool, exit. Ten seconds at most
│   ├── runtimeStats.ts         The 30 s pool and memory log line
│   ├── requestAborted.ts       isAborted(req): has the client gone or the response been sent
│   ├── clientIp.ts             The address the rate limiters key on: the relayed X-Client-Ip, Fly-Client-IP, or the socket
│   ├── jwt.ts                  Token sign, verify and hash, and the signed OAuth state with its purpose
│   ├── sessions.ts             Sessions as token families: sign-in, renewal, sign-out, the user lock and whether a session is live
│   ├── passwords.ts            bcrypt at cost 12, the 72-byte rule and the dummy compare for refused sign-ins
│   ├── users.ts                findUser
│   ├── connectionKeys.ts       The connection key's format and hash, lookupConnectionKey with its four states and touchDue, touchLastUsed
│   ├── google.ts               googleConfig and googleEnabled
│   ├── signUpList.ts           mayCreateAccount, the one place the sign-up list's rule is written, and its boot log line
│   ├── passport.ts             The Google sign-in and link strategies, and the consent URL builder
│   ├── oauthStateCookie.ts     The cookie that ties a Google consent to the browser that went to Google
│   ├── oneTimeCodes.ts         Single-use, one-minute codes that finish Google sign-in and linking, in process
│   ├── email.ts                The mailer: Resend, the console outside production without a key, or none, the reset mail and its boot line
│   ├── pgErrors.ts             Reads a Postgres error: its SQLSTATE, and unique, check and foreign-key violations on a named constraint
│   ├── isUuid.ts               Whether a path id is a UUID, before Postgres sees it
│   └── openFoodFacts/          The barcode lookup's helpers, each tested on its own
│       ├── gtin.ts             Reads a barcode by the GS1 rules: check digit, UPC-E, the shop's own numbers
│       ├── client.ts           The one call to Open Food Facts: timeout, body cap, a User-Agent with nothing personal
│       ├── product.ts          Parses a product and decides what is kept: names, the four values, incomplete or implausible
│       ├── limiter.ts          Token buckets for the two call budgets, on an injected clock
│       └── cache.ts            Answers not stored, held 10 minutes, on an injected clock
├── mcp/                        Connected AI's endpoint: an assistant's key in, the read services and the recorded writes out
│   ├── router.ts               /mcp in order: the Origin refusal, the brakes, the body parser, the key check, the request limit per user, last use, the protocol handler
│   ├── auth.ts                 verifyConnectionKey and requireConnectionKey: a key to AuthInfo for its user, or a 401 saying why
│   ├── server.ts               The server built per request: instructions, the tools, the app rules resource, and contextForUser per call
│   ├── result.ts               defineTool, runTool, the answer envelope, refusals with their code and seconds to wait, the tool log line
│   ├── inputs.ts               DayDate, DayRange, RequestKey, writeInput and EntryIdSet for tool inputs, and dateIn, which reads today as the person's today
│   ├── writeBrake.ts           The per-minute window on write calls, keyed by user, and the hourly limit's numbers
│   ├── appRules.ts             The app rules text, the write rules, appRulesFor and APP_RULES_SOURCES, the feature docs' stamps
│   └── tools/
│       ├── index.ts            READ_TOOLS, the 21 tools every key lists
│       ├── context.ts          get_context: the key's access, today, the targets and the rules
│       ├── days.ts             get_targets, get_day and get_days, a range or the week of a date
│       ├── gap.ts              get_suggestions, the day's gap and the person's library ranked against it, propose_fill, a fill of the days asked for, and get_fill_alternatives, the items to swap for one
│       ├── foods.ts            search_foods, get_food, the favourite, own, scanned and recent lists, and look_up_barcode
│       ├── meals.ts            list_saved_meals and get_saved_meal
│       ├── recipes.ts          list_recipes, get_recipe, preview_recipe and get_cook
│       ├── groceries.ts        get_grocery_list, and groceryListAsRead, the list with a seen beside each recipe and line
│       └── writes/
│           ├── index.ts        WRITE_TOOLS, listed only to a key that can write while writing is on
│           ├── run.ts          defineWriteTool and runWriteTool: the brakes, the request hash, the replay, the recorded write, the note
│           ├── entries.ts      The ten entry write tools: log_food, log_saved_meal, log_recipe, log_estimate, update_entry, set_entries_status, copy_entries, plan_entries, remove_entries, restore_entry
│           ├── foods.ts        create_own_food, update_own_food, add_portion, update_portion and set_favourite
│           ├── meals.ts        create_saved_meal, update_saved_meal, set_saved_meal_archived and set_saved_meal_favourite
│           ├── recipes.ts      create_recipe, update_recipe, set_recipe_archived and set_recipe_favourite
│           ├── cooks.ts        log_cook, update_cook and save_cook_as_recipe
│           ├── targets.ts      set_targets and remove_targets
│           ├── listLeftOut.ts  set_list_left_out, what the gap's list leaves out
│           ├── days.ts         set_days_untracked, the days marked untracked or not
│           └── groceries.ts    set_grocery_days, set_grocery_batches, tick_grocery_lines, add_grocery_item, change_grocery_line, remove_grocery_lines and clear_grocery_list
├── middleware/
│   ├── authenticate.ts         Bearer access token check, sets req.user
│   ├── requireBff.ts           The relay secret check and the relayed client address rules
│   ├── authRateLimits.ts       The six auth rate limiters and resetAuthRateLimits for tests
│   ├── error.ts                Global error handler: { message, code } and a recipe line's line, 503 when the database is busy, 500 otherwise
│   └── requestLog.ts           One line per request: method, route key, status, duration
├── routes/
│   ├── index.ts                Mounts /auth, /users, /targets, /foods, /days, /fills, /entries, /saved-meals, /recipes, /cooks, /groceries, /log and /connections
│   ├── targets.ts              Targets: the overview for a date, set a dated change, remove one
│   ├── foods.ts                Food search, favourites, own foods, the products looked up by barcode, the barcode lookup, one food, own food writes, portions, favourite toggles
│   ├── days.ts                 One day, a range of days without their entries, a day's suggestions, and the untracked mark on several dates
│   ├── fills.ts                A fill of the days asked for, and the alternatives to one item of it. Both write nothing
│   ├── entries.ts              Add, change, mark, copy, plan several, remove one or several, and restore entries, and change the batch of one alone
│   ├── savedMeals.ts           Saved meals: list, read, create, save and log, edit, archive, mark as a favourite, delete
│   ├── recipes.ts              Recipes: list with a filter, read at any servings, preview a draft, create, edit, archive, mark as a favourite, delete
│   ├── cooks.ts                Cooks: log a batch, read one, change one, save one as a new recipe
│   ├── groceries.ts            The grocery list: read, set its days, clear, batch counts, ticks, removals, items and line changes
│   ├── log.ts                  Recent items
│   ├── connections.ts          Connection keys: list with their change counts and past connections, create, revoke, and one connection's record of changes by page
│   ├── auth.ts                 Sign-up, sign-in, refresh, sign-out, password reset, password link, unlink
│   ├── authGoogle.ts           Google sign-in and linking, and their code exchanges
│   └── users.ts                The signed-in user: read, change settings, set what the gap's list leaves out, pass the first run, change password, delete the account
├── services/                   What a route does, without Express. The assistant's tools call the same functions
│   ├── reads/context.ts        ReadContext: the user, the database, now, the time zone and today
│   ├── reads/targets.ts        targetsOn, the in-force rule (null before the first change), inForceOn, its pure form, and targetsOverview, with firstRunDue
│   ├── reads/foods.ts          searchFoods, getFood, listFavouriteFoods, listOwnFoods, listScannedFoods
│   ├── reads/days.ts           getDay and getDayRange: every day with its untracked mark through summarizeDay, and a range's average through averageOfDays, from packages/types. getEntry, one entry by its id
│   ├── reads/gap.ts            getSuggestions, the day's gap and its ranked list, candidatesOf, the library at its last amounts, usesOf, the dates each item is on, storedLeftOut, what the list leaves out, proposeFillFor, a fill of the days asked for, and fillAlternatives
│   ├── reads/listLeftOut.ts    leftOutOf, what the list leaves out as a user's row stores it
│   ├── reads/log.ts            listRecents, the foods, saved meals and recipes eaten lately, and lastAmountsOf, from eaten entries
│   ├── reads/savedMeals.ts     listSavedMeals and getSavedMeal
│   ├── reads/recipes.ts        listRecipes, getRecipe and previewRecipe, each recipe's figures computed from its lines as it is read, loggableRecipesOf, the summaries the recent items hold, and lineOf, a recipe's or a cook's line as the API shows it
│   ├── reads/cooks.ts          getCook: a batch with its lines, its stored figures, what it changed from its recipe now, and its entries
│   ├── reads/groceries.ts      getGroceryList: the list buildGroceryList works out from the plan and the rows beside it
│   ├── reads/connections.ts    listConnections, changeCount and listPastConnections, and connectionAvailability, the two switches as the server holds them now
│   ├── reads/changeRecord.ts   listChanges: one connection's record, newest first, by cursor, with the cursor's encoding
│   ├── writes/context.ts       WriteContext and WriteOutcome
│   ├── writes/targets.ts       setTargets, and removeTargetChange, which also marks the first run passed
│   ├── writes/foods.ts         Own foods, portions and favourites
│   ├── writes/barcode.ts       lookupBarcode, and the process's budgets and memory for it
│   ├── writes/entries.ts       addEntry, updateEntry, setEntriesStatus, removeEntry, removeEntries, restoreEntry, and the purge of expired removals and orphan cooks
│   ├── writes/entryCopies.ts   copyEntries: entries copied to a day, a batch's entry as a plain entry of its recipe
│   ├── writes/entryPlans.ts    planEntries: up to 100 planned entries across days in one write, all or nothing, in request order
│   ├── writes/entryValues.ts   The row an entry add inserts, its foreign-key refusals, and the id rule copies and plans share
│   ├── writes/savedMeals.ts    Saved meal writes and saveAndLog
│   ├── writes/recipes.ts       createRecipe, updateRecipe, setRecipeArchived, setRecipeFavourite, deleteRecipe
│   ├── writes/cooks.ts         createCook, which logs a batch and attaches and adds its entries, and saveCookAsRecipe
│   ├── writes/cookEdits.ts     updateCook, which changes a logged batch and gives every entry from it the new figures, and updateEntryCook, which changes the batch for one entry alone, in place or as a new batch when it feeds another
│   ├── writes/groceries.ts     setGroceryDays, clearGroceryList, setGroceryBatches, setGroceryTicks, setGroceryRemovals, addGroceryItem and changeGroceryLine, each under the list's lock
│   ├── writes/listLeftOut.ts   setListLeftOut: what the gap's list and every fill leave out, stored under the user's row lock
│   ├── writes/untrackedDays.ts  setDaysUntracked: marks dates untracked or takes the mark off, under the user's row lock
│   ├── writes/settings.ts      updateSettings: the food-name language, the time zone and the grocery store. finishFirstRun and markFirstRunDone
│   ├── writes/connections.ts   createConnection for a live session under the user lock and the ten-key limit, revokeConnection, revokeAllConnections
│   ├── writes/password.ts      replacePassword: sets a password, ends every session and revokes every connection key
│   ├── writes/changeRecord.ts  recordedWrite, which runs an assistant's write and its record row in one transaction, findReplay, replayAfterConflict, requestHashOf, countRecentChanges, fieldChanges, goneAsNull
│   ├── writes/recorded/entries.ts  One function per entry write tool: its before-read, the one screen write it calls, its record, and its replay reader
│   ├── writes/recorded/foods.ts  The same for the own-food, portion and favourite tools
│   ├── writes/recorded/savedMeals.ts  The same for the saved-meal tools
│   ├── writes/recorded/recipes.ts  The same for the recipe tools
│   ├── writes/recorded/cooks.ts    The same for the cook tools
│   ├── writes/recorded/targets.ts  The same for set_targets and remove_targets, with their user locks
│   ├── writes/recorded/listLeftOut.ts  The same for set_list_left_out, recording the choice before and after
│   ├── writes/recorded/untrackedDays.ts  The same for set_days_untracked, recording the dates whose mark changed
│   ├── writes/recorded/groceries.ts  The same for the grocery list tools, each recording what differs between the list before and after
│   ├── entryRows.ts            The selection every entry read answers with, an entry's figures, and entriesOf, which adds whether each cook differs
│   ├── groceryRows.ts          The grocery list's queries: the list row, planned servings per recipe and day, and groceryInputOf, what buildGroceryList reads
│   ├── cookRows.ts             cookDiffersOf: whether each of a read's cooks differs from its recipe, in one query
│   ├── sourceValues.ts         Reads an entry's basis from a food or a meal, takes the user lock, checks a source's use, and rewritePlannedBasis, the one rewrite of planned entries
│   ├── recipeChanges.ts        createdChanges, editedChanges, cookChanges and cookEditChanges, what the record keeps of a recipe an assistant created or changed and of a batch it logged or changed
│   ├── recipeValues.ts         readLineFoods, which holds a save's own foods FOR SHARE, checkLine, one line's check for a preview and a save, servingBasis, figuresPastCap and fitsEntry (the cap) and cappedServingBasis, readRecipeServings and servingOf, readRecipeForEntry, a new recipe entry's basis, readCookForEntry, servings from a batch, and lockCookForEdit and lockCookOfEntry, the locks a change of a batch takes
│   ├── foodScope.ts            visibleTo and portionVisibleTo, the only place the food visibility rules are written
│   ├── ownBarcode.ts           barcodeIsAnyFormOf, the one rule that says a food's barcode is a form of a code, and ownFoodScanOrder, which own food it names first, for a scan and for barcodeInOwnFood and ownFoodWithBarcode
│   ├── recipeScope.ts          ownRecipe, the only place a recipe's visibility rule is written
│   ├── foodFilter.ts           foodFilterWhere, the food filter as one SQL test that every search query runs before its limit
│   ├── foodRows.ts             The selection every food read answers with, names in the user's language
│   ├── foodSearch.ts           The query's words, the ranked search query and the query for foods with all words but one, each over all foods, own foods or the rest
│   └── foodSearchForms.ts      The Finnish word pairs the search knows, and the forms a typed word also searches
├── scripts/
│   ├── fineliImport/           The Fineli import command
│   │   ├── index.ts            Entry point: a pool from DATABASE_URL alone, the default folder, the exit code
│   │   ├── cli.ts              Arguments, the run, VACUUM ANALYZE foods, the exit codes
│   │   ├── readRelease.ts      Reads a release folder into foods, portions and recipe counts, or names the missing file or column
│   │   ├── releaseFiles.ts     Finds, decodes and reads the named columns of one release file, and ReleaseError
│   │   ├── recipeFile.ts       Reads the optional contribfood.csv and picks the source of the recipe counts
│   │   ├── recipeCounts.ts     countRecipes, the one function that turns recipe rows into the two counts
│   │   ├── recipeCountsR18.ts  The committed recipe counts of release 18 and the names of its ten most used foods, generated
│   │   ├── buildRecipeCounts.ts  Writes a committed counts module from a release's recipe file
│   │   ├── applyRelease.ts     Writes a release in one transaction: upserts, retirement, the retire and rename guards, portions
│   │   └── report.ts           The report a person reads after each run, with the foods per grocery aisle
│   ├── mcpSmoke/               The MCP smoke check
│   │   ├── index.ts            Its own user and data through the API, every read tool against its route, the revoke and the clean-up
│   │   ├── writeLeg.ts         log_food against POST /entries, the record rows, and the record read back by page
│   │   ├── groceryLeg.ts       get_grocery_list against GET /groceries, and add_grocery_item with its record row and retry
│   │   ├── localOnly.ts        The guard: a local database made for the run, or one named for this run
│   │   └── checks.ts           The tool names each key lists, and the tally
│   ├── setPassword/            The operator's set-password command
│   │   ├── index.ts            Entry point: the app's pool, the hidden terminal prompt, the exit code
│   │   └── setPassword.ts      setPasswordByHand: the checks, the password rules and replacePassword
│   └── goLive/__tests__/       The move of a local database to production: its tests, never in the image
│       ├── afterRestore.db.test.ts  The clean-up's rules, and the guard that names every table moved or cleaned
│       ├── checks.db.test.ts  checks.sql through psql: the client version check, and the login and acting role in the role lines
│       ├── dumpLocal.db.test.ts  dump-local.sh in compose mode, through support/docker, a stand-in that runs the real Postgres 16 tools
│       └── proof/              The restore proof, go-live:proof, run by CI's restore job
└── types/
    └── express.d.ts            req.user and req.relay
```

## Endpoints

Every route but `/mcp`, `/livez` and `/health` is under `/api/v1`. The feature docs list them with who may call each: [authentication](../../docs/features/authentication.md#api), [targets](../../docs/features/targets.md#api), [foods](../../docs/features/foods.md#api), [days](../../docs/features/days.md#api), [quick logging](../../docs/features/quick-logging.md#api), [the gap](../../docs/features/the-gap.md#api), [saved meals](../../docs/features/saved-meals.md#api), [recipes](../../docs/features/recipes.md#api), [the grocery list](../../docs/features/groceries.md#api) and [connected AI](../../docs/features/connected-ai.md#api). A route parses its input, builds the service context with `contextFor(req)`, calls one service in `src/services/` and sends the answer. It holds no SQL. Two more routes live outside it, with no auth:

- `GET /livez` answers 200 while the process serves HTTP. It never touches the database, so Fly's routing check cannot fail on a busy pool.
- `GET /health` answers 200 when the database answers `SELECT 1`, and 503 otherwise. It is for monitoring.

A known error answers `{ message, code }`, and the codes are `ERROR_CODES` in `@hovimestari/types`. A known error that says when to try again, such as a barcode lookup over its budget, also sends `Retry-After`. A busy database answers 503 with `Retry-After: 2`, and an unexpected error answers 500. Both carry a `message` and no code.

### The barcode lookup

`POST /foods/lookup` calls Open Food Facts from the server. Two env values steer it, both optional and neither a secret:

- `OFF_BASE_URL`: where the calls go. `https://world.openfoodfacts.org` by default.
- `OFF_USER_AGENT`: the User-Agent of every call. `Hovimestari/<version of this package>` by default. Open Food Facts asks for a contact in it, which a deployment may add, such as `Hovimestari/1.0 (an address you choose)`. Nothing builds it from user data.

The two call budgets and the answers held in memory live in the process, so the backend runs on one machine. How the lookup works is in [the foods feature doc](../../docs/features/foods.md#looking-up-a-barcode).

### The MCP endpoint

`POST /mcp` is where a connected assistant calls, with `Authorization: Bearer` and a connection key. It is outside `/api/v1`, mounted after the request log and before CORS and the JSON parser, so it sends no CORS headers and parses its own body with a 100 kB limit. Any request with an `Origin` header answers 403. A connection key opens nothing under `/api/v1`, and an access token opens nothing at `/mcp`. The router's steps, its limits and what a request must carry in each protocol revision are in [the connected AI feature doc](../../docs/features/connected-ai.md#the-endpoint). The limits live in process memory, like the other rate limits.

A tool in `src/mcp/tools/` calls the read service its REST route calls and selects fields. `look_up_barcode` calls `lookupBarcode` with `sharedLookupDeps()`, as `POST /foods/lookup` does, so both spend one budget. A new read tool is a `defineTool` in its area's file, added to `READ_TOOLS`. A new write tool is a `defineWriteTool` under `src/mcp/tools/writes/`, added to `WRITE_TOOLS`, that calls one function in `src/services/writes/recorded/`. `src/mcp/__tests__/importBoundary.test.ts` fails when a file under `src/mcp/` imports a route, middleware, the database module, `drizzle-orm` or a database driver, imports a module by a computed path or through `createRequire`, imports a `lib/` module that is not on its allow-list, or reaches the database client or builds SQL. A change to any `docs/features/*.md` re-reads the app rules section that names it in `src/mcp/appRules.ts` and re-stamps it in `APP_RULES_SOURCES`. `src/mcp/__tests__/appRules.test.ts` fails until then, printing the doc's new hash.

### The connected AI switches

`MCP_ENABLED` and `MCP_WRITES_ENABLED` are the operator's switches for connected AI, each `true` or `false`, neither a secret. `MCP_ENABLED` is `true` by default and `MCP_WRITES_ENABLED` is `false`. Unset or empty takes the default, and any other value stops the server at start-up. A change takes a restart. While `MCP_ENABLED` is off no connection key can be made and `/mcp` answers 404. While `MCP_WRITES_ENABLED` is on, a key that can make changes also lists the write tools. While it is off no key that makes changes can be made, and a key that can make changes reads only. What each does is in [the connected AI feature doc](../../docs/features/connected-ai.md#the-two-switches).

### The sign-up list

`SIGNUP_ALLOWED_EMAILS` names the email addresses that may make an account, separated by commas, or `*` for anyone. It is not a secret. Production refuses to start without it. Development and test let anyone sign up while it is unset. A malformed entry stops the server at start-up, naming the variable and the entry's position, never an address. A change takes a restart. At start-up the server logs `sign-up: open to anyone` or the count of listed addresses. `POST /auth/register` answers 403 `sign_up_closed` for an address the list does not name, and a first Google sign-in of one ends in `google_sign_up_closed`. Signing in and a password reset never read the list. The rule is in [the authentication feature doc](../../docs/features/authentication.md#who-may-sign-up).

### Password reset mail

`RESEND_API_KEY` and `EMAIL_FROM` are optional, and `EMAIL_FROM` is required whenever the key is set. With the key, reset links go out through Resend. Without it, development and test write each mail to the console, and production has password reset by mail off. A production server never writes a mail to its log. While it is off, `GET /auth/providers` answers `passwordReset: false` and `POST /auth/forgot-password` answers 404 `password_reset_unavailable`. At start-up the server logs `password reset mail: on`, `password reset mail: on, written to the console` or `password reset mail: off`, never the key or the sender. Setup is in [the Resend runbook](../../docs/setup/resend-email.md).

### The relay secret

The routes that answer a refresh token (`register`, `login`, `refresh`, `logout` and both Google exchanges) answer only the web app's route handlers. Those present `BFF_SECRET` in `X-Bff-Secret` and the browser's address in `X-Client-Ip`. `BFF_SECRET_PREVIOUS` is accepted too, during a rotation only. The rotation steps are in [the Fly runbook](../../docs/setup/fly-backend.md).

## Commands

```bash
pnpm --filter @hovimestari/backend dev          # tsx watch on port 3001
pnpm --filter @hovimestari/backend build        # tsc to dist/
pnpm --filter @hovimestari/backend test         # Jest, every suite
pnpm --filter @hovimestari/backend db:generate  # SQL migration from a schema change
pnpm --filter @hovimestari/backend db:migrate   # apply migrations to DATABASE_URL
pnpm --filter @hovimestari/backend db:studio    # Drizzle Studio on DATABASE_URL
pnpm --filter @hovimestari/backend fineli:import [dir] [--dry-run] [--allow-retire] [--allow-rename]
pnpm --filter @hovimestari/backend fineli:recipe-counts <contribfood.csv> <food.csv> <foodname_FI.csv> <release> <source>
pnpm --filter @hovimestari/backend mcp:smoke    # every read tool and one write against their REST routes, on a local _smoke database
pnpm --filter @hovimestari/backend go-live:proof  # the move to production with scripts/go-live, on two throwaway databases
pnpm --filter @hovimestari/backend user:set-password <email>  # set an account's password by hand, in a terminal
```

`user:set-password` sets the password of the account with that address, for when reset by mail is off. It runs only in a terminal, asks for the password twice without showing it and checks it against the sign-up rules. Every session of the account ends and every connection key is revoked. It loads the backend's environment like the server, so it runs where the server's variables are set. From the built image it is `node apps/backend/dist/scripts/setPassword/index.js <email>`. [The authentication feature doc](../../docs/features/authentication.md#setting-a-password-by-hand) says what it does.

`fineli:import` loads an unzipped Fineli release into the food catalogue. The folder defaults to `apps/backend/data/fineli/`, which git ignores, and a relative folder is read from where you run the command. Only `DATABASE_URL` is needed. The steps, local and on Fly, are in [the Fineli import runbook](../../docs/setup/fineli-import.md), and how the import treats each food in [the foods feature doc](../../docs/features/foods.md#the-fineli-import).

Food search orders basic foods by the two recipe counts the import stores. A database whose Fineli foods were imported before the counts existed has none: search still works, but it cannot tell a common food from a rare one, and a boiled food falls behind every dry one. Run the import again to fill them.

`fineli:recipe-counts` writes `src/scripts/fineliImport/recipeCountsR<release>.ts`, the recipe counts the import uses when a release folder has no `contribfood.csv`. It also writes the Finnish names of the release's ten most used foods, which the import compares with the names another release gives the same ids. Give it the three files of a release, the release number as the release writes it, such as `18.0`, and one line saying where the files came from, which goes in the module's header. The files are Fineli's and stay out of the repository. `recipeCounts.test.ts` pins release 18's row count, its foods with a use, its recipes, its highest count and three foods' own counts. A regenerated module that differs in one of those fails there, and a change to any other row passes.

`mcp:smoke` checks the MCP endpoint against the REST routes on a local, migrated database made for it, the one `DATABASE_URL` names. It refuses a host other than `localhost`, `127.0.0.1` or `::1`, a URL with query parameters, a database name with anything but letters, digits, `_`, `-` and `.`, and a database whose name does not end in `_smoke`. To use another local database for one run, set `MCP_SMOKE_ANY_DATABASE=true` and `MCP_SMOKE_CONFIRM_DATABASE` to that database's name. The script prints the host and the database it is about to write to, and refuses unless the second variable repeats the name exactly. CI uses a `_smoke` database and sets neither. To run it locally, on a UTF8 database, which the migrations need:

```bash
createdb -h localhost -U postgres hovimestari_smoke --encoding UTF8 --template template0
export DATABASE_URL=postgresql://postgres@localhost:5432/hovimestari_smoke
pnpm --filter @hovimestari/backend db:migrate
pnpm --filter @hovimestari/backend mcp:smoke
```

It signs up a user of its own with a password it makes, gives it a day of data through the API, compares every read tool with its route, runs one write through `log_food` and `POST /entries`, makes a food through `create_own_food` and logs it, reads the three changes back through `GET /connections/:id/changes`, saves a meal with a description and checks that an edit without one keeps it, adds an item to the grocery list through `add_grocery_item`, then revokes its keys and deletes its user. It makes any secret the env lacks at start-up and reaches nothing outside the machine. It prints each check and exits 1 on any mismatch. CI runs it after the tests on a database of its own. What it covers is in [the connected AI feature doc](../../docs/features/connected-ai.md#the-smoke-check).

Local setup, from `pnpm env:init` to a running server, is in [the local development runbook](../../docs/setup/local-development.md).

## Database and migrations

The schema lives in `src/db/schema/`, and the migrations it produces in `drizzle/migrations/`. The schema imports constants from `@hovimestari/types`, so `db:generate` needs that package built first. To change the schema:

1. Edit `src/db/schema/*.ts`.
2. Build the shared types and generate the migration, then commit the SQL file and the `meta/` snapshot together:

   ```bash
   pnpm --filter @hovimestari/types build
   pnpm --filter @hovimestari/backend db:generate
   ```

3. Run `db:migrate` locally.

Drizzle applies each migration once and never reads an applied file again, so a change to an applied migration reaches only a new database. If a migration fails on an existing local database, or a migration you already applied has changed, recreate it from the repository root. This deletes everything in the local database:

```bash
docker compose down -v
pnpm db:up
pnpm --filter @hovimestari/backend db:migrate
```

Migration `0001_search_functions.sql` is written by hand: it was generated empty with `db:generate --custom` and installs `pg_trgm`, `unaccent` and the search functions the generated columns of `foods` call. It fails on a database that is not UTF-8 and on a server without the ICU collation `fi-x-icu`, which food names sort with. The Postgres server must ship both extensions and ICU, as the official image and Fly's do.

Migration `0003_refresh_token_families.sql` adds `family_id` and `superseded_at` to `refresh_tokens`. Every stored token becomes a family of its own, so nobody is signed out by it. Run `db:migrate` after pulling it.

Migration `0004_days_and_logging.sql` adds `saved_meals`, `entries`, `removed_entries` and `foods.deleted_at`. The unique constraint on `saved_meals (id, user_id)` is declared with `unique()` in the table, so the generated SQL creates it with the table, before the composite key from `entries` that needs it.

Migration `0005_first_run_done.sql` adds the nullable `users.first_run_done_at`, with no backfill. An existing account with a targets change has no first run due by the rule, and one without still has it due.

Migration `0006_off_lookups.sql` adds `food_lookups`, the CHECK `foods_off_has_barcode` and the unique index `foods_off_barcode_uq` on an Open Food Facts food's barcode padded to 14 digits. No stored row is an Open Food Facts food before it, so both apply to an empty set.

Migration `0007_assistant_connections.sql` adds the empty table `assistant_connections`, so it touches no stored row.

Migration `0008_assistant_changes.sql` adds the empty table `assistant_changes`, so it touches no stored row either. Its CHECK names every action the record knows, and the migration of a later tool that records a new kind of change widens it.

Migration `0010_recipe_entries.sql` adds the nullable `entries.recipe_id` and `entries.servings`, widens the kind CHECK, and adds the CHECKs, the key to the user's recipe and the index of a recipe entry. Every stored entry has neither column, which each new CHECK accepts for a food, a meal or an estimate, and a removed entry's row restores with both null.

Migration `0011_recipe_cooks.sql` adds the empty tables `cooks` and `cook_ingredients`, the nullable `entries.cook_id` with its key and index, and `cook.logged` in the action CHECK, and adds `cook_id IS NULL` to the CHECK on the columns a recipe entry alone holds. Every stored entry and every removed entry's row has no cook, which the CHECK accepts.

Migration `0013_grocery_list.sql` adds the five empty grocery tables, the nullable `foods.fineli_ig_class` and `foods.fineli_fu_class`, and `users.grocery_store`. Every stored account takes the default store, `s_kaupat`, and no other stored row changes. Migration `0014_grocery_owner.sql` is a custom one that hands the five tables to `schema_admin` where the server signs in as a member of it, as on Fly, and does nothing elsewhere. `src/db/__tests__/migrations.test.ts` keeps it right after `0013`. Migration `0015_grocery_change_actions.sql` widens the CHECK on `assistant_changes.action` with the seven grocery list actions, and no stored row changes. Migration `0016_entries_planned_action.sql` widens it again with `entries.planned`, and no stored row changes. Migration `0017_saved_meal_favourites.sql` adds the nullable `saved_meals.favourite_at` and widens the CHECK with `saved_meal.favourite_set` and `saved_meal.favourite_unset`. Every stored meal is no favourite. Migration `0018_list_left_out.sql` adds `users.list_left_out_kinds` and `users.list_left_out_sources` with their CHECKs. Every stored account takes empty arrays and leaves nothing out. Migration `0019_list_left_out_action.sql` widens the CHECK with `list_left_out.set`, and no stored row changes. Migration `0020_cook_changed_action.sql` widens it with `cook.changed`, and no stored row changes. Migration `0021_untracked_days.sql` adds the empty table `untracked_days` and widens the CHECK with `days.untracked_set`, and no stored row changes. Its key to `users` stands before the CHECK on `assistant_changes`, moved by hand. The server answers while a migration runs, and its writes lock `users` first, so a migration that touches both tables takes them in that order too. Migration `0022_untracked_days_owner.sql` is a custom one that hands the table to `schema_admin` where the server signs in as a member of it, as `0014` does for the grocery tables. Migration `0023_saved_meal_description.sql` adds the nullable `saved_meals.description` with a CHECK of 1 to 500 characters. Every stored meal has none, and it locks no other table. `src/db/__tests__/migrations.test.ts` checks that the last migration that writes the CHECK on `assistant_changes.action` names every action in `ASSISTANT_CHANGE_ACTIONS` and no other. A custom migration is made with `pnpm --filter @hovimestari/backend db:generate --custom --name <name>`, with no `--` before the flags.

A migration that adds, renames, drops or retypes a column of `entries`, or tightens one of its CHECKs, also rewrites or clears `removed_entries.row`. A restore puts that row back by column name, so a row removed before such a migration lacks the new column or keeps the old name. A restore that the table then refuses answers `entry_not_found`, and the entry cannot come back.

CI runs `db:generate` and fails when `git status --porcelain apps/backend/drizzle` prints anything, so a schema change without its migration cannot merge. `generate` needs no database. Fly applies pending migrations with the `release_command` in `fly.toml` before a new machine takes traffic. Rollback is forward only: a bad migration is undone by a new one.

Every table that holds a user's data has `user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE`, or reaches `users` through a chain of cascading foreign keys. `src/db/__tests__/userCascade.db.test.ts` walks the foreign keys from `users` and fails when an edge does not cascade or a table with `user_id` is not reached. A new user-owned table also adds a row to `seedOneOfEach` in `src/db/__tests__/support/seedOneOfEach.ts`, or that test fails.

`go-live:proof` runs the move of a local database to production with the files in [`scripts/go-live/`](../../scripts/go-live/README.md), the same files the owner runs. It seeds an empty source database through the write services, reads a day, a week and a recipe, dumps with `dump-local.sh`, and restores into a new database as a login role that acts as another role, as Fly's `fly-user` acts as `schema_admin`. Neither is a superuser, and the superuser owns the database, as on Fly. Everything the restore creates must belong to the role it acts as. Then it runs the checks, the clean-up and its refusals, the counts and the migrate command, reads the same day, week and recipe, which must be byte for byte the same, boots the server in production mode and signs in at the new address. Last it empties the database with `start-over.sql` and restores again. It prints each step and exits 1 at the first failure. `GO_LIVE_PROOF_SOURCE_URL` names the source, which must hold no account, and `GO_LIVE_PROOF_TARGET_URL` a superuser on the target server. `GO_LIVE_PROOF_PSQL` names the psql that restores, and `GO_LIVE_PROOF_PREFIX` the roles' and database's names. Without `GO_LIVE_SOURCE_URL` the dump runs in the compose container, which is the path the owner runs, and the source must then be the compose database. CI's `restore` job is the one run of that path through real Docker. `dumpLocal.db.test.ts` runs it in the normal suite through a stand-in `docker` that calls the Postgres 16 client tools, from `/usr/lib/postgresql/16/bin` or a `pg_dump` 16 on `PATH`. Before the checks the proof installs `pg_stat_statements` in the target as the superuser, standing in for the extensions Fly keeps in every database. `GO_LIVE_PROOF_KEEP_WORK=true` keeps its work folder, which is removed otherwise. It lives under `__tests__` because it uses the tests' seeding helpers, and the image leaves those folders out of its build. To run it on one local Postgres:

```bash
createdb -h localhost -U postgres golive_source --encoding UTF8 --template template0
export GO_LIVE_PROOF_SOURCE_URL=postgresql://postgres@localhost:5432/golive_source
export GO_LIVE_SOURCE_URL=$GO_LIVE_PROOF_SOURCE_URL
export GO_LIVE_PROOF_TARGET_URL=postgresql://postgres@localhost:5432/postgres
pnpm --filter @hovimestari/backend go-live:proof
```

## Tests

Jest 29 in native ESM mode, with Supertest against the Express app. Use `jest.unstable_mockModule` and a dynamic `await import()`, and import `{ jest }` from `@jest/globals`.

- `src/__tests__/env-setup.ts` gives every suite its environment: fixed values that are not secret, and secrets generated with `randomBytes` at start-up. Google is off and mail goes to the console. A suite that needs Google calls `enableGoogle()` from `src/__tests__/support/google.ts` before it imports the app.
- No test holds a literal password, key or secret. `testPassword()` in `src/__tests__/support/credentials.ts` makes passwords at run time, and `relayHeaders()` in `src/__tests__/support/relay.ts` presents the generated relay secret.
- Suites named `*.db.test.ts` run on a real Postgres through `describeWithDb` in `src/db/__tests__/support/throwawayDb.ts`. It creates a throwaway UTF-8 database with the `C.UTF-8` locale next to the one `TEST_DATABASE_URL` names, so every machine sorts and folds names alike, migrates it, points `DATABASE_URL` at it, then imports the app for the suite, and drops the database at the end. Such a file never imports the app or the database statically. `TEST_DATABASE_URL` defaults to `postgresql://postgres@localhost:5433/postgres`, the compose database. With no Postgres there the suites are skipped with a warning, and in CI they fail.
- `signUp(client)` in `src/__tests__/support/apiUser.ts` makes a user directly in a suite's database and signs an access token for it, past the sign-up rate limit. The targets, foods and search suites use it.
- `src/services/__tests__/foodWrites.db.test.ts` changes a row's owner between a write's check and the write itself, and proves the write still touches only the caller's rows.
- `src/routes/__tests__/sessionRenewal.db.test.ts` renews sessions on the real database: lost answers, races of renewals, reuse and every way a session ends. `src/routes/__tests__/sessionLocks.db.test.ts` holds a user's row lock on its own connection and reads `pg_locks` to see requests queue behind it, so no test waits on a sleep. Both use `sessionApi(suite)` in `src/__tests__/support/sessionApi.ts`. `src/db/__tests__/refreshTokenFamilies.db.test.ts` runs the token family migration over sessions stored before it. `src/db/__tests__/firstRunDone.db.test.ts` runs the first-run migration over accounts made before it. `src/routes/__tests__/firstRun.db.test.ts` passes the first run and reads `firstRunDue` after every way there.
- `src/services/__tests__/entryRaces.db.test.ts` runs the races the entry locks close on two connections: deleting or editing a food while an add is in flight, the user lock taken before the food, a repeated add or copy that meets the first one uncommitted, and the status batch and the planned rewrite locking rows in id order. `src/services/__tests__/deletionRaces.db.test.ts` races writes against an account deletion. `src/services/__tests__/firstRunDueRace.db.test.ts` commits a removal of the last change between the reads of one targets overview, in both orders, and checks the overview never answers the first run due. `src/services/__tests__/savedMealRaces.db.test.ts` repeats a saved meal create and a save-and-log while the first is in flight, held open or released together with others from the user's row lock. `src/services/__tests__/recipeRaces.db.test.ts` races a recipe create or edit against a delete of an own food on one of its lines, in both orders, and checks, with a lock timeout rather than a timer, that a save waits on an own food being updated and never on a Fineli food. It then races the rewrite of planned recipe entries: two own foods on one recipe edited at once, a food edit against a batch removal, a recipe edit against an add of its entry, a food edit against a recipe edit, and a recipe edit adding a line against an edit of that food, each in both orders where order matters. `src/services/__tests__/cookPurge.db.test.ts` races an add from a cook against a removal whose purge finds that cook orphaned, in both orders. `src/services/__tests__/entryCookRaces.db.test.ts` races a change of one entry's batch against a second change of the same entry and of another, a removal and a restore of either, an add from the batch, the purge, saving the batch as a recipe and `PUT /cooks/:id`. It checks that the entries nobody named are byte-equal, that every entry has its batch's figures and that no batch is left without an entry. `src/services/__tests__/cookEditRaces.db.test.ts` races a change of a whole batch through `PUT /cooks/:id` against a restore, a removal then a restore, an add from the batch and saving the batch as a recipe, each in both orders, and checks every entry from the batch ends with the batch's figures. `src/services/__tests__/recipeChanges.test.ts` checks the record's summary of a recipe line changed elsewhere since the save. Each holds one side open with `sqlHolder` or `serviceHolder` in `src/__tests__/support/holder.ts`: raw SQL on a connection of its own, or a real service call in a transaction held until it commits. The `days`, `entries`, `entryReplays`, `figuresStay`, `savedMeals`, `savedMealsFilter` and `savedMealFavourite` suites in `src/routes/__tests__/` drive the routes through `daysApi(suite)` in `src/__tests__/support/daysApi.ts`, which also builds a service context at a fixed instant for the cases that need a clock. The `recipes` and `recipeEntries` suites add `recipesApi`, the line builders and `recipeEntryBody` in `src/__tests__/support/recipesApi.ts`. The `cooks`, `cookReads`, `entryCook` and `cookEdits` suites add `cooksApi`, `cookBody`, `asMade` and `editBodyOf` in `src/__tests__/support/cooksApi.ts`. `entryCook` drives `PUT /entries/:id/cook` and checks that nothing but the entry named changes. `cookEdits` drives `PUT /cooks/:id` and checks that every entry from the batch changes and no other batch does. All three of `entryCook`, `cookEdits` and `cookEditFields`, which pins what counts as a change of a batch, start from the batch `cookEditFixture` in `src/__tests__/support/cookEditFixture.ts` logs, and `cookReads` counts the statements a day read sends with a spy on the suite's pool.
- `src/routes/__tests__/untrackedDays.db.test.ts` marks days on the real database and reads each day, range, average, suggestion and fill before and after. It holds one mark open to show that a second mark waits and an entry write does not. `src/mcp/__tests__/untrackedDaysTool.db.test.ts` runs the same mark through `set_days_untracked`, with its record and its replays.
- `src/routes/__tests__/savedMealDescription.db.test.ts` covers a meal's description on the real database: an edit without it keeps it, an edit of it alone leaves every planned entry's row as it was, and no entry carries it. `src/mcp/__tests__/savedMealDescriptionTool.db.test.ts` covers it through `create_saved_meal` and `update_saved_meal`, with its record.
- The grocery list runs on the real database through `groceriesApi` in `src/__tests__/support/groceriesApi.ts`. `src/routes/__tests__/groceries.db.test.ts` covers the shapes and statuses, which entries count, every refusal and line changes. `src/services/__tests__/groceryMarks.db.test.ts` covers marks kept for a line the plan does not hold, the skipped item key, the cap of 500 marks, and what Clear and an account's deletion take. `src/services/__tests__/groceryRaces.db.test.ts` races two devices on one list with `serviceHolder`: ticks, a Clear against a tick, two first creates, days against a line change, and a count against an entry added. `migrations.db.test.ts` checks the grocery CHECKs refuse what the schemas refuse, key by key. The examples of the list's rule run without a database in `packages/types`.
- The barcode lookup never reaches Open Food Facts in a test. `src/lib/openFoodFacts/__tests__/` tests each helper, the client against a local `node:http` server, on answers recorded once by hand in `fixtures/` and credited in the README there. `src/services/__tests__/barcodeLookup.db.test.ts` runs the service, `src/routes/__tests__/barcodeVisibility.db.test.ts` the route and who sees a stored product, and `src/routes/__tests__/foodsScanned.db.test.ts` the list of products a person looked up. All three pass `offStub()` from `src/__tests__/support/offStub.ts` as `fetch`, which counts every call, and a fake clock. The two route suites swap the route's budgets with `setSharedLookupDepsForTests`.
- `src/services/__tests__/foodSearch.db.test.ts` pins the search order on `fixtures/fineli-names-r18.csv`, 826 real Fineli names with their recipe counts, credited in the README next to it. `pnpm --filter @hovimestari/backend search:sample` builds that file with `support/buildSearchSample.ts` from a database that holds release 18, and no test runs it. `foodSearchLists.db.test.ts` pins the two lists the search answers and where a user's own foods stand, on the same sample, which `support/searchSample.ts` loads. `foodSearchSplit.db.test.ts` pins the search with the user's own foods apart and its second list counted on both lists. `foodSearchOptions.test.ts` renders the ranked queries' SQL and pins that an optional `where` joins the `WHERE`, before the limit. `foodSearchForms.test.ts` pins the word pairs. `foodSearchFavourites.db.test.ts` pins the search with favourites alone in every list, on 40 foods of its own, so a favourite past the first 30 is found.
- `src/scripts/setPassword/__tests__/setPassword.db.test.ts` runs the set-password command as a function on the real database, with the terminal stood in for: the new password signs in, the old one and the old session do not, the keys are revoked, and each refusal changes nothing.
- `src/scripts/fineliImport/__tests__/` tests the Fineli import. `readRelease.test.ts` reads the fixtures without a database, and `fineliImport.db.test.ts` imports them into one. `nameCase.test.ts` pins how a name written in capitals is stored, and `fineliImportCase.db.test.ts` imports a release in capitals over stored names. `recipeCounts.test.ts` pins the counting rule and the figures of the committed counts of release 18, `buildRecipeCounts.test.ts` the module's text, `readRecipeCounts.test.ts` the three sources of counts and the report's block, and `fineliImportRecipes.db.test.ts` the counts through an import. `readRelease.test.ts` also pins the aisle of every fixture food, and `fineliImportClasses.db.test.ts` fills the classes of a catalogue without them and prints the aisle counts. `support/capitalRelease.ts` makes that release as a temp copy of a fixture. The fixtures in `fixtures/` are release 18 rows in the release's own bytes, credited in the README there. Git treats them as binary, so their CRLF line ends and Windows-1252 names never change.
- `src/routes/__tests__/connections.db.test.ts` makes, lists and revokes connection keys on the real database, with the two switches set on the parsed `env`. It holds the user's row on its own connection to show a create waits and counts the key added meanwhile, and races six creates for the tenth place. `src/routes/__tests__/connectionsRevoke.db.test.ts` changes and resets passwords, and fails their transactions at commit with a deferred trigger to show a failed change revokes no key. `src/routes/__tests__/connectionsSession.db.test.ts` shows that only a live session makes a key. `src/routes/__tests__/connectionChanges.db.test.ts` pages a connection's record by cursor, with changes that share one moment and changes that land between two reads, and refuses a cursor the route did not issue and another person's connection. `src/routes/__tests__/connectionCounts.db.test.ts` checks each connection's count and the past connections. Both insert record rows with their times written out, through `src/__tests__/support/changeRows.ts`. `src/scripts/mcpSmoke/__tests__/localOnlyAgreesWithPg.test.ts` runs the smoke guard's addresses through pg's own parser. `src/lib/__tests__/connectionKeys.test.ts` renders the lookup's and the last-use write's SQL with drizzle's own dialect.
- `src/mcp/__tests__/` tests the endpoint. `harness.ts` makes every key at start-up, stands in for the key lookup, runs the app on a real port for the real MCP client, and freezes `Date` alone with `freezeDate`, so the limiters and the services read one fixed instant. `router.test.ts` covers the refusals, the Origin guard, the bodies, the `Host` header and the tool list in both protocol revisions. `deadKeyBrake`, `refusedKeyBrake`, `brakeAfterBody` and `rateLimit` run the limiters in order on one address, and move the frozen clock past a window to show it refill. `disabled.test.ts` starts the app with `MCP_ENABLED=false`. `server.db.test.ts` calls `get_context` with a key made through the API and compares it with `GET /targets` on a real database. `readTools.db.test.ts` does the same for every other read tool against its route on one frozen clock, with the tool list and helpers in `readToolSupport.ts`, and runs `look_up_barcode` against the `offStub` stand-in for Open Food Facts. `foodListTools.db.test.ts` compares `search_foods` with `own` and `list_scanned_foods` with their routes, an assistant's lookup among the products listed. `listFilterTools.db.test.ts` compares `list_saved_meals` with the meal filter and `search_foods` with `favourites` with their routes. `leftOutTools.db.test.ts` compares the three gap tools with their routes while kinds and a source are left out of the list. `importBoundary.test.ts` reads every file under `src/mcp/` with `importsOf` from `src/__tests__/support/importsOf.ts` and `withoutComments` from `src/__tests__/support/withoutComments.ts`. `registries.test.ts` keeps every write tool out of `READ_TOOLS`, and `writesOff.test.ts` starts the endpoint with `MCP_WRITES_ENABLED=false`. `entryWrites.db.test.ts` runs every entry write tool on a real database with a key made through the API: its change, its record row and its replay. `otherWrites.db.test.ts` does the same for the food and saved-meal tools, `savedMealFavouriteTool.db.test.ts` for `set_saved_meal_favourite`, `recipeTools.db.test.ts` for the recipe reads, the pasted shakshuka of the recipes design end to end and a recipe on a day, `recipeEditTools.db.test.ts` for the tools that create, edit, archive and mark recipes, `cookTools.db.test.ts` and `cookEditTool.db.test.ts` for the cook tools, all on the set-up in `recipeToolSupport.ts`, `groceryTools.db.test.ts` for the grocery list tools, `listLeftOutWrite.db.test.ts` for `set_list_left_out`, and `targetWrites.db.test.ts` for the targets tools, with the races a screen save and a second call run against `set_targets`, held by a pause in `setTargets`. `writeReplays.db.test.ts` holds a first call open with `serviceHolder` to race a second with the same request key, for a tool that adds, for each tool that changes what is there, and for a different call under the same key, and forces a failure after the service to show the change and its record go together. `writeBrakes.db.test.ts` runs both write limits for two keys of one person on a frozen clock, on both sides of each window. They share `writeSupport.ts`. `src/services/writes/recorded/__tests__/screenPath.test.ts` reads the recorded writes and fails on a row written there, a namespace or run-time import, or a function that calls other than one write service.
- The other route suites mock the database. They cover who may call each route, the codes a refused body answers and the answers that must not differ between accounts. The flows run on the real database in `src/routes/__tests__/authFlow.db.test.ts`. `signUpList.db.test.ts` runs sign-up, sign-in, a reset and Google sign-in with a sign-up list set, and `signUpOpen.db.test.ts` with `*`.

## Deployment

The image builds from `Dockerfile` with the repository root as its context, because it copies `packages/types`:

```bash
docker build -f apps/backend/Dockerfile -t hovimestari-backend .
```

Fly deploys it from the repository root with `flyctl deploy --remote-only --ha=false --config apps/backend/fly.toml`. The backend runs on exactly one machine in Frankfurt (`fra`), next to its Managed Postgres database, because the one-time codes, the rate limiters' budgets and the barcode lookup's budgets and memory live in process memory. `--ha=false` keeps a first deploy from creating two. The pool holds at most five connections, since the Developer plan allows twenty in all. Before a new version takes traffic, Fly runs the `release_command` in `fly.toml` on a temporary machine, which applies pending migrations. A non-zero exit stops the deploy and the old version keeps serving. On SIGTERM or SIGINT the server stops taking connections, finishes the requests in flight and ends the database pool before it exits. It gives up after ten seconds, and `kill_timeout = 15` gives it that time before Fly stops the machine. The steps, the secrets and the `BFF_SECRET` rotation are in [the Fly runbook](../../docs/setup/fly-backend.md), and [the go-live runbook](../../docs/setup/go-live.md) walks the whole first deploy.

### The image check

CI's `image` job proves the image on every pull request and every push to `master`. It builds `Dockerfile` with no `--target`, so the runtime stage is the one tested, and then runs `scripts/image-smoke.sh`. The script starts Postgres 16, runs the release command it reads from `fly.toml` against a fresh database, and boots the image with `NODE_ENV=production` and every secret generated at run time. It then checks the live server:

- `/livez` and `/health` answer, and `/health` reaches the database.
- `GET /api/v1/auth/providers` says Google and password reset are off, because the smoke sets no mail service, as production may run.
- `POST /api/v1/auth/forgot-password` answers 404 `password_reset_unavailable`, and the boot log says `password reset mail: off`.
- `POST /mcp` refuses a call with no key, with an unknown key and with a browser `Origin`.
- A relayed sign-up of the address in `SIGNUP_ALLOWED_EMAILS` answers 201, another address answers 403 `sign_up_closed`, and the boot log names one listed address.
- Node has full ICU: the Finnish January and the Finnish sort order.
- The Fineli import's dry run reads the test fixtures in the image.
- The set-password command loads in the image and refuses to run without a terminal.

Each check prints `PASS` or `FAIL` with its name, and any failure prints the server's log. Run it by hand on a machine with Docker and Python 3.11 or later, from the repository root:

```bash
scripts/image-smoke.sh                      # builds the image first
scripts/image-smoke.sh --image <tag>        # an image already built
```

Without Docker, `scripts/image-smoke.sh --local` runs the same checks against `node` and a local production build. Run `pnpm build` first. It makes a fresh `hovimestari_image` database on the server `SMOKE_ADMIN_DATABASE_URL` names, `postgresql://postgres@localhost:5432/postgres` by default, and listens on port 3999 or `SMOKE_LOCAL_PORT`.

### Deploys after the first

`.github/workflows/deploy-backend.yml` deploys the backend after CI passes on a push to `master`, and only while that commit is still the tip of `master`, so a late CI run never deploys an older commit. It runs nothing until the repository variable `DEPLOY_BACKEND` is `true`, and it reads the Fly deploy token from the repository secret `FLY_API_TOKEN`. A pull request's CI run never starts a deploy. "Run workflow" on `master` deploys the tip by hand, once CI has passed on it. Switching it on, what each failure looks like and rolling back are in [the continuous delivery runbook](../../docs/setup/continuous-delivery.md).
