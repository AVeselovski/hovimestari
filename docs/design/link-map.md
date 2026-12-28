# Link map

Every concept's home: the heading in the doc that owns it. The first mention of a concept in a human-facing doc links here. An agent that adds a home heading adds its row to this table in the same change, and one that renames a heading repoints every link to it in that change.

Paths are relative to `docs/`. The **Heading** column is the exact heading text, so the anchor resolves. "Doc" means link the doc itself, with no anchor.

Group rows by area, one `##` heading per area, in the same order as the feature catalog.

## Authentication

| Concept                                                                      | Home                                                                    | Heading                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------ |
| signing up, signing in, account                                              | `features/authentication.md#signing-up-and-signing-in`                  | `### Signing up and signing in`                  |
| who may sign up, the sign-up list                                            | `features/authentication.md#who-may-sign-up`                            | `### Who may sign up`                            |
| `SIGNUP_ALLOWED_EMAILS`, the sign-up list setting, the boot line             | `features/authentication.md#the-sign-up-list`                           | `### The sign-up list`                           |
| sign-in methods, linking Google, adding a password                           | `features/authentication.md#sign-in-methods`                            | `### Sign-in methods`                            |
| staying signed in, session                                                   | `features/authentication.md#staying-signed-in`                          | `### Staying signed in`                          |
| the browser session through the web server, relay                            | `features/authentication.md#the-browser-session-through-the-web-server` | `### The browser session through the web server` |
| rate limits                                                                  | `features/authentication.md#rate-limits`                                | `### Rate limits`                                |
| forgotten password, reset link                                               | `features/authentication.md#forgotten-password`                         | `### Forgotten password`                         |
| deleting an account, the cascade rule                                        | `features/authentication.md#deleting-the-account`                       | `### Deleting the account`                       |
| one-time codes                                                               | `features/authentication.md#one-time-codes`                             | `### One-time codes`                             |
| access token, refresh token, rotation, token family, superseded token, reuse | `features/authentication.md#tokens`                                     | `### Tokens`                                     |
| Google sign-in, Continue with Google                                         | `features/authentication.md#google-sign-in`                             | `### Google sign-in`                             |
| password hashing, the 72-byte rule                                           | `features/authentication.md#passwords-and-reset-links`                  | `### Passwords and reset links`                  |
| setting a password by hand, `user:set-password`                              | `features/authentication.md#setting-a-password-by-hand`                 | `### Setting a password by hand`                 |
| error codes, the error body                                                  | `features/authentication.md#errors`                                     | `### Errors`                                     |
| redirect after sign-in, `?redirect=`                                         | `features/authentication.md#the-redirect-after-sign-in`                 | `### The redirect after sign-in`                 |
| the same-origin guard                                                        | `features/authentication.md#the-same-origin-guard`                      | `### The same-origin guard`                      |
| linking Google, the link nonce, `?google=`                                   | `features/authentication.md#linking-google`                             | `### Linking Google`                             |

## The app

