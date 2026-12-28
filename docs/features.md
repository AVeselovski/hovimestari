# Feature catalog

Every feature Hovimestari has, one or two sentences each, with a link to its detail doc. Anything not listed here is not built. What is planned is in [the requirements](requirements.md#mvp-scope-and-later), and the product framing is in the [overview](overview.md).

Feature docs and page docs are two different axes. A feature doc says what a feature is and how it works. A page doc says what a page is for, what it shows and which features it composes. A page composes several features, and a feature appears on several pages. A new feature starts from [the feature template](_templates/feature.md) and a new page from [the page template](_templates/page.md). The pages follow the features.

## Accounts

- **[Authentication](features/authentication.md)**: signing up and in with a password or Google, with sign-up limited to the addresses the server lists, staying signed in, recovering a forgotten password by mail where the server has a mail service, or by hand through the operator, changing, adding or removing the password, linking or unlinking Google, signing out on all devices, and deleting the account with everything in it. No browser JavaScript ever holds a refresh token.

## Targets

- **[Targets](features/targets.md)**: a calorie range and a protein range in the user's own numbers, offered once on a first-run page, which a person may pass by, and changed in Settings from a date the user picks. A user may have no targets and log all the same. A change applies from its date, a day before the first change has none, and the app offers no default and no suggestion.

## Foods

- **[Foods](features/foods.md)**: the food catalogue of Fineli's foods, scanned Open Food Facts products and each user's own foods, with portions, favourites, one search by any part of a Finnish or English name, a repeatable Fineli import, and a barcode lookup, typed or scanned, that keeps each product it finds for every later lookup. The log sheet, the Library and a recipe's ingredient picker search it, look barcodes up and copy any shared food into the user's own, and the Library and a connected assistant list the products a user scanned recently. The Library and a connected assistant can search the favourites alone.

## Days and logging

- **[Days](features/days.md)**: a day's entries, foods by weight, saved meals by count, recipes by servings and estimates, each planned or eaten, added up twice, as what was eaten and as what the day comes to with the plan, and placed against the user's own targets with a distance. A day not fully logged can be marked untracked, which keeps its entries and totals, measures them against nothing and counts them in no average. A week or any range of days gives its average day in both readings.
- **[Quick logging](features/quick-logging.md)**: adding, editing, moving, marking eaten or planned, copying, removing and restoring entries, each with an undo, and recent items, the foods, saved meals and recipes eaten lately, to log again with the amount of the last time. Marking an entry eaten or planned again in one tap, editing, moving and removing, each with Undo, are on the Day tab. Adding a food, a saved meal, a recipe or an estimate, saving a new meal and logging it in one action, and logging a recent item again in one press are in the log sheet. Copying entries to another day, with Undo, is on the Day tab.
- **[Saved meals](features/saved-meals.md)**: a meal eaten again and again, saved once with its source, its figures for one meal and an optional description, and logged by count. The log sheet lists them with a filter by source and logs them, and the log sheet and the Library both save, edit, archive, restore and delete them. The user marks a meal as a favourite with its star in the Library and in a meal's view in the log sheet, and favourite meals come first in the log sheet's My meals. A connected assistant marks meals as favourites too. The Library and a connected assistant list the meals filtered by words, source, favourites and protein and energy per meal, sorted by name, protein or energy.

## Recipes

- **[Recipes](features/recipes.md)**: a dish written once with its servings, ingredient lines that point at foods, lines not counted such as salt, a method, notes and tags, with figures per serving and for the whole recipe computed from its foods and never typed. A recipe reads at another number of servings, is found by words, tags and figures per serving, marked as a favourite, archived and deleted. A recipe goes on a day by servings, with one serving's figures taken when it is added, and its planned entries from today on follow later edits. A recipe that days use is hidden when deleted. One batch is logged with its own lines and servings, whether it came out different or as written, and a changed line can be reset to the recipe's. A batch's entries carry its figures, which no food or recipe edit changes. The batch of a logged entry can be changed, and only that entry takes the new figures. A copy of one plans the recipe again, and a batch can be saved as a new recipe. The Library lists them, filters them by figures per serving, sorts them and makes them from foods in an editor. A recipe's page shows its figures at any number of servings and puts servings on a day, and the log sheet lists them, finds them, marks them as favourites in a recipe's view and logs them by servings. The batch sheet, opened from Log a batch, logs a batch from an entry, the log sheet or the recipe's page, and opened from Edit batch on a serving from a batch, changes the batch of that serving alone. A connected assistant keeps them, puts them on days, logs batches and changes the batch of one entry too.

## The gap

- **[The gap](features/the-gap.md)**: what a day's plan still lacks to reach the protein floor and the calorie range, on today and later days that have targets and are not marked untracked, and the person's own recipes, saved meals and favourite foods they have eaten, each at their last amount, ranked against it by one documented rule, and a proposal by the same rule that fills the days the person chooses, to plan in one write. The kinds and saved-meal sources the person leaves out, stored on their account, are left out of both. The Day tab lists them under the entries and fills the days the person ticks, with swaps, removals and a different proposal, and a connected assistant reads them, proposes a fill, plans it and sets what is left out.

## Groceries

- **[Grocery list](features/groceries.md)**: one list over the days a person picks, gathered from the recipes planned on them in whole batches and merged by food into lines by aisle, each linking to the store's own search, with ticks that hold until the plan needs more. On the Groceries tab a person ticks lines, even offline, sets each recipe's batches, adds items of their own, renames a line, gives it an amount, moves it to another aisle, leaves it off for good, removes it with Undo, copies the list as text and clears it, and a connected assistant makes the same changes, each one recorded.

## Connected AI

- **[Connected AI](features/connected-ai.md)**: named connection keys, read only or read and write, each with a lifetime and shown once, that a person makes, lists and revokes in Settings to give their own AI assistant access over the Model Context Protocol, where it reads what the screens show, a day's gap with the person's library ranked against it, a proposal that fills the days it names, a barcode lookup, a recipe draft's preview, the grocery list and the rules for reading every figure. With a writing key it logs, plans, changes, marks, copies, removes and restores entries, adds and edits the person's own foods and portions, marks favourites, saves, edits and archives saved meals and marks them as favourites, creates, edits, tags and archives recipes, marks them as favourites and puts them on days, logs a batch, changes the batch of one entry, saves a batch as a recipe, sets and removes targets, changes the grocery list, sets what the gap's list leaves out and marks days untracked, and every change it makes is recorded under the connection's name for the person to read in Settings under Activity.

## The app

- **[Appearance](features/appearance.md)**: a light theme, a dark theme, or following the device, chosen in Settings and kept on each device. The first frame is already in the chosen theme.
- **[Installable app](features/installable-app.md)**: installs to a phone's home screen and opens without the browser's bar. A visited tab opens again offline, with a plain line saying so.

## Pages

- **[The app shell](app/shell.md)**: the frame every signed-in screen sits in, with the four tabs, the sheets and the toasts.
- **[Day](app/day.md)**: one day, its two readings against the person's targets, its entries to mark, change and remove, and the person's library ranked against its gap, to add to the plan in one press or to fill the coming week's days in one go.
- **[Library](app/recipes.md)**: the second tab, in three segments, each with its own search and a row of chips that starts with Favourites: the recipes, with their tags, a filter sheet, orders and a star on each active row, the saved meals, with their sources, a filter sheet, orders and a star on each active row, and the foods, with their favourites alone, with your own, the products you scanned recently, a search of the whole catalogue and a star on each row. Recipes, meals and your own foods are made, edited and deleted there, recipes and meals archived, and any food opens to read, star or copy into your own.
- **[A recipe](app/recipe.md)**: one recipe, its figures at any number of servings, and putting servings on a day.
- **[The batch sheet](app/batch-sheet.md)**: logging one batch of a recipe with its own ingredients and servings, changed or as written, on one day or several. It also changes the batch of one entry, opened from Edit batch on a serving from a batch, and leaves every other entry as it is.
- **[The log sheet](app/log-sheet.md)**: logging a food, a saved meal, a recipe or an estimate to a day, logging a recent item again in one press, finding a food, a meal or a recipe, looking up a barcode typed or scanned with the camera, reading its figures, and keeping foods and saved meals of your own.
- **[Groceries](app/groceries.md)**: the third tab, with the grocery list by aisle, its days, ticking as things go in the basket, Copy as text, the lines left off, and changing the list: batches, a line's name, amount and aisle, items, removals and Clear.
- **[Settings](app/settings.md)**: targets, the language of food names, the store the grocery list links to, the theme, sign-in methods, the account and the food data credit.
- **[First run](app/first-run.md)**: the page that offers a new account its targets, once, before the tabs, and opens again from a day for a user with none.
- **[Sign-in and account pages](app/auth.md)**: signing in, creating an account and resetting a password.
- **[Colours and type](app/colors.md)**: the design tokens every screen paints with.