| Concept                                                          | Home                                                                    | Heading                                          |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------ |
| theme, light and dark, following the device                      | `features/appearance.md#choosing-a-theme`                               | `### Choosing a theme`                           |
| the pre-paint theme script                                       | `features/appearance.md#the-pre-paint-script`                           | `### The pre-paint script`                       |
| the browser chrome colour, `theme-color`                         | `features/appearance.md#the-browser-chrome-colour`                      | `### The browser chrome colour`                  |
| installing the app, home screen                                  | `features/installable-app.md#installing`                                | `### Installing`                                 |
| the web manifest                                                 | `features/installable-app.md#the-manifest`                              | `### The manifest`                               |
| offline, the offline strip                                       | `features/installable-app.md#without-a-network`                         | `### Without a network`                          |
| the offline strip's reach, a page's end room                     | `features/installable-app.md#offline-state`                             | `### Offline state`                              |
| the service worker, cached pages                                 | `features/installable-app.md#the-service-worker`                        | `### The service worker`                         |
| safe areas, insets                                               | `features/installable-app.md#safe-areas`                                | `### Safe areas`                                 |
| the app shell, tabs, tab bar, side rail                          | `app/shell.md`                                                          | Doc                                              |
| server fault, Something went wrong, Try again                    | `app/shell.md#when-the-server-is-at-fault`                              | `### When the server is at fault`                |
| the known-session flag, offline sign-in side                     | `features/authentication.md#the-browser-session-through-the-web-server` | `### The browser session through the web server` |
| the shell's layout, one scroll container                         | `app/shell.md#layout`                                                   | `### Layout`                                     |
| Library, the second tab, keeping recipes, foods and meals        | `app/recipes.md`                                                        | Doc                                              |
| the Library's segments, its action and search                    | `app/recipes.md#the-three-segments`                                     | `### The three segments`                         |
| the archived meals in the Library                                | `app/recipes.md#meals`                                                  | `### Meals`                                      |
| browsing the catalogue in the Library, Recently scanned there    | `app/recipes.md#foods`                                                  | `### Foods`                                      |
| the Library's food view                                          | `app/recipes.md#a-food-from-the-library`                                | `### A food from the Library`                    |
| the recipe editor                                                | `app/recipes.md#the-recipe-editor`                                      | `### The recipe editor`                          |
| the ingredient picker, adding an ingredient                      | `app/recipes.md#adding-an-ingredient`                                   | `### Adding an ingredient`                       |
| a recipe's page                                                  | `app/recipe.md`                                                         | Doc                                              |
| the servings stepper, a recipe's figures card                    | `app/recipe.md#servings-and-figures`                                    | `### Servings and figures`                       |
| logging a recipe from its page                                   | `app/recipe.md#log`                                                     | `### Log`                                        |
| the batch sheet, Log a batch, logging a batch on screen          | `app/batch-sheet.md`                                                    | Doc                                              |
| a batch's lines on screen, Leave out, Put back, Reset, the marks | `app/batch-sheet.md#ingredients`                                        | `### Ingredients`                                |
| Servings from this batch, other planned servings                 | `app/batch-sheet.md#servings-from-this-batch`                           | `### Servings from this batch`                   |
| Edit batch, changing a logged batch on screen                    | `app/batch-sheet.md#editing-a-batch`                                    | `### Editing a batch`                            |
| the ways into the batch sheet, useCookSheet                      | `app/batch-sheet.md#route-and-entry`                                    | `### Route and entry`                            |
| the Library's filter sheet, Filter, its orders                   | `app/recipes.md#the-filter-sheet`                                       | `### The filter sheet`                           |
| the food search hook, useFoodFinder                              | `app/log-sheet.md#route-and-entry`                                      | `### Route and entry`                            |
| design tokens, colours                                           | `app/colors.md#colour-tokens`                                           | `### Colour tokens`                              |
| the accent, what it means                                        | `app/colors.md#what-the-accent-means`                                   | `### What the accent means`                      |
| macro hues, energy, protein, carbohydrates, fat                  | `app/colors.md#the-macro-hues`                                          | `### The macro hues`                             |
| contrast                                                         | `app/colors.md#contrast`                                                | `### Contrast`                                   |
| type, typefaces, type scale                                      | `app/colors.md#type`                                                    | `### Type`                                       |
| motion tokens, sheet curve, reduced motion                       | `app/colors.md#motion`                                                  | `### Motion`                                     |
| z-index ladder, layers                                           | `app/colors.md#layers`                                                  | `### Layers`                                     |
| sheets and dialogs, swipe to close                               | `app/shell.md#sheets-and-dialogs`                                       | `### Sheets and dialogs`                         |
| bottom sheet, confirm dialog, sheet conventions                  | `app/shell.md#the-sheet-primitives`                                     | `### The sheet primitives`                       |
| rows, the row form, a pressed row, dividers to the edge          | `app/shell.md#rows`                                                     | `### Rows`                                       |
| row primitives, rowList, rowMain, the row bleed, row wash        | `app/shell.md#the-row-primitives`                                       | `### The row primitives`                         |
| the star on a row, RowStar, held rows, useHeldMembership         | `app/shell.md#the-row-primitives`                                       | `### The row primitives`                         |
| what kind a row is, the kind mark, KindMark, the legend          | `app/shell.md#what-kind-a-row-is`                                       | `### What kind a row is`                         |
| sign-in pages, guest pages                                       | `app/auth.md`                                                           | Doc                                              |
| settings, sign-in methods, account actions                       | `app/settings.md`                                                       | Doc                                              |
| first-run page                                                   | `app/first-run.md`                                                      | Doc                                              |
| number fields, date fields, parseDecimalInput                    | `../apps/web/README.md#numbers-and-dates`                               | `## Numbers and dates`                           |
| targets sheet, change targets, remove a change                   | `app/settings.md#targets`                                               | `### Targets`                                    |
| food names setting, Finnish or English choice                    | `app/settings.md#food-names`                                            | `### Food names`                                 |
| store links setting, S-kaupat or no store                        | `app/settings.md#groceries`                                             | `### Groceries`                                  |
| food data credit in Settings, Fineli attribution                 | `app/settings.md#food-data`                                             | `### Food data`                                  |
| Connected AI panel in Settings, connect an assistant             | `app/settings.md#connected-ai`                                          | `### Connected AI`                               |
| Activity sheet, a connection's changes, Show more                | `app/settings.md#activity`                                              | `### Activity`                                   |
| Day tab, Log food launcher, date bar                             | `app/day.md`                                                            | Doc                                              |
| the Day tab's header that stays in view, its hairline            | `app/day.md#the-header`                                                 | `### The header`                                 |
| the remembered day, the Day link, back to today                  | `app/day.md#coming-back-to-the-tab`                                     | `### Coming back to the tab`                     |
| the day summary, the gauge on screen                             | `app/day.md#the-summary`                                                | `### The summary`                                |
| the gauge's drawing, band, ticks, end-cap                        | `app/day.md#the-gauge`                                                  | `### The gauge`                                  |
| the week sheet, the Week button                                  | `app/day.md#the-week`                                                   | `### The week`                                   |
| entry rows, mark eaten, Mark all eaten                           | `app/day.md#the-entries`                                                | `### The entries`                                |
| marking a day untracked on screen                                | `app/day.md#untracked-day`                                              | `### Untracked day`                              |
| From your library, the gap on the Day tab, its +                 | `app/day.md#from-your-library`                                          | `### From your library`                          |
| the list's filter sheet, What to list, Filter on the Day tab     | `app/day.md#the-lists-filter-sheet`                                     | `### The list's filter sheet`                    |
| entry sheet                                                      | `app/day.md#the-entry-sheet`                                            | `### The entry sheet`                            |
| the copy sheet, Copy in the Entries row                          | `app/day.md#the-copy-sheet`                                             | `### The copy sheet`                             |
| the fill sheet, Fill days, the swap sheet                        | `app/day.md#the-fill-sheet`                                             | `### The fill sheet`                             |
| toast, undo toast                                                | `app/shell.md#toasts`                                                   | `### Toasts`                                     |
| the toast primitive, useToast                                    | `app/shell.md#the-toast-primitive`                                      | `### The toast primitive`                        |
| gauge colours, plan tints, target band                           | `app/colors.md#the-gauge`                                               | `### The gauge`                                  |
| marks over the camera, on-camera tokens                          | `app/colors.md#over-the-camera`                                         | `### Over the camera`                            |
| log sheet page, food search screen                               | `app/log-sheet.md`                                                      | Doc                                              |
| food search results, browse lists, no results                    | `app/log-sheet.md#the-search`                                           | `### The search`                                 |
| the log sheet's Recipes list, All 30 recipes                     | `app/log-sheet.md#the-recipes-list`                                     | `### The Recipes list`                           |
| food view, per 100 g figures, favourite star                     | `app/log-sheet.md#a-food`                                               | `### A food`                                     |
| own-food sheet, add a food, edit food                            | `app/log-sheet.md#adding-or-editing-your-own-food`                      | `### Adding or editing your own food`            |
| typed barcode in the log sheet, the barcode block                | `app/log-sheet.md#a-typed-barcode`                                      | `### A typed barcode`                            |
| a miss's ways on: Search by name, Scan again                     | `app/log-sheet.md#a-typed-barcode`                                      | `### A typed barcode`                            |
| the scanner sheet, the camera button, Type the number            | `app/log-sheet.md#scanning-a-barcode`                                   | `### Scanning a barcode`                         |
| portion sheet, add a portion                                     | `app/log-sheet.md#portions-of-your-own`                                 | `### Portions of your own`                       |
| the log sheet's status line                                      | `app/log-sheet.md#the-status-line`                                      | `### The status line`                            |
| "+", logging again on screen                                     | `app/log-sheet.md#logging-again-in-one-press`                           | `### Logging again in one press`                 |
| the log block, a food's log                                      | `app/log-sheet.md#a-food`                                               | `### A food`                                     |
| meal view, edit meal, archive meal, delete meal                  | `app/log-sheet.md#a-saved-meal`                                         | `### A saved meal`                               |
| the log sheet's recipe view, Open recipe from it                 | `app/log-sheet.md#a-recipe`                                             | `### A recipe`                                   |
| the log sheet opened on an item from the Day tab                 | `app/log-sheet.md#an-item-from-the-day-tab`                             | `### An item from the Day tab`                   |
| Back from a view, the log sheet's scroll and focus on Back       | `app/log-sheet.md#back-from-a-view`                                     | `### Back from a view`                           |
| archived meals view, restore                                     | `app/log-sheet.md#archived-meals`                                       | `### Archived meals`                             |
| saved meal sheet, save and log, save meal                        | `app/log-sheet.md#a-new-meal`                                           | `### A new meal`                                 |
| estimate sheet, add an estimate                                  | `app/log-sheet.md#an-estimate`                                          | `### An estimate`                                |
| closing sheet swallows presses, refused field into view          | `app/shell.md#the-sheet-primitives`                                     | `### The sheet primitives`                       |
| tall sheet, sheet with a fixed height                            | `app/shell.md#the-sheet-primitives`                                     | `### The sheet primitives`                       |
| press latch, entry guard, presses that wait                      | `app/shell.md#the-sheet-primitives`                                     | `### The sheet primitives`                       |

## Targets

| Concept                                                                          | Home                                                 | Heading                              |
| -------------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------ |
| targets, calorie range, protein range, floor                                     | `features/targets.md#setting-your-targets`           | `### Setting your targets`           |
| dated change, targets in force                                                   | `features/targets.md#changing-your-targets`          | `### Changing your targets`          |
| targets sheet fields, the days a change applies to                               | `features/targets.md#new-targets-and-edited-targets` | `### New targets and edited targets` |
| which targets a day uses, a day without targets                                  | `features/targets.md#which-targets-a-day-uses`       | `### Which targets a day uses`       |
| first run, no targets yet, going on without targets, opening it again from a day | `features/targets.md#the-first-run`                  | `### The first run`                  |
| first-run gate, spinner or tabs or first run                                     | `features/targets.md#the-first-run-gate`             | `### The first-run gate`             |
| not advice, no default target                                                    | `features/targets.md#not-advice`                     | `### Not advice`                     |
| today, the user's time zone                                                      | `features/targets.md#today-and-the-time-zone`        | `### Today and the time zone`        |

## Foods

| Concept                                                   | Home                                              | Heading                             |
| --------------------------------------------------------- | ------------------------------------------------- | ----------------------------------- |
| food catalogue, food source, retired food                 | `features/foods.md#the-food-catalogue`            | `### The food catalogue`            |
| source mark, a food row's mark                            | `features/foods.md#a-foods-source-mark`           | `### A food's source mark`          |
| food search, search ranking                               | `features/foods.md#searching-for-a-food`          | `### Searching for a food`          |
| basic food, one-food dish, recipe uses                    | `features/foods.md#searching-for-a-food`          | `### Searching for a food`          |
| word forms in search, a search's second list (`near`)     | `features/foods.md#searching-for-a-food`          | `### Searching for a food`          |
| a search of favourites alone (`favourites`)               | `features/foods.md#searching-for-a-food`          | `### Searching for a food`          |
| own foods apart in a search (`own`)                       | `features/foods.md#searching-for-a-food`          | `### Searching for a food`          |
| own food                                                  | `features/foods.md#your-own-foods`                | `### Your own foods`                |
| portions, household measures, a new food's portions       | `features/foods.md#portions`                      | `### Portions`                      |
| favourites                                                | `features/foods.md#favourites`                    | `### Favourites`                    |
| scanning a barcode, a read, the camera stops, the decoder | `features/foods.md#scanning-a-barcode`            | `### Scanning a barcode`            |
| recently scanned products, list_scanned_foods             | `features/foods.md#recently-scanned`              | `### Recently scanned`              |
| food-name language                                        | `features/foods.md#food-name-language`            | `### Food-name language`            |
| Fineli, its credit and licence                            | `features/foods.md#fineli`                        | `### Fineli`                        |
| Fineli import, Fineli release                             | `features/foods.md#the-fineli-import`             | `### The Fineli import`             |
| barcode lookup, Open Food Facts product                   | `features/foods.md#looking-up-a-barcode`          | `### Looking up a barcode`          |
| digits no barcode has, a shop's own number, Lidl codes    | `features/foods.md#looking-up-a-barcode`          | `### Looking up a barcode`          |
| copying a food into your own, Copy as my food             | `features/foods.md#copying-a-food-into-your-own`  | `### Copying a food into your own`  |
| carried barcode, Forget the barcode, Use barcode          | `features/foods.md#a-barcode-carried-from-a-miss` | `### A barcode carried from a miss` |
| Open Food Facts, its credit and licence                   | `features/foods.md#open-food-facts`               | `### Open Food Facts`               |
| food visibility, food scope                               | `features/foods.md#visibility`                    | `### Visibility`                    |

## Days and logging

| Concept                                                  | Home                                                         | Heading                                |
| -------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| day, entry, food entry, saved meal entry                 | `features/days.md#a-day-and-its-entries`                     | `### A day and its entries`            |
| planned and eaten, unmarked                              | `features/days.md#planned-and-eaten`                         | `### Planned and eaten`                |
| the two totals, eaten, planned, rounding                 | `features/days.md#the-two-totals`                            | `### The two totals`                   |
| position, distance, where a day stands, nothing recorded | `features/days.md#where-a-day-stands`                        | `### Where a day stands`               |
| untracked day, left out of the average                   | `features/days.md#an-untracked-day`                          | `### An untracked day`                 |
| figures that stay, basis, hidden source                  | `features/days.md#figures-that-stay`                         | `### Figures that stay`                |
| the week, a range of days                                | `features/days.md#the-week`                                  | `### The week`                         |
| the week's average, average day, counted days            | `features/days.md#the-weeks-average`                         | `### The week's average`               |
| estimate                                                 | `features/days.md#estimates`                                 | `### Estimates`                        |
| the figure computation                                   | `features/days.md#how-figures-are-computed`                  | `### How figures are computed`         |
| `setDaysUntracked`, the mark in code                     | `features/days.md#marking-a-day-untracked`                   | `### Marking a day untracked`          |
| adding, editing and moving an entry                      | `features/quick-logging.md#adding-and-changing-an-entry`     | `### Adding and changing an entry`     |
| marking eaten, marking planned                           | `features/quick-logging.md#marking-eaten-or-planned`         | `### Marking eaten or planned`         |
| copying entries                                          | `features/quick-logging.md#copying-entries`                  | `### Copying entries`                  |
| recent items, the last amount                            | `features/quick-logging.md#recent-items-and-the-last-amount` | `### Recent items and the last amount` |
| logging again                                            | `features/quick-logging.md#logging-again`                    | `### Logging again`                    |
| + on the gap's list, adding from the Day tab             | `features/quick-logging.md#adding-from-the-gaps-list`        | `### Adding from the gap's list`       |
| planning a fill, `POST /entries/plan`                    | `features/quick-logging.md#planning-a-fill`                  | `### Planning a fill`                  |
| client-chosen ids, replays                               | `features/quick-logging.md#a-request-sent-twice`             | `### A request sent twice`             |
| undo, removing and restoring an entry                    | `features/quick-logging.md#undo`                             | `### Undo`                             |
| without a connection, refused writes                     | `features/quick-logging.md#without-a-connection`             | `### Without a connection`             |
| web entry writes, counted writes, held                   | `features/quick-logging.md#writes-from-the-web-app`          | `### Writes from the web app`          |
| the log sheet                                            | `features/quick-logging.md#the-log-sheet`                    | `### The log sheet`                    |
| pending ids, one-tap adds                                | `features/quick-logging.md#writes-from-the-web-app`          | `### Writes from the web app`          |
| user row lock, write races                               | `features/quick-logging.md#locks-and-races`                  | `### Locks and races`                  |
| saved meal, meal source, a meal's description            | `features/saved-meals.md#a-saved-meal`                       | `### A saved meal`                     |
| a save that could not confirm, saved meal retry          | `features/saved-meals.md#a-save-that-could-not-confirm`      | `### A save that could not confirm`    |
| archiving and deleting a saved meal                      | `features/saved-meals.md#archiving-and-deleting`             | `### Archiving and deleting`           |
| favourite meals                                          | `features/saved-meals.md#favourite-meals`                    | `### Favourite meals`                  |
| the meal filter, meal bounds and sort                    | `features/saved-meals.md#filtering-and-sorting-the-meals`    | `### Filtering and sorting the meals`  |
| source filter, finding a meal by its source              | `features/saved-meals.md#finding-a-meal-by-its-source`       | `### Finding a meal by its source`     |
| saving and logging a meal, editing a meal                | `features/saved-meals.md#saving-and-logging-a-meal`          | `### Saving and logging a meal`        |
| saved meal writes from the web, the meal cache           | `features/saved-meals.md#writes-from-the-web-app`            | `### Writes from the web app`          |

## Recipes

| Concept                                                              | Home                                             | Heading                          |
| -------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------- |
| recipe, servings, method                                             | `features/recipes.md#a-recipe`                   | `### A recipe`                   |
| ingredient line, counted line, line not counted                      | `features/recipes.md#ingredient-lines`           | `### Ingredient lines`           |
| recipe figures, per serving, whole recipe                            | `features/recipes.md#a-recipes-figures`          | `### A recipe's figures`         |
| scaling, another number of servings                                  | `features/recipes.md#another-number-of-servings` | `### Another number of servings` |
| recipe entry, a recipe on a day, servings on a day                   | `features/recipes.md#a-recipe-on-a-day`          | `### A recipe on a day`          |
| copying a recipe, Duplicate                                          | `features/recipes.md#copying-a-recipe`           | `### Copying a recipe`           |
| recipe tags, favourite recipe, its star's rules                      | `features/recipes.md#tags-and-favourites`        | `### Tags and favourites`        |
| finding a recipe, recipe filter, last on a day                       | `features/recipes.md#finding-a-recipe`           | `### Finding a recipe`           |
| archiving and deleting a recipe                                      | `features/recipes.md#archiving-and-deleting`     | `### Archiving and deleting`     |
| a recipe's foods changing, hidden and retired foods                  | `features/recipes.md#when-a-food-changes`        | `### When a food changes`        |
| recipe basis, the recipe figure computation                          | `features/recipes.md#the-figures-in-code`        | `### The figures in code`        |
| a recipe save's locks, a refused line                                | `features/recipes.md#saving-a-recipe`            | `### Saving a recipe`            |
| reading a recipe entry's basis, the hide on delete                   | `features/recipes.md#recipe-entries-in-code`     | `### Recipe entries in code`     |
| cook, logging a batch, attaching, differs, a batch                   | `features/recipes.md#logging-a-batch`            | `### Logging a batch`            |
| changing a batch, update_cook, PUT /cooks/:id, PUT /entries/:id/cook | `features/recipes.md#changing-a-batch`           | `### Changing a batch`           |
| a cook's locks, the orphan purge, the differs query                  | `features/recipes.md#cooks-in-code`              | `### Cooks in code`              |

## The gap

| Concept                                             | Home                                                    | Heading                                 |
| --------------------------------------------------- | ------------------------------------------------------- | --------------------------------------- |
| the gap, closed, a day's distances                  | `features/the-gap.md#what-the-gap-is`                   | `### What the gap is`                   |
| the ranked list, suggestions, candidates            | `features/the-gap.md#the-list`                          | `### The list`                          |
| the rule, bands, quarters, recency                  | `features/the-gap.md#how-the-list-is-ordered`           | `### How the list is ordered`           |
| `gapOf`, the gap in code                            | `features/the-gap.md#the-gap-in-code`                   | `### The gap in code`                   |
| `candidatesOf`, `usesOf`, last amounts              | `features/the-gap.md#the-candidates-and-their-uses`     | `### The candidates and their uses`     |
| `rankCandidates`, the rule in code                  | `features/the-gap.md#the-rule-in-code`                  | `### The rule in code`                  |
| leaving out kinds and sources, `listLeftOut`        | `features/the-gap.md#leaving-things-out-of-the-list`    | `### Leaving things out of the list`    |
| `withoutLeftOut`, `storedLeftOut`, `setListLeftOut` | `features/the-gap.md#leaving-things-out-in-code`        | `### Leaving things out in code`        |
| `suggestionsQuery`, the list in the web app         | `features/the-gap.md#the-list-in-the-web-app`           | `### The list in the web app`           |
| `FillSheet`, `fillState`, the fill in the web app   | `features/the-gap.md#the-fill-in-the-web-app`           | `### The fill in the web app`           |
| filling days, a proposal, repeats                   | `features/the-gap.md#filling-days`                      | `### Filling days`                      |
| swap, alternatives, a different proposal            | `features/the-gap.md#a-different-proposal-and-swapping` | `### A different proposal and swapping` |
| a day the fill leaves open                          | `features/the-gap.md#when-the-fill-leaves-a-day-open`   | `### When the fill leaves a day open`   |
| `proposeFill`, `fillOutcome`, the fill in code      | `features/the-gap.md#the-fill-in-code`                  | `### The fill in code`                  |
| `planEntries`, its locks and ids                    | `features/the-gap.md#planning-in-code`                  | `### Planning in code`                  |

## Groceries

| Concept                                                           | Home                                                | Heading                            |
| ----------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------- |
| the grocery list, its days, a new list                            | `features/groceries.md#the-list-and-its-days`       | `### The list and its days`        |
| what the list is built from                                       | `features/groceries.md#what-the-list-is-built-from` | `### What the list is built from`  |
| whole batches, the batch count                                    | `features/groceries.md#whole-batches`               | `### Whole batches`                |
| a line, merging, units, grams in all                              | `features/groceries.md#lines-and-amounts`           | `### Lines and amounts`            |
| aisles, Fineli classes, moving a line, left off                   | `features/groceries.md#aisles`                      | `### Aisles`                       |
| ticks, removals, holds until the plan needs more                  | `features/groceries.md#ticks`                       | `### Ticks`                        |
| a tick waiting on the device, held back, retried                  | `features/groceries.md#ticks-on-a-device`           | `### Ticks on a device`            |
| Undo of a removal or a leave off, what it puts back               | `features/groceries.md#undo`                        | `### Undo`                         |
| Groceries, the third tab, the list on screen                      | `app/groceries.md`                                  | Doc                                |
| the list's head, the recipe chips, Copy as text, the waiting line | `app/groceries.md#the-head`                         | `### The head`                     |
| a grocery line's row, its tick mark and store link                | `app/groceries.md#the-aisles`                       | `### The aisles`                   |
| Left off on screen, Put back                                      | `app/groceries.md#left-off`                         | `### Left off`                     |
| the recipes sheet, the batch steppers                             | `app/groceries.md#the-recipes-sheet`                | `### The recipes sheet`            |
| the line sheet, Leave off my lists, Remove and Undo               | `app/groceries.md#the-line-sheet`                   | `### The line sheet`               |
| Add item, the add item sheet                                      | `app/groceries.md#the-add-item-sheet`               | `### The add item sheet`           |
| the days sheet, the new-list warning                              | `app/groceries.md#the-days-sheet`                   | `### The days sheet`               |
| the Groceries tab offline or failing to load                      | `app/groceries.md#loading-failure-and-offline`      | `### Loading, failure and offline` |
| the grocery list and an assistant, its record                     | `features/groceries.md#the-list-and-an-assistant`   | `### The list and an assistant`    |
| store links, search words, the store setting                      | `features/groceries.md#store-links`                 | `### Store links`                  |
| `buildGroceryList`, the list in code                              | `features/groceries.md#the-list-in-code`            | `### The list in code`             |
| the tick outbox, `TickOutboxProvider`, stored presses             | `features/groceries.md#the-tick-outbox`             | `### The tick outbox`              |
| the grocery writes, their locks and races                         | `features/groceries.md#writes-and-locks`            | `### Writes and locks`             |

## Connected AI

| Concept                                                                        | Home                                                    | Heading                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------- | ---------------------------------- |
| connected AI, connected assistant                                              | `features/connected-ai.md`                              | Doc                                |
| connection, connection key, key limit                                          | `features/connected-ai.md#connections-and-keys`         | `### Connections and keys`         |
| access, read only, read and write, key lifetime                                | `features/connected-ai.md#access-and-lifetime`          | `### Access and lifetime`          |
| showing a new key, key reveal, I have copied it                                | `features/connected-ai.md#showing-a-new-key`            | `### Showing a new key`            |
| revoking a key, revoked on a password change                                   | `features/connected-ai.md#revoking-a-key`               | `### Revoking a key`               |
| `MCP_ENABLED`, `MCP_WRITES_ENABLED`, the switches                              | `features/connected-ai.md#the-two-switches`             | `### The two switches`             |
| key format, key hash, key lookup and its states                                | `features/connected-ai.md#keys`                         | `### Keys`                         |
| the ten-key limit under concurrent creates                                     | `features/connected-ai.md#making-and-revoking`          | `### Making and revoking`          |
| what an assistant reads, `get_context`, the read tools                         | `features/connected-ai.md#what-an-assistant-reads`      | `### What an assistant reads`      |
| what an assistant can change, the entry tools, outcomes                        | `features/connected-ai.md#what-an-assistant-can-change` | `### What an assistant can change` |
| what stays out of an assistant's reach, deleting, removing a portion           | `features/connected-ai.md#what-stays-out-of-reach`      | `### What stays out of reach`      |
| the record of changes, the change record                                       | `features/connected-ai.md#the-record-of-changes`        | `### The record of changes`        |
| request key, replayed, a retry that lands once                                 | `features/connected-ai.md#request-keys`                 | `### Request keys`                 |
| app rules                                                                      | `features/connected-ai.md#the-app-rules`                | `### The app rules`                |
| a refused key, revoked or expired, the refusal texts                           | `features/connected-ai.md#when-a-key-stops-working`     | `### When a key stops working`     |
| the brakes, the request limit, the refused-key limits, the write limits        | `features/connected-ai.md#limits`                       | `### Limits`                       |
| switched off on the server, connecting off                                     | `features/connected-ai.md#switched-off-on-the-server`   | `### Switched off on the server`   |
| MCP endpoint, `/mcp`, the router's steps, protocol eras                        | `features/connected-ai.md#the-endpoint`                 | `### The endpoint`                 |
| key to service context, `AuthInfo.extra`, scopes                               | `features/connected-ai.md#from-key-to-service-context`  | `### From key to service context`  |
| tools, the result envelope, `defineTool`, the import boundary                  | `features/connected-ai.md#tools`                        | `### Tools`                        |
| write tools, `runWriteTool`, the write brakes in order, `WRITE_TOOLS`          | `features/connected-ai.md#write-tools`                  | `### Write tools`                  |
| `recordedWrite`, `RequestKeyTaken`, the recorded writes, the screen path       | `features/connected-ai.md#recording-a-change`           | `### Recording a change`           |
| reading the record, `listChanges`, the cursor, change counts, past connections | `features/connected-ai.md#reading-the-record`           | `### Reading the record`           |
| app rules text, `APP_RULES_SOURCES`, the rules stamp                           | `features/connected-ai.md#the-app-rules-text`           | `### The app rules text`           |
| the MCP smoke check, `mcp:smoke`                                               | `features/connected-ai.md#the-smoke-check`              | `### The smoke check`              |
| the request log and tool log on `/mcp`                                         | `features/connected-ai.md#logs`                         | `### Logs`                         |

## Running the live app

| Concept                                                       | Home                                                             | Heading                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------- |
| going live, the go-live runbook, `~/hovimestari-go-live.env`  | `setup/go-live.md`                                               | Doc                                               |
| moving the local database, the restore, the clean-up          | `setup/move-your-data.md`                                        | Doc                                               |
| starting over after a restore                                 | `setup/move-your-data.md#start-over`                             | `### Start over`                                  |
| a `psql` value that does not arrive through `fly mpg connect` | `setup/move-your-data.md#if-a-value-does-not-arrive`             | `### If a value does not arrive`                  |
| going live with an empty account, the fallback                | `setup/go-live.md#going-live-with-an-empty-account-instead`      | `#### Going live with an empty account instead`   |
| sign-in failing on the live address                           | `setup/go-live.md#sign-in-fails-on-the-live-address`             | `#### Sign-in fails on the live address`          |
| deploys, continuous delivery, the deploy token                | `setup/continuous-delivery.md`                                   | Doc                                               |
| rolling back a deploy                                         | `setup/continuous-delivery.md#rolling-back`                      | `### Rolling back`                                |
| connecting an assistant, the claude.ai connector              | `setup/connect-an-assistant.md`                                  | Doc                                               |
| the Fly app, Managed Postgres, the first deploy               | `setup/fly-backend.md`                                           | Doc                                               |
| changing a Fly secret                                         | `setup/fly-backend.md#changing-a-secret`                         | `### Changing a secret`                           |
| adding an address to the sign-up list                         | `setup/fly-backend.md#letting-someone-else-sign-up`              | `### Letting someone else sign up`                |
| a backup of the live database                                 | `setup/fly-backend.md#backing-up-to-your-laptop`                 | `### Backing up to your laptop`                   |
| setting a password on the live server                         | `setup/fly-backend.md#set-a-password-by-hand`                    | `### Set a password by hand`                      |
| the server's log on Fly, its normal lines at boot             | `setup/fly-backend.md#reading-the-logs`                          | `### Reading the logs`                            |
| switching reset mail on, Resend                               | `setup/resend-email.md`                                          | Doc                                               |
| the Vercel project, `BFF_SECRET` on Vercel                    | `setup/vercel-web.md`                                            | Doc                                               |
| the Node version on Vercel, the build log's normal warnings   | `setup/vercel-web.md#6-check-the-node-version-and-the-build-log` | `### 6. Check the Node version and the build log` |

## Example area

| Concept                      | Home                                             | Heading                         |
| ---------------------------- | ------------------------------------------------ | ------------------------------- |
| example concept, its synonym | `_templates/feature.md#mechanism-in-plain-words` | `### Mechanism, in plain words` |
