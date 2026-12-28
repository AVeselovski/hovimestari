# @hovimestari/web

The web app and installable PWA: Next.js 16 with the App Router, React 19, Tailwind CSS 4, TanStack Query and `next-intl`. It talks to the backend in `apps/backend`, directly for ordinary calls and through its own route handlers for anything that carries a refresh token. Feature behaviour lives in the [feature docs](../../docs/features.md) and the pages in the [page docs](../../docs/app/shell.md). This README covers the source layout, the session, copy, running the app and tests.

## Source structure

```text
vercel.json                     Vercel's build command, the region its functions run in and the one branch it deploys
messages/
└── en.json                     The message catalog: every string the app renders
public/
├── sw.js                       The service worker: network-first pages, cache-first assets, nothing under /api/
└── icon-192.png, icon-512.png  The app icons
src/
├── app/
│   ├── layout.tsx              The document: fonts, viewport, the pre-paint theme script, the providers
│   ├── globals.css             The design tokens, the safe-area and motion tokens, and the sheet, toast, gauge and footer utilities
│   ├── manifest.ts             The web manifest at /manifest.webmanifest
│   ├── not-found.tsx, error.tsx, global-error.tsx  The page for an unknown address and the two error pages
│   ├── fonts/                  Fraunces, Instrument Sans and JetBrains Mono, variable woff2
│   ├── auth/(guest)/           Sign in, sign up and forgot password, behind GuestGuard
│   │   └── layout.tsx          Reads on the server whether Google is offered
│   ├── auth/reset-password/    Choose a new password, open with or without a session
│   ├── (app)/                  The signed-in tabs, behind AuthGuard and inside the shell
│   │   ├── layout.tsx          AuthGuard, then the per-user query cache and key reveal store, then the first-run gate, then AppShell
│   │   ├── page.tsx            Day: renders DayTab inside Suspense, since it reads ?date=
│   │   ├── recipes/            The Library: renders RecipesTab inside Suspense, since it reads ?show=
│   │   │   └── [id]/           One recipe: renders RecipePage
│   │   ├── groceries/          Groceries: renders GroceriesTab
│   │   └── settings/           Settings: Targets, Food names, Groceries (the store links), Appearance, Connected AI, Sign-in methods, Account and Food data, and their sheets
│   │       └── _components/    One file per section and sheet. Connected AI is ConnectedAiSection, with ConnectionRows, CreateConnectionSheet, AccessLevelField, KeyRevealSheet, ConnectionInstructions, CopyButton, ConnectionActivitySheet (a connection's record, a page at a time), changeText.ts (one recorded change as a headline and its lines, and as one sentence for a screen reader), recipeChangeText.ts (a recipe change's lines) and groceryChangeText.ts (a grocery list change as a headline and its lines)
│   └── api/auth/               The session route handlers
│       ├── _constants.ts       Cookie names, paths, lifetimes and attributes
│       ├── _guard.ts           The same-origin guard every POST handler runs first
│       ├── _relay.ts           relay(): the call to the backend with the secret and the client address
│       ├── _session.ts         Turns a backend grant into the cookie and the browser's session
│       ├── sign-in/, sign-up/, refresh/, sign-out/   POST handlers
│       ├── google/start/, google/complete/           The two ends of Google sign-in
│       └── google/link/start/, google/link/complete/ The two ends of linking Google, bound by a nonce cookie
├── components/
│   ├── AuthGuard.tsx           Renders the app when signed in, or offline on a device with a known session, else the guest side or sign-in
│   ├── account/                SignOutButton, DeleteAccountButton and DeleteAccountSheet, for Settings
│   ├── day/                    The Day tab:
│   │   ├── DayTab.tsx          One day: the date from ?date= or today, the state frame, the entry, week, copy and fill sheets' mounts
│   │   ├── DayHeader.tsx       The date bar and the launcher, kept at the top while the day scrolls under them, with the hairline
│   │   ├── DateBar.tsx         Previous day, the day's label over the native date input, Next day
│   │   ├── DayLauncher.tsx     "Log food" or "Add to plan", the log sheet's one mount, and useLogSheet, its open state, which can start on an item
│   │   ├── DaySummary.tsx      Both readings, the distances or the words for a past reading with nothing recorded, carbohydrates and fat, and the two notes, each line in its reserved room
│   │   ├── distanceCopy.ts     A distance in the summary's words, "At the upper bound" at zero, both distances of a reading as shown and as spoken, and their longest forms
│   │   ├── Distances.tsx       Both distances of a reading, each kept on one line, alone or with the spoken form for a screen reader
│   │   ├── noTargets.ts        Whether a day, loaded or still loading, shows without targets, and the week's line on when targets start
│   │   ├── Gauge.tsx           Draws one gauge from gaugeGeometry (track, band, fills, end-cap, ticks), and AverageGauge, the week's average as a ring under the ticks and a dot over them, with the band and ticks shared
│   │   ├── gaugeGeometry.ts    Every position on a gauge and on the average gauge, in per cent of the track, as pure functions
│   │   ├── WeekSheet.tsx       The week sheet: the week's title, the table, the counted line, the targets line and Previous and Next
│   │   ├── WeekTable.tsx       The week as a table, one row per day, with the average row in its foot
│   │   ├── WeekAverageRow.tsx  The week's average day: its figures, its spoken counts and its gauges, its label out of flow
│   │   ├── weekCells.ts        What the day rows and the average row share: columns, gaps, figure type, position words, the week's kind
│   │   ├── EntryList.tsx       "Entries", Mark all eaten and Copy, the rows and the empty line
│   │   ├── UntrackedDay.tsx    The checkbox under the log that marks the day untracked
│   │   ├── EntryRow.tsx        One entry: its state mark and the button that opens the entry sheet
│   │   ├── entryMeta.tsx       An entry's amount line, shared by its row and the copy sheet
│   │   ├── StateMark.tsx       The 44px state mark: the circle that marks eaten, the check that marks planned, the dashed circle
│   │   ├── GapSection.tsx      "From your library": Filter and Fill in its heading, the left-out line, the Planned line, the rule line, the rows, Show more, the box for what goes past the bound, and each state
│   │   ├── SuggestionRow.tsx   One item of the list: the body that opens the log sheet on it, its figures, what Planned becomes, and "+"
│   │   ├── SuggestionRowBody.tsx  What a library item's row shows wherever it is listed: its lines, its figures, what Planned becomes and its spoken name
│   │   ├── gapLine.ts          The Planned line's figure, a row's key, name, amount and add, useHeldRows, which holds the rows' order for one plan, and useRowOrderKey, the key the rows' presses wait on
│   │   ├── useGapList.ts       The section's two reads of the list, without and with the items past the bound, and whether the one on screen is for the plan on screen
│   │   ├── LeftOutLine.tsx     "Left out: Saved meals and Calori.", the choice in force, in the section and the fill sheet
│   │   ├── LeftOutSheet.tsx    "What to list": a FormSheet of boxes for the kinds and the saved meals' sources, with List all
│   │   ├── FillSheet.tsx       "Fill days": a tall FormSheet with the days and the proposal, its requests, its ids for the open and the swap sheet stacked on it
│   │   ├── FillDays.tsx        The fill sheet's days: the shown day and the six after it, each with its box and its planned distances or why it cannot be filled
│   │   ├── FillProposal.tsx    The fill sheet's proposal: Days and Different proposal, the count, and each day's item rows with Swap and remove, result line and note
│   │   ├── fillState.ts        The proposal as the sheet holds it, each item with its slot and id, its repeat dates, and the plain changes a removal or a swap makes
│   │   ├── SwapSheet.tsx       "Instead of Chicken curry": up to five alternatives to one item, stacked on the fill sheet
│   │   └── useRowFocusKeeper.ts  Keeps focus in a list whose rows a new answer takes away
│   ├── entries/                The entry sheet, the copy sheet and their fields:
│   │   ├── EntrySheet.tsx      A FormSheet on one entry: Eaten or Planned, the amount, its figures, the date, Remove entry
│   │   ├── CopyEntriesSheet.tsx  A FormSheet that copies ticked entries of a day to another date, with its own ids for the open
│   │   ├── AmountField.tsx     A food's amount: the unit chips and one number field
│   │   ├── CountField.tsx      A saved meal entry's count of meals, or a recipe entry's servings
│   │   ├── EstimateFields.tsx  An estimate's name, four figures and note
│   │   ├── FigureFields.tsx    Four typed figures two by two, with one shared line under them
│   │   ├── StateChoice.tsx     Eaten or Planned, with Eaten unavailable on a future date
│   │   ├── portionLabel.ts     portionName(): a portion's name for a reader, its Fineli unit first, and the hook that uses it
│   │   ├── amount.ts           An amount as typed: grams or a count, its parsing, its grams and chip switches
│   │   └── entryForm.ts        The sheet's fields, the PATCH of changed fields, its exact inverse and the preview
│   ├── figures/                MacroFigures, the four figures in rows or in one row, MacroDot, the dot in a macro's hue, and PerOneFiguresLine, one serving's or one meal's figures on one line in a row, with that line's recipes
│   ├── foods/                  Foods on the web, and the log sheet that holds them:
│   │   ├── FoodSheet.tsx       The log sheet: the status line, the search, a food's, a meal's and a recipe's view, the archived meals, Log, and the sheets stacked on it
│   │   ├── useSheetNavigation.ts  The sheet's views as a stack, with each one's scroll and the row that opened the next
│   │   ├── useFoodSheetStack.ts   The log sheet's stack of views, the first view when it opens on an item, and the status that item starts at
│   │   ├── foodSheetView.ts    The sheet's views as data, what each one logs, and the grams a food's view hands on to a copy saved from it
│   │   ├── FoodSheetStack.tsx  The scanner, the own-food, portion, saved meal and estimate sheets and the delete confirmations, stacked on the log sheet
│   │   ├── SearchField.tsx     The search field pinned in the sheet's header, labelled "Search foods, meals and recipes", with the camera button or the clear cross at its end, and clearField(), which Search by name shares
│   │   ├── ScannerSheet.tsx    The camera scanner: the live view with its band, Torch and Try again, a line for each state and Type the number
│   │   ├── scanner/            The scanner's camera and decoder:
│   │   │   ├── useCameraStream.ts  The camera and its decode loop over the band's part of each frame (`visibleBand`), with a session number so every way out stops every track
│   │   │   ├── decoder.ts      The one file that imports zxing-wasm: loads the reader with the app's own wasm, reads the retail formats
│   │   │   └── useScanner.ts   The food search's side: opens the scanner, types a read into the field, looks it up and places focus
│   │   ├── useFoodFinder.tsx   The food search as a hook: the field, the results or the host's browse or the barcode block, the barcode carried from a miss, and the scanner and own-food sheets, for a host's header, body and stacked slots
│   │   ├── FinderResults.tsx   The finder's results in its two layouts: one list (the log sheet, the picker), or My foods then Other matches (the Library)
│   │   ├── FoodViewSheet.tsx   One food in a sheet over the Library: Back, the star, the detail without the log block, and its copy, edit, portion and delete sheets
│   │   ├── CarriedLine.tsx     The line at the top of the search while a barcode from a miss is carried, in a status region, with Forget the barcode
│   │   ├── digits.tsx          monoDigits(), which sets a barcode in mono wherever a catalog line names one
│   │   ├── FoodSearchView.tsx  The log sheet's browse lists, the recipes and saved meals that lead its results, and FoodList, one titled list of foods
│   │   ├── useBarcodeMode.tsx  The search in barcode mode: text of 8 to 14 digits puts the barcode block in place of the lists
│   │   ├── BarcodeResult.tsx   The barcode block: "Barcode {code}", Look up, the lookup's answer or failure, and the ways on from a miss
│   │   ├── useBarcodeLookup.ts The lookup of the held code, sent on a press, with its answer kept true to the foods
│   │   ├── FoodListSection.tsx One titled list of food rows in the Library: its rows, its empty line or its held line, with what the host adds to each row and the star on each
│   │   ├── FoodRow.tsx         One food in a list: names, energy and protein per 100 g or a meta line after the food's source mark, the star, as a mark or as its own control, and a trailing control
│   │   ├── FoodDetail.tsx      A food's view: the header with Back, the name and the star, and the detail with figures, portions and Copy as my food
│   │   ├── CopyToOwnButton.tsx Copy as my food, the one button the log sheet, the Library and the picker show on a Fineli or Open Food Facts food, labelled by whether a barcode is carried
│   │   ├── Per100gFigures.tsx  The four figures per 100 g, through MacroFigures
│   │   ├── FavouriteButton.tsx The star: a 44px toggle with aria-pressed
│   │   ├── FoodSourceLine.tsx  Where a food's figures come from, one row, with the link to the credit, the words Open Food Facts linked to the product's page, and an own food's barcode
│   │   ├── useFoodFavourite.ts A food's favourite star: what a food's marks turn, put back and read again
│   │   ├── useFoodViewState.ts What a food's view holds around its body: the detail, the star, its line or the status line's, and a food found gone
│   │   ├── OwnFoodSheet.tsx    Add an own food, empty or filled from a start with its portions, or edit one with its delete, offering a carried barcode
│   │   ├── useOwnFoodDelete.ts The one delete of an own food: asks first, takes a food already gone as deleted, drops it from the lists
│   │   ├── PortionSheet.tsx    Add or edit an own portion, with its delete
│   │   └── ownFoodForm.ts      The two forms' fields, a new food's start and a copy's, their parsing and the shared schemas
│   ├── groceries/              The Groceries tab and the tick outbox:
│   │   ├── GroceriesTab.tsx    The list, or no list, the loading frame, the failed and offline notices, the days sheet's one mount and Clear's dialog
│   │   ├── GroceryListView.tsx  A list on the page, one per list by its id: its head, aisles, Left off and Clear list, its sheets, and where focus goes after each change
│   │   ├── ListHead.tsx        The days row, the recipe chips, Add item and Copy as text, the count of ticks not saved yet on the Days label's line, and the frame that holds their place before the first read
│   │   ├── RecipeChips.tsx     The recipes on the list as chips, each with its batches
│   │   ├── RecipesSheet.tsx    The recipes on the list: planned servings, and a stepper for the batches from 0 to 100
│   │   ├── useBatchSteps.ts    The steppers' sends, held by the list view: each count shown at once, one send at a time for the whole list, a failure per recipe
│   │   ├── AisleSection.tsx    One aisle's heading, named from the catalog, which stays at the top while its rows scroll under it, and its rows
│   │   ├── GroceryLineRow.tsx  One line: the body that ticks it, with its name and amount line, the store link and ⋯
│   │   ├── LineSheet.tsx       A line's sheet: name, amount, aisle, Leave off my lists, its recipes, and Remove
│   │   ├── AddItemSheet.tsx    Add an item of the person's own: name, amount and aisle
│   │   ├── GroceryFields.tsx   The fields the two sheets share, and their form state, check and refusals (useGroceryForm)
│   │   ├── TickMark.tsx        The 24px tick mark, with the dashed ring while a tick waits
│   │   ├── LeftOffLines.tsx    Left off, closed at the list's end, with Put back
│   │   ├── DaysSheet.tsx       The days sheet: From and To, and the new-list warning
│   │   ├── groceryFormat.ts    A line's amount line, read and spoken, the list's days, and Copy as text
│   │   ├── groceryLine.ts      What a line showed when pressed, as the server keeps it (seenOf)
│   │   ├── useGroceryList.ts   The list's read
│   │   ├── useGroceryActions.ts  Every change to the list but a tick, with the toasts and their Undo
│   │   ├── useTick.ts          A line's tick as shown, the server's or this device's press over it, and the press itself
│   │   ├── TickOutboxProvider.tsx  Sends the waiting ticks, retries them and handles refusals, for the whole signed-in app
│   │   └── tickOutbox.ts       The waiting ticks per list and line, kept in the device's storage
│   ├── log/                    Logging in the log sheet, and the saved meal parts the Library shares:
│   │   ├── StatusLine.tsx      The header's first line: the day the sheet logs to, or for a moment a failure or a note
│   │   ├── CreateActions.tsx   "New meal" and "Add an estimate", the first controls while browsing
│   │   ├── RecentList.tsx      The recent items, foods, meals and recipes, each with its last amount and "+"
│   │   ├── RecipeRows.tsx      A recipe's row in the log sheet, the rows the search finds, and the Recipes list while browsing: five recipes and All 30 recipes
│   │   ├── heldList.tsx        Open lists hold their order and rows while they can be pressed, and stay in the cache while the sheet is open
│   │   ├── SavedMealList.tsx   The saved meals while browsing: the source chips, each meal with "+", Archived meals
│   │   ├── SourceChips.tsx     "All" and one chip per source, one row that scrolls sideways
│   │   ├── mealFilter.ts       Meals whose name or source holds every typed word, folded, and the sources they name
│   │   ├── SavedMealRow.tsx    One saved meal in a list, a button that opens its view, its star slot, and a star control or a trailing control
│   │   ├── LogAgainButton.tsx  The 44px "+", with its busy ring
│   │   ├── AgainButton.tsx     A "+" named for what it adds, on the sheet's one-press add
│   │   ├── againItems.ts       What "+" adds for a food, a meal or a recipe: its last amount
│   │   ├── amountLabel.ts      How an amount reads: "200 g", "2 × Medium piece · 110 g", "1 meal", "1 serving"
│   │   ├── lastLine.tsx        A food's "Last" line in Recent and Favourites, the dot kept with the grams after it
│   │   ├── browseLogging.ts    What the browse lists need to log again and to open a food, a meal or a recipe
│   │   ├── useLogAgain.ts      The one-press add: its pending id, held while its failure shows, one at a time
│   │   ├── useLogForm.ts       A food's, a meal's or a recipe's log: prefill, chips, figures, state, its id and its submit
│   │   ├── LogBlock.tsx        The log form: chips and amount, or meals or servings, the figures, Eaten or planned
│   │   ├── AmountFigures.tsx   "For this amount" and the four figures under an amount, shared with the ingredient picker and a recipe's log sheet
│   │   ├── foodChips.ts        A food's unit chips: grams, the last amount's portion, the food's other portions
│   │   ├── LogFooter.tsx       The pinned footer: the refusal line and Log or Add to plan
│   │   ├── MealView.tsx        A saved meal: the log block, its description, its figures per meal, Edit, Archive or Restore, Delete. Its star is in the sheet's header
│   │   ├── RecipeView.tsx      A recipe in the log sheet: the log block with servings, its figures per serving, Open recipe. Its star is in the sheet's header
│   │   ├── ArchivedMealsView.tsx  The archived meals, read when the view opens, each with Restore
│   │   ├── useMealActions.ts   Archiving and restoring a meal, one at a time, with the failure on the status line or where the press names
│   │   ├── useMealFavourite.ts A meal's favourite star: what a meal's marks turn, put back and read again
│   │   ├── useMealViewStar.ts  The meal view's star, on the view star with the saved meals' lists
│   │   ├── useRecipeViewStar.ts  The recipe view's star, on the view star with the recipe lists
│   │   ├── SavedMealSheet.tsx  A new meal or an edit with Delete: Save and log with the log sheet's logging, save only without, Archive meal where passed
│   │   ├── useSavedMealDelete.ts  The one delete of a saved meal, behind the meal view and the meal sheet
│   │   ├── EstimateSheet.tsx   Add an estimate, stacked on the log sheet
│   │   ├── mealSends.ts        A new meal pressed again after a send that could not confirm: the latest press decides
│   │   ├── useFormFields.ts    A form's values and refusals, a change clearing its field's refusal
│   │   └── mealForm.ts         The two sheets' fields, read with the shared schemas, and what a meal's edit sends
│   ├── auth/                   AuthPage, the guest frame, and the offline and server-fault pages
│   ├── form/                   The form parts the guest pages and the sheets share:
│   │   ├── Field.tsx           A labelled input with one line under it for its hint or its error
│   │   ├── ProseField.tsx      A labelled text area with its line: a recipe's Method and Notes, a saved meal's description
│   │   ├── FormError.tsx       The announced line for a refusal that belongs to no field, above a page form's button or in a sheet's footer
│   │   ├── focus.ts            focusField(): puts focus in a field by its id
│   │   └── issues.ts           firstIssues() and passwordFieldError(): a schema's or the server's error, per field
│   ├── ErrorFrame.tsx          The body of the error pages
│   ├── GuestGuard.tsx          Renders a guest page, or sends a signed-in visitor on
│   ├── FullPageSpinner.tsx     What shows while the session is restored
│   ├── GoogleSignInButton.tsx  "Continue with Google", when the deployment offers it
│   ├── Icon.tsx                The outline icon set: Heroicons, and Lucide glyphs for the kind marks and the Foods segment
│   ├── items/                  What kind a row stands for, the star a row of the Library carries, and the favourite marks of every kind:
│   │   ├── KindMark.tsx        What kind a row is: the mark at the start of its amount line, the word only a screen reader hears, and the heading or segment label with its mark
│   │   ├── RowStar.tsx         A row's favourite star as a control of its own, laid over the slot the row keeps for its star
│   │   ├── useFavouriteMarks.ts The one favourite star for every kind of item: marks one after another per item, lists read once the last of the kind has its answer
│   │   ├── useHeldMembership.ts Keeps a row whose star was pressed in its place until the list's search or filter changes
│   │   ├── useViewStar.ts      A view's star in the log sheet: a press still out, else the item as the cached lists hold it, and its failure in the status line's words
│   │   └── useRowStars.ts      A page's star presses with their toast, and a list's rows held around a star press
│   ├── library/                What every Library segment shares:
│   │   ├── ListChips.tsx       The chip row under the search: Favourites, then the segment's chips
│   │   ├── librarySegments.ts  Each segment's chips: the recipes' tags, the meals' sources one at a time, and what a press chooses
│   │   ├── FilterButton.tsx    Filter, the icon button after the search field on Recipes and Meals, and in the Day tab's library list heading, with the count in force on its corner
│   │   ├── FilterSheet.tsx     The filter sheet: Sort by and four bounds per serving or per meal, held as a draft that only its Show button applies
│   │   └── listFilterDraft.ts  A list's order and bounds, the count on Filter, and the sheet's draft read into them
│   ├── QueryProvider.tsx       The query client for one signed-in user
│   ├── ConnectionRevealProvider.tsx  The one new connection key not yet confirmed copied, in React state only
│   ├── ServiceWorkerRegistration.tsx  Registers sw.js in production builds
│   ├── recipes/                The Library and a recipe's page:
│   │   ├── RecipesTab.tsx      The Library: the three segments, each one's action and search, the chip row, Filter with its order and bounds, and the editor and meal sheets
│   │   ├── RecipeList.tsx      The recipes segment: the recipes narrowed by the chips and in the order chosen, the archived recipes
│   │   ├── RecipeRow.tsx       One recipe in the list, a link to its page, with the latest day under the order by it and its star beside the link
│   │   ├── SavedMealsSection.tsx  The saved meals, narrowed by the search, the chips and the filter, each active row with its star, and the archived meals opened in place
│   │   ├── useLibraryFoods.tsx The Foods segment for the page: the food finder's field, the segment's body, its sheets and the food view, and where focus goes
│   │   ├── LibraryFoods.tsx    The Foods segment's body: My foods and Recently scanned, which wait for each other, or the Favourites list, or the finder's results
│   │   ├── RecipePage.tsx      One recipe: its figures with the servings stepper, its lines, method and notes, Log, Duplicate, Archive, Delete, and the latest day it is on
│   │   ├── RecipeFigures.tsx   The figures card: Per serving and Total, with the servings row and its stepper on the page
│   │   ├── RecipeLogSheet.tsx  Servings of a recipe on a day, eaten or planned
│   │   ├── CookSheet.tsx       The batch sheet, Log a batch and Edit batch: a batch with its own lines and servings, and the days its servings are on
│   │   ├── CookIngredients.tsx The batch's lines, each with what the batch did with it
│   │   ├── CookLineSheets.tsx  The two sheets a batch's line opens in: the ingredient picker and the not-counted sheet, with a batch's words
│   │   ├── CookServings.tsx    Servings from this batch: the opening serving, rows of new servings and the other planned servings
│   │   ├── CookBatchEntries.tsx Servings from this batch while a logged batch is edited: each serving's day, servings and state, read-only
│   │   ├── cookDraft.ts        The batch as typed: its lines, its marks and figures from the shared functions, a line reset to the recipe's, a logged batch's lines to edit, what Log and Save send, and whether a stored batch is the one sent
│   │   ├── cookFailure.ts      Which field a refusal of logging or saving a batch belongs under
│   │   ├── useCookSheet.tsx    The one way into the batch sheet, which reads the recipe first when it must, and the batch too for Edit batch, and asks its host again when the read answers
│   │   ├── useCookFocus.ts     Moves focus to a refused field or a new row of the batch sheet once it renders
│   │   ├── useOtherServings.ts The other planned servings of a recipe on a batch's day and the six after, kept while a new set of days is read
│   │   ├── RecipeEditorSheet.tsx  The editor: a new recipe, an edit or a copy, saved whole
│   │   ├── recipeDraft.ts      The editor's draft: its lines, the figures as typed and what a save sends
│   │   ├── IngredientRows.tsx  A recipe's lines, shown or pressed to change, a refused line's message under it, a batch's mark, a changed line's Reset and a left-out line
│   │   ├── IngredientPicker.tsx  The picker stacked on the editor or the batch sheet: the food search, then a food's amount, with Copy as my food for a Fineli or Open Food Facts food
│   │   ├── PickerAmountForm.tsx  The picker's amount view: the amount, its figures, As written and Note
│   │   ├── NotCountedSheet.tsx A line not counted, such as salt
│   │   ├── WrittenFields.tsx   A line's amount as the recipe writes it: a number and a unit
│   │   ├── TagField.tsx        A recipe's tags, typed or tapped
│   │   ├── tags.ts             The one comparison of tags on screen, and the tags a list of recipes uses
│   │   ├── lineAmount.ts       How a line's amount reads
│   │   ├── useRecipeMeta.tsx   "Serves 2 · 25 min" for a recipe's row and page
│   │   ├── useRecipeActions.ts A recipe's favourite and archive
│   │   ├── useRecipeFavourite.ts A recipe's favourite star: what a recipe's marks turn, and what they read again
│   │   └── useRecipeDelete.ts  The one delete of a recipe, which asks first
│   ├── shell/                  AppShell, AppHeader, TabBar, SideRail, NavLinks, OfflineStrip, EmptyTab, tabs.ts
│   ├── targets/                Targets on the web:
│   │   ├── TargetsGate.tsx     The first-run gate: the spinner, the first-run page or the shell inside TodayProvider, and useFirstRun
│   │   ├── TodayProvider.tsx   The app's today: the server's, moved by any newer answer, asked again by the device's clock
│   │   ├── FirstRunTargets.tsx The first-run page: the first targets, or Continue without targets
│   │   ├── TargetsSheet.tsx    A dated targets change: new targets from a picked date, or an edited change under its date, the days they apply to, removal
│   │   ├── TargetRangeFields.tsx  The four target fields, as two ranges with a shared line under each
│   │   ├── NotAdviceNote.tsx   The note that the app gives no nutrition or medical advice
│   │   ├── targetForm.ts       parseTargetFields(): the fields through parseDecimalInput and the shared schema
│   │   └── targetLines.ts      Which days a save or a removal changes, from the list of changes
│   └── ui/                     Card, EmptyState, PageContainer, StableLabel, Reserved, ThemeToggle, the class recipes, the fields and the overlays:
│       ├── styles/             The class recipes, one file per area, all imported as `@/components/ui/styles`:
│       │   ├── index.ts        Re-exports every area file. Recipe files import each other directly, never through it
│       │   ├── base.ts         The focus ring, the touch target and hit area, and the z-index ladder
│       │   ├── buttons.ts      The buttons, the text buttons, Back, links, an icon button beside a field, its corner count and the busy ring
│       │   ├── camera.ts       The scanner's camera view and the marks drawn over its picture
│       │   ├── cards.ts        A panel on a page or in a sheet, its padding and its head
│       │   ├── chips.ts        A choice chip, the chip rows of a sheet and a page, a neutral tag and a chosen tag
│       │   ├── fields.ts       A field, its label, hint and refusal lines, steppers, text areas, selects, `codeBox`, notices and a form's stack
│       │   ├── lists.ts        A list's one line in place of its rows, the Day tab's Entries head and the lines inside a row
│       │   ├── rows.ts         The one form every list of rows takes: the bleed, the row, its main and second controls
│       │   ├── segmented.ts    A segmented control's tray and options
│       │   ├── sheets.ts       The parts of a sheet: backdrop, viewport, popup, handle, header and its status line, body, footer and its actions, and a group's heading and closing line inside a body
│       │   ├── toasts.ts       The toast's viewport, box, line and action
│       │   └── shared.ts       Pieces two area files share, which the index does not export
│       ├── ListEmpty.tsx       Clear search, or Clear search and filters, centred under a Library list that matches nothing
│       ├── ExternalLink.tsx    A link to another site over https, in a new tab, that tells a screen reader so, with a longer name when its words are short
│       ├── RowActionButton.tsx An icon and a word in one outline, in a row of text actions, such as Filter and Fill on the Day tab
│       ├── NativeDateInput.tsx The platform's date field, uncontrolled so iOS's Reset can empty it
│       ├── SelectField.tsx     The one select: a native select in a field's shape, with the app's chevron
│       ├── Checkbox.tsx        The one checkbox: a real input drawn in the tokens, the accent when ticked, with a dash for some
│       ├── DecimalField.tsx    A number field with its unit inside: text with an inputMode, never type=number
│       ├── BottomSheet.tsx     The one sheet and dialog primitive, on Base UI's Drawer
│       ├── closingSheet.ts     A closing sheet swallows presses: every one until its exit ends, then one near the closing press for 500 ms
│       ├── ConfirmDialog.tsx   A BottomSheet that asks before a consequential action, with why it failed above its buttons
│       ├── FormSheet.tsx       A BottomSheet that holds one form: every form sheet is one
│       ├── Reserved.tsx        Text that keeps the room of its longest forms, strings or elements, whatever it shows
│       ├── Toast.tsx           ToastProvider, ToastRegion and useToast: one toast at a time, under the sheets
│       ├── PromptSheetBody.tsx A form sheet's body, which takes focus on a phone so no keyboard rises mid-slide
│       └── FormSheetActions.tsx  Cancel, the submit button and the secondary action's row in a form sheet's footer
├── contexts/
│   ├── AuthContext.tsx         The session: status, user, signIn, signUp, signOut, renewal and its retries, all under one lock
│   ├── ThemeContext.tsx        The theme choice, data-theme and the browser chrome colour
│   └── ProvidersContext.tsx    Whether the guest pages show Google and the reset link
├── hooks/                      useErrorCopy, useOnlineStatus, useRovingChoice, useMediaQuery, useIsMobile, useDebouncedValue, useFoodNameLanguage, useAccountTimeZone, and:
│   ├── useToday.ts             The app's today and the state of the check that keeps it current
│   ├── useDayWord.ts           dayWordOf, a date as Today, Yesterday, Tomorrow or its short date in each caller's words, and useDayWord, the day's name the date bar and the fill sheet show
│   ├── useSentIds.ts           The ids the copy sheet or the fill sheet has sent while open, and the earlier ones a new send leaves out
│   ├── useDocumentTitle.ts     Names the browser's title after what a page shows, such as a recipe
│   ├── useEntryActions.ts      Every write to an entry from the Day tab and the log sheet, its cache update, its toast and its undo
│   ├── entryActions.ts         The types and plain helpers useEntryActions shares, and removeSent and finishBatch, the end a copy and a fill share
│   ├── useAddActions.ts        The adds of useEntryActions: an entry, Save and log, a batch, their toasts (with changes only when the batch differs) and undo
│   ├── useCopyActions.ts       Copying entries, composed into useEntryActions: the send, the removal of superseded ids, its toast and undo
│   ├── useCookActions.ts       Saving a change to a logged batch, composed into useEntryActions: the one request, the cache update and its toast
│   ├── useFillActions.ts       Planning a fill, composed into useEntryActions: the one request, the removal of superseded ids, its toast and undo
│   ├── useKnownOffline.ts      Whether the app knows it is offline: no network, or the server out of reach
│   ├── useCameraApi.ts         Whether the browser can ask for a camera, so the camera button and Scan again show
│   ├── useFailureLine.ts       The line for a failed write, a save or another kind, in a form or on the log sheet's status line, and a save's refusal line for forms that word refusals by code
│   ├── useSubmitGuard.ts       A form's in-flight guard: a submit is refused while the last one's promise is pending
│   ├── useSheetTarget.ts       A kept-mounted sheet's open state: a key no other open in the app holds, the control that opened it and what it opens on
│   ├── useFocusOnceClosed.ts   Moves focus, once a sheet has closed, to a control that stands in for an opener the sheet's change took off the page
│   ├── useRetainedValue.ts     The last non-null value, so an overlay slides out with its content
│   ├── useFormDirty.ts         Whether a form holds unsaved input
│   ├── useListLeftOut.ts       What the list and every fill leave out: the choice in force, its save, and taking on the choice an answer was built under
│   ├── useSettingChoice.ts     An account setting chosen from a few options: saved at once, put back with a line when the save fails
│   ├── useConfirmedDelete.tsx  A confirmation in front of a write that takes a row off the page, and the write
│   ├── useArmedAtRest.ts       A sheet's action, or a container of its controls, takes a press only once the sheet is at rest on a phone
│   ├── useArmedAfterChange.ts  A list takes no press from a press that changes it, or while its next rows are on their way, until its rows for the new key have settled
│   ├── usePressGuard.ts        The one rule for presses that wait, and a guard that holds them for half a second on request or from its mount
│   ├── useEntryPressGuard.ts   A press outside a sheet is refused until it has slid in
│   ├── useMainScrollLock.ts    The counted lock on <main> while an overlay is open
│   ├── useSheetFocusReturn.ts  Where a sheet puts focus back the moment it closes
│   ├── useSheetTabWrap.ts      Keeps Tab and Shift+Tab inside the top-most open sheet
│   ├── useStillUnderFinger.ts  No scroll by code while a finger is on the screen
│   ├── useNativeTapWhileKeyboardDown.ts  While the keyboard is down, a tap on a sheet's text field is the browser's own
│   ├── useAnchoredPanel.ts     Holds a centred panel's top where it opened
│   ├── useHeldSheetHeight.ts   Holds a phone's bottom sheet at the height it opened at
│   ├── useScrolledUnder.ts     Whether <main> is scrolled from its top, so content sits under a header that stays
│   ├── useUntrackedAction.ts   Marking a day untracked, composed into useEntryActions: the one request, the state shown while it is out, and its failure line
│   ├── useScrollHold.ts        Keeps a scrolled container still when its content shrinks
│   └── useKeptQueries.ts       Keeps queries in the cache while no screen shows them, without reading them
├── lib/
│   ├── api.ts                  The axios client: bearer token, one shared renewal on a 401
│   ├── api/                    The calls, one file per area: auth.ts, users.ts, targets.ts, settings.ts, foods.ts, days.ts, entries.ts, log.ts, savedMeals.ts, recipes.ts, cooks.ts, connections.ts, gap.ts, fills.ts
│   ├── mcpConnection.ts        The assistant's server address and the Claude Code and Claude Desktop setup snippets, with mcp-remote pinned
│   ├── barcode.ts              barcodeOf() reads a typed barcode with the shared schema, sameBarcode() from the shared types, and openFoodFactsUrl()
│   ├── newId.ts                A new version 4 UUID, built by hand where the browser has no randomUUID, as over plain http
│   ├── shownDay.ts             The day the Day tab last showed by its address, where the Day link leads back to
│   ├── groceryTicks.ts         Where waiting grocery ticks are stored on the device, and their removal at sign-out
│   ├── pendingIds.ts           A one-press add's id, kept under its item and status until its answer, a day that holds it, or a minute, and held while its failure shows
│   ├── failure.ts              What a failed write says: OfflineError, serverFault(), unconfirmed(), failureLine()
│   ├── errors.ts               getErrorCode, getErrorStatus, AuthRequestError, AnsweredRefusal
│   ├── errorCopy.ts            Which error codes have catalog copy
│   ├── decimalInput.ts         parseDecimalInput(): a typed number with a comma or a point, no sign, no grouping
│   ├── localDate.ts            YYYY-MM-DD dates in UTC, addDays() from packages/types, formatDay() and formatDayShort() in the device's language, formatMomentDay() and formatMomentTime() for a moment in a zone, todayIn() and dayLabel()
│   ├── week.ts                 The Monday to Sunday week: weekOf() from packages/types, stepWeek() and weekDates()
│   ├── targetFormat.ts         formatTarget(): a target's figure, with no digit grouping
│   ├── foodFormat.ts           formatKcal(), formatMacroGrams() and formatGrams() for display, and formatDecimalForField() for a saved value as typed
│   ├── entryFormat.ts          formatCount(): a portion or meal count for display
│   ├── leftOut.ts              Reads what an answer or the account leaves out, as nothing from a server that does not say, and leftOutKey(), the choice as a query key
│   ├── copyList.ts             joinNames(): names joined in a line of copy as British English joins them, "A, B and C"
│   ├── itemKind.ts             What kind an entry, a food or a library item is: recipe, saved meal, own food, Fineli food, Open Food Facts product, unmarked food or estimate
│   ├── deviceTimeZone.ts       Stores the device's time zone on the account once per app start, failures dropped quietly
│   ├── providers.ts            Reads GET /auth/providers on the server
│   ├── queryClient.ts          The query client's defaults
│   ├── queryKeys.ts            Every query key, from one factory
│   ├── appName.ts              The app's name, for the browser's title
│   ├── queryOptions.ts         The options for every read
│   ├── redirect.ts             Resolves a redirect target and keeps it only when it stays on this site
│   ├── sessionMarker.ts        The non-secret flag that says this device has a known session, and its address
│   ├── foodCache.ts            Edits to the cached food reads from a write's own answer
│   ├── mealCache.ts            Edits to the cached saved meal lists and recent items from a meal write's own answer
│   ├── recipeCache.ts          Edits to the cached recipe lists, the recent items and a recipe's page from a recipe write's own answer
│   ├── recipeRead.ts           A recipe as the server holds it, for a form that starts from it: the cached one when fresh, else read first
│   ├── heldRows.ts             keepShownRows(): rows in the order they were shown, each with its latest data
│   ├── favouritesFirst.ts      The favourites first, then the rest, each group in the order given
│   ├── recipeNav.ts            Whether a recipe's page was opened from inside the app, the list's place, with its order and bounds, and the day's place for the way back, kept on the history entry, the row to focus after a delete
│   ├── connectionCache.ts      Edits to the cached connections list from a connection write's own answer
│   ├── revealRefused.ts        Brings a form sheet's first refused field, its label and line where they fit, into view in its body
│   ├── invalidation.ts         What each write makes stale
│   ├── connectionInvalidation.ts  What each write to the connections makes stale, named through invalidation.ts
│   ├── refreshReads.ts         refresh(): cancels the reads in flight under some keys, then reads them again
│   ├── settledWithin.ts        Whether a promise settles within a time, giving up at once while offline
│   ├── forgetDevice.ts         Drops the cached signed-in pages after the account is deleted
│   ├── googleLink.ts           The results a Google link comes back with
│   ├── focus.ts                Whether focus is still inside an overlay, so closing it puts focus back only then
│   ├── focusAfterRemoval.ts    Where focus goes when a row leaves the page
│   ├── sheetTab.ts             A sheet's Tab stops, and where Tab goes from its two ends and from outside it
│   ├── lastInputModality.ts    Which input the reader last used, so a focus put back after a tap paints no ring
│   ├── backend.ts              The backend's URL for server code, which production refuses to guess
│   └── theme/noFlashScript.ts  The pre-paint theme script and its storage key
├── __tests__/
│   ├── setup.ts                Runs before every test file: the real catalog, a query client per render, the pinned locale
│   ├── helpers/locale.ts       Pins the locale tests format with to en-US, and setTestLocale for another
│   ├── helpers/connectionsServer.ts  A fake /connections server behind the real API client, and testConnectionKey() for keys made at run time
│   ├── helpers/reactTree.ts    Whether any component in a rendered tree still holds a string in its props or state
│   ├── helpers/tap.ts          tap(), a tap as a browser sends it, and tapClick(), the click that ends one
│   ├── helpers/kindSlots.ts    expectKindSlots(), the check that every row of a list has one kind line and every marked row one slot of one class
│   ├── sheet.ts                Drives sheets through Base UI's own code: swipes, presses outside, exits, focus
│   └── formSheet.tsx           describeFormSheetContract, the checks every form sheet runs, and stubPhone
├── i18n/request.ts             Pins the catalog's locale to English
├── i18n/copyLocale.ts          The copy's language variety, British English, for joining names
└── global.d.ts                 Types the catalog's keys
```

## The session

No browser JavaScript holds a refresh token. Signing in, signing up, renewing and signing out post to the route handlers under `/api/auth/` on this origin. They relay to the backend with `BFF_SECRET` and the browser's address, keep the refresh token in the `httpOnly` cookie `__refresh_token`, and hand the page the access token and the user. The access token lives in memory in `AuthContext`, never in storage. Every other call goes straight to the backend through `lib/api.ts` with the token as a bearer. How the relay, the guard and Google sign-in work is in [the authentication feature doc](../../docs/features/authentication.md#the-browser-session-through-the-web-server).

Rules that bind every change:

- A new route handler that accepts a POST runs `requireSameOrigin` from `_guard.ts` first. `allHandlersGuarded.test.ts` finds every handler and fails otherwise.
- A GET handler cannot run that guard, because a link from another site can start one. The same test lists every GET handler with what it changes, and fails on a new one until it is listed.
- A response body never carries the refresh token.
- No signed-in page puts user data in server-rendered HTML. Signed-in pages render on the device behind `AuthGuard`, which is what makes caching pages in the service worker safe.
- `BACKEND_URL` and `BFF_SECRET` are server only and never prefixed `NEXT_PUBLIC_`.

## UI copy

Every string the app renders is an entry in `messages/en.json`, read with `useTranslations` from `next-intl`. A literal in JSX, an `aria-label`, a placeholder or a title is a lint error. Keys are typed, so a misspelled key fails `tsc`. The names of the person's lists and the buttons that start an item in one, such as "My meals" and "New food", are in the `lists` namespace, which the Library, the log sheet and the ingredient picker share.

The lint rule has two blind spots, which review catches instead: a template literal rendered in JSX, such as ``{`Signed in as ${email}`}``, and a string held in a `const` and rendered through it. Neither passes review.

An error from the API or a route handler is shown by its `code`, through `errors.<code>` in the catalog, with `useErrorCopy()`. The server's own `message` is never shown. A code with no line is listed in `CODES_WITHOUT_COPY` in `lib/errorCopy.ts` with its reason.

The catalog tests check that the catalog works: no empty entry, no code word such as "token" on screen, no plural that fails to render, no key no code can reach, and a line for every error code.

## Styling

Style only through the tokens in `src/app/globals.css` and the recipes in `src/components/ui/styles/`, one file per area. A view imports a recipe from `@/components/ui/styles`. A recipe file that builds on another's imports that sibling file, never the index, so the folder has no import cycle. Tailwind's own palette is switched off, and a raw palette class is a lint error. [The colour reference](../../docs/app/colors.md) says what each token is for. Light and dark both have to look right. The four macro hues are drawn by `MacroDot` and `Gauge` only, and a test fails when any other file names one. The safe-area insets are read in `globals.css` only, as `--safe-top`, `--safe-right`, `--safe-bottom` and `--safe-left`. A page's side gutter is `--page-pad-left` and `--page-pad-right`, which `PageContainer` pads by and a page's chip row (`pageChipRow`) bleeds through.

## Rows

Every list of rows takes one form, so a divider runs to the screen's edge, or to a sheet's or card's edge, and a press washes the whole row. The recipes are in `src/components/ui/styles/rows.ts`. [The row primitives](../../docs/app/shell.md#the-row-primitives) name each one and say how they fit together.

A row with a main button and a second control at its end:

```tsx
<ul className={`${rowList} border-t border-rule`}>
  <li className={`${listRow} border-b border-rule`}>
    <button data-row-main="" className={`${rowMain} ${rowMainEdges(true)} flex min-h-14 flex-1 items-center`}>
      {name}
    </button>
    <button {...rowControlProps(`${rowEdgeEnd} flex pl-2`)} aria-label={label}>
      <span className={`${rowControlShape} rounded-pill bg-surface-raised`}>+</span>
    </button>
  </li>
</ul>
```

The rules that bind you:

- `rowList` goes on the outermost list only. A list nested in it takes nothing.
- A second control spreads `rowControlProps`, so its attribute and its class come together. Its press, its focus and any busy ring draw on the shape inside it: `rowControlShape` for a round icon control, `rowControlButtonShape` for an outlined text button. Its send never marks the main control busy.
- The `<li>` has no gap. The second control pads its own side towards the main control, so every point of the row presses one of the two.
- `data-row-main` is a marker tests find the main control by. No style reads it.
- A row that stands for an entry or an item of the library starts its amount line with `KindLine` from `src/components/items/KindMark.tsx`, and puts `KindWord` after its name for a screen reader. A food row takes its kind from `sourceKind` in `src/lib/itemKind.ts`, so a food row has a glyph for its source, and a food from a source the build does not know has none. An entry and a library suggestion take theirs from `entryKind` and `suggestionKind`, where a catalogue food is the kind `food`, which has no glyph and draws no slot, so its line starts where its name does. [What kind a row is](../../docs/app/shell.md#what-kind-a-row-is) says what each mark means, and [a food's source mark](../../docs/features/foods.md#a-foods-source-mark) which source gets which.
- A recipe's or a saved meal's row draws its figures with `PerOneFiguresLine` from `src/components/figures/`, the figures of one serving or one meal. It never draws a figures line of its own. [What kind a row is](../../docs/app/shell.md#what-kind-a-row-is) says how the line gives way where it is narrow.
- Words in a row's line that must not split, such as "· 110 g" in a food's "Last" line (`log/lastLine.tsx`) or "per 100 g" on a food row, go in a rich-text tag that renders a `whitespace-nowrap` span.
- Never put a background on a row or on its main control. The wash is `--row-wash`.

## Sheets and dialogs

Every overlay is `BottomSheet`, `ConfirmDialog` or `FormSheet` from `src/components/ui/`, never a hand-built one. Below `md` it is a bottom sheet with a drag handle, and from `md` a centred dialog. [The sheet primitives](../../docs/app/shell.md#the-sheet-primitives) state every convention they keep, and `docs/design/mobile-ui-lessons.md` says why.

To add a form sheet, such as the estimate sheet:

1. Write it as a `FormSheet`. Pass `dirty` from `useFormDirty`, `submitting`, `onSubmit` and `formError`, a `FormFailure` that holds the line and the error behind it, and render the fields from its render prop, giving the first field the `autoFocus` it hands you. `FormSheet` does the rest: dismissal only while clean and idle, the keyboard, the body that takes focus on a phone, the footer and the in-flight guard.
2. Put other `BottomSheet` options in `sheet`, and a secondary action in `footerStart`, with `tone: "neutral"` to draw it in ink rather than the accent. It takes one of two forms:
   - `{ label, onPress }` for an action that opens something, such as a delete that asks first. `onPress` gets the button, for a confirmation to return focus to.
   - `{ label, busy, submit }` for a second submit of the same form, such as "Save meal" beside "Save and log". `onSubmit` receives `submit` as its mode. Save and Enter call it with no mode.

   A form with no text field above it can hold its second submit in the body instead: a `<button type="submit" data-submit-mode="…">`, such as the fill sheet's **Different proposal**. `onSubmit` receives the mode, through the same guard, and the footer's submit stays at rest while it runs, so the body's button shows its own busy label. The mode is read on the press and cleared after it, so a press cancelled on its way submits nothing in that mode.

3. In the caller, keep it mounted with `useSheetTarget`: render it while `shown` is set, with `key={shown.key}`, `open={isOpen}` and `returnFocusTo={shown.opener}`. A sheet that opens on something takes it as `useSheetTarget<T>()`, `open(opener, value)` and `shown.value`.
4. Pass `held` while the sheet's writes must wait, such as while `useToday()` reports `holding`. Save and the secondary action then ignore a press, and Cancel and every dismissal stay free.
5. Run `describeFormSheetContract` from `src/__tests__/formSheet.tsx` in its test. A sheet with no field that raises the keyboard, such as one of a date and boxes, passes `keyboardField: null`, and the contract then checks that it holds none.

A refusal that belongs to no field goes in `formError`, as `{ line, cause }`: the line from `useFailureLine`, and the error the write threw, or null for a line the sheet decided itself. `FormSheet` shows it in the pinned footer above the buttons. On a phone the footer keeps no room for it: it grows upward when a refusal shows, with the buttons where they were, and the field that holds focus comes back into view if the taller footer covers it. From `md` the footer keeps two lines of room for it, because the dialog grows downward and would move the buttons. A failure that arrives while the app knows it is offline, and that the connection explains, shows "You are offline. Changes need a connection." whatever the line says, so a sheet never words that case itself. A refusal the server answered keeps its own line. A save the server answered with a fault of its own, a status of 500 and up, says "Could not save. Try again.": pass `"save"` to `useFailureLine`, or `"other"` for a write that saves nothing, such as a delete or a copy, which keeps saying it could not confirm. After a refused submit `FormSheet` scrolls the first refused field, its line included, into view: describe each field by its line (`aria-describedby`), as `Field` and `DecimalField` do, and it finds the block. A secondary action nobody needs while typing, such as Remove entry, passes `yieldsToKeyboard`, so its row gives its room to the keyboard. A second submit never does.

Lay a form's fields out with the recipes in `src/components/ui/styles/fields.ts`: the form is a `formStack`, 8 pixels between fields, and a section's heading or a closing note takes `sectionStart`, 16 pixels from what is above it. Every field that can be refused keeps one line of room under it (`lineRoom`). A control that cannot be refused, such as a segmented control, keeps none and takes `linelessBlock`, 16 pixels to the block under it. A page's form uses the same recipes, with `FormError` between the last field and the submit button: no room on a phone, two lines from `md`, as in a sheet's footer (`refusalLine`). A form sheet's last field's line is the room above the footer: the body adds only 4 pixels under it (`form-ends-in-line` in `globals.css`). Write each line under a field to fit one line at 320 pixels wide, about 40 characters. A form sheet is as tall as its form and holds that height once open, so do not pass `size="tall"` for a form. The recipe editor is the one form passed `size="tall"`: its ingredients grow while it is open and the ingredient picker stacks on it, so its top edge holds at every length.

A confirmation is a `ConfirmDialog`. One in front of a write that takes a row off the page goes through `useConfirmedDelete`, which renders the dialog and moves focus once the row is gone.

## Toasts

A short outcome on the page, such as "Removed Rahka." with Undo, is a toast from `src/components/ui/Toast.tsx`. `AppShell` mounts its one region, so a screen only calls `useToast().show({ message, action })`. The action's `onPress` receives `{ fromKeyboard }`, so it can move focus where its result shows after a keyboard press. Only one toast shows at a time, and it sits under every sheet: a sheet shows its own outcomes inside itself. A page whose last rows hold actions passes `clearToast="full"` to `PageContainer`, so a toast never covers them. A page whose last line is not an action, such as a recipe's page with its date line, passes `clearToast="half"`. [The toast primitive](../../docs/app/shell.md#the-toast-primitive) states its rules.

## Numbers and dates

A number a person types is a `DecimalField`, a text field with an `inputMode`, never `type="number"`, which refuses the comma a Finnish keypad types. Use `inputMode="numeric"` for whole numbers and `"decimal"` where a decimal is likely. A number field never has a placeholder. `layout="beside"` puts the label on the left of a 9rem field, one row each, for a column of short figures such as a label's values per 100 g. A beside field whose unit can be a word is 11rem. A field whose unit changes, such as grams or portions, passes its longest unit as `widestUnit`, so its width holds as the unit changes. The line under it keeps one line of room. The field keeps room at its end for its unit: 1.75rem for one letter such as "g", 3rem for a short unit such as "kcal", and 5.5rem for a word such as "portions" or "meals".

Parse what it holds with `parseDecimalInput(raw, { maxDecimals })` from `src/lib/decimalInput.ts`. It answers `empty`, `invalid`, `group` or a `number`:

- It accepts digits with one comma or one point as the decimal separator, whatever the device's language. "9,8" and "9.8" are both 9.8.
- It refuses a sign, grouping and more decimals than `maxDecimals`, and never rounds. Trailing zeros in a fraction of one or two digits count for nothing, so "120.50" fits one decimal.
- A number that may be one thousands group, such as "2,000" or "1.500", comes back as `group` in every field, also one that allows three decimals. Leading zeros are dropped first, so "012,345" is a group too. So a value from 1 to 999 cannot carry a third decimal when typed. A form shows `group` with the line `common.digitGroup`, so the reader learns what to type instead. A count of portions, meals or servings is the exception: it is at most 100, so `parseCount` in `components/entries/amount.ts` refuses a `group` with the count's own range line.

Show a figure without digit grouping and in Latin digits, as `formatTarget` in `src/lib/targetFormat.ts` does, so what shows can be typed back. Join a figure to its unit with a no-break space in the catalog, as in `"{value}\u00a0g"`, so a narrow line never parts them.

A choice from a short fixed list is a `SelectField`, the platform's own select.

A date is a `NativeDateInput`, the platform's own picker. It keeps one line under it for the form's error, passed in `error`, or a note about the date chosen, passed in `hint`. A date from the API is a `YYYY-MM-DD` string: move it with `addDays` and show it with `formatDay` from `src/lib/localDate.ts`. "Today" comes from the server's answer, never from this device's clock. The device's clock only decides when to ask again. Read it with `useToday()`.

[The sheet primitives](../../docs/app/shell.md#the-sheet-primitives) hold the conventions every form keeps, among them the room a line under a field reserves so an error moves nothing.

A write sends at once or not at all. While the app knows it is offline (`useKnownOffline`), a write refuses to send and its sheet or toast says it needs a connection, because a write queued for later would be lost if the app closed first. A grocery tick is the one exception. It is kept in the device's storage before it is sent, so a closed app loses nothing where the device can store it, and `TickOutboxProvider` sends it once the browser is back online or the app next opens online. `useTick` names the exception in its header.

After a write, refresh what it made stale through a function in `src/lib/invalidation.ts`. Each one cancels the reads still on their way before it reads again, so an answer from before the write never lands after it. A food write first puts its own answer into every cached food read, through `src/lib/foodCache.ts`, and a saved meal write into the meal lists and the recent items, through `src/lib/mealCache.ts`, so a list not on screen comes back with the new state before its read lands.

## Commands

| Command                                       | What it does                                                         |
| --------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm --filter @hovimestari/web dev`          | The development server on port 3000, on Turbopack. No service worker |
| `pnpm --filter @hovimestari/web build`        | A production build into `.next`                                      |
| `pnpm --filter @hovimestari/web build:verify` | The same build into `.next-build`, safe to run beside a dev server   |
| `pnpm --filter @hovimestari/web start`        | Serves the production build on port 3000                             |
| `pnpm --filter @hovimestari/web typecheck`    | Generates the route types, then runs `tsc`                           |
| `pnpm --filter @hovimestari/web lint`         | ESLint, with the copy and palette rules                              |
| `pnpm --filter @hovimestari/web test`         | Jest                                                                 |

`pnpm env:init` at the repository root writes `.env.local` from `.env.example`, with the same `BFF_SECRET` the backend's `.env` gets. The backend must be running for sign-in to work. [The local development runbook](../../docs/setup/local-development.md) has the full setup.

### Running a production build locally

Service worker and install checks need a production build. In production the relay sends only the `x-real-ip` header Vercel sets, so on your own machine start the build with `LOCAL_PRODUCTION_RELAY=1`, which lets it fall back to the loopback address. Vercel ignores the flag.

Never set `LOCAL_PRODUCTION_RELAY` on a deployed host. On a host other than Vercel it would key every sign-in on one address, so one person's failed attempts would lock out everyone.

```bash
pnpm --filter @hovimestari/web build
LOCAL_PRODUCTION_RELAY=1 pnpm --filter @hovimestari/web start
```

The production cookie is `Secure`. Browsers accept it on `http://localhost`, and on no other plain-HTTP host.

Turborepo decides a build is cached from the files git tracks, and `.env*.local` files are ignored by git. After changing `NEXT_PUBLIC_API_URL` in one, build with `pnpm --filter @hovimestari/web exec next build`, which never replays a cached build.

### Deploying on Vercel

The Vercel project's root directory is `apps/web`. `vercel.json` sets what the build needs, so the project's own build settings stay at their defaults:

- `buildCommand` is `turbo run build`. Run from `apps/web`, Turborepo builds `@hovimestari/types` first and then the app.
- `regions` is `["fra1"]`, Frankfurt, so the route handlers that relay sign-in run near the backend.
- `git.deploymentEnabled` deploys `master` and no other branch. A push to a feature branch creates no deployment, so it uses none of the plan's deployments for the day.

`engines.node` in this workspace's `package.json` is `22.x`, which Vercel reads as the newest Node 22. The root `package.json` says `>=22`, which Vercel would read as its newest major. Vercel's documentation does not say which of the two it reads when the root directory is a workspace, so check that the build log names Node 22.

## Tests

Tests live in `__tests__/` next to the source. Jest 29 through `next/jest`, with React Testing Library.

- A test of the Connected AI section talks to `fakeConnectionsServer()`, which stands behind the real API client and remembers what it was sent. Keys come from `testConnectionKey()` at run time, never as literals, because a secret scan reads every committed file. The fake server also holds each connection's record and pages it as the route does: a cursor names the last change a page showed, and one it never issued, or whose change has left the record, is refused. It records each request's query parameters, so a test can check the cursor a read sent.
- Component tests mock `next/navigation` and `useAuth`. `src/__tests__/helpers/auth.ts` has `fakeAuth(status)` and `testPassword()`, which makes a password at run time, so no test holds a literal one.
- Every `render` and `renderHook` gets the real catalog and its own query client from `src/__tests__/setup.ts`. Never mock `next-intl`.
- Every test formats figures and dates in `en-US`, whatever the machine's locale. The app formats in the device's language, which under jest would be the machine's. `src/__tests__/helpers/locale.ts` pins it, and `setTestLocale("fi-FI")` shows a screen as a device in another language would, for that test only.
- The default environment is jsdom plus Node's `Response`, `Request` and `Headers`. `fetch` is not provided, so a test that reaches the network stubs it.
- The environment runs jsdom 26, set by the `jest-environment-jsdom>jsdom` override in the root `package.json`. `jest-environment-jsdom` 29 asks for jsdom 20 itself, so only the override sets 26. `jest-environment-jsdom` 30 asks for jsdom 26 and needs Jest 30, so the move to Jest 30 removes the override. jsdom 26's `getComputedStyle` keeps each answer until the page changes. Every `*ByRole` query reads it for each element it looks at, so under jsdom 20 a sheet's suite takes about one and a half times as long, and a tab with many rows about four times.
- `window.location` cannot be replaced or spied on, as in a browser. A test sets the page's address with `window.history.replaceState`. Code that leaves the app calls a module function, such as `leaveForGoogle` in `src/lib/googleLink.ts`, and the test mocks that function.
- A rule that lives in a hook is shown on plain data through `renderHook`. A test through a whole tab keeps to what only the tab can show, such as which entries it hands the hook, on as few rows as show it.
- Route handler suites start with `/** @jest-environment node */` and build requests with `browserRequest()` from `src/app/api/auth/__tests__/support.ts`.
- `src/app/__tests__/safeAreas.test.ts` fails when a file other than `globals.css` reads the safe-area insets.
- `components/day/__tests__/harness.tsx` renders the Day tab with its providers and reads its rows and toasts. It runs against `fakeDays.ts`, a fake of the entry and saved meal routes that keeps the server's rules that show on screen. It holds the recipes a test puts in its `recipes`, so a recipe entry can be added, and answers `GET /recipes` from its `recipeSummaries`. `fakeLibrary.ts` lists its library as the server's candidates and counts uses in the server's window. `fakeServe.ts` routes the mocked API calls to the fake, the list's left-out choice among them. `fakeFills.ts` answers the fill's routes against it through the functions the server answers with, all or none as the server does, and `fillHarness.ts` builds the fill suites' world and reads the fill sheet. `components/log/__tests__/logHarness.tsx` builds the log sheet's worlds: `logWorld()`, and `recipeLogWorld()` with two recipes, one of them a recent item.
- `components/recipes/__tests__/recipeServer.ts` is a fake of the recipe routes that keeps the rules a screen can see: a create applied once, an edit that keeps the id of an identical line, and a refused line named by its index. `recipeFixtures.ts` builds recipes whose figures come from `recipeBasis` and `entryFigures`, never typed by hand. `cookServer.ts` is a fake of `POST /cooks` over the fake days and recipe servers, which answers a second request under one id as a replay, and of `PUT /cooks/:id`, which changes every entry from that batch and none of another. It computes a batch's figures and what it changed with the shared functions too, so a suite's "the figures equal the server's" compares the sheet's reading of its lines with the request it sends. A browser walk against the real backend is what shows the two agree.
- A tap on a guarded surface is `tap(el)` from `src/__tests__/helpers/tap.ts`: a pointerdown, a pointerup and a click with `detail` 1. A bare `fireEvent.click` has `detail` 0, which the press guards read as Enter or a screen reader, so it walks the keyboard's path and not a tap's.
- `src/__tests__/sheet.ts` drives sheets through Base UI's own code: `swipeSheetDown`, `pressOutsideSheet`, `holdSheetExits`, `controlSheetAnimations`, `confirmArmed`, `guardArmed`, `trackFocus`. `formSheet.tsx` has `describeFormSheetContract` and `stubPhone`.
- Some lines are always in the document, empty until there is something to say. The refusal line of a `ConfirmDialog` or a `FormSheet` is one, and so is the status line of the sign-in methods. A test waits for the line's text, as in `await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent(line))`. `findByRole("alert")` finds the empty line at once, so the text read after it races the answer.
- `components/groceries/__tests__/groceriesTabHarness.tsx` renders the Groceries tab with the real tick outbox and toasts, and reads its rows. `tickOutboxHarness.tsx` is the screen the outbox suites drive: rows through `useTick`, the list's read, and helpers that read what was sent and stored. `groceryFixtures.ts` builds lists with the server's own `buildGroceryList` from a plan described in words, never by hand. `groceryServer.ts` is a faked server for the suites that change the list: it keeps marks, items, choices and batches, answers each write with the list built from them, and refuses as the real server does. Its header names what it leaves out.
- The barcode decoder is tested on real barcodes: `components/foods/scanner/__tests__/decoder.test.ts` runs in Node, draws each image with `zxing-wasm/writer` at test time and passes the wasm's bytes as `wasmBinary`. `decoderRetry.test.ts` retries a failed load with the real library. Every other scanner suite stubs the camera, the video, the canvas, the picture's layout and the decoder with `components/foods/__tests__/scannerFakes.ts`, because jsdom has none of them.
- Layout, motion and the service worker are checked in a real browser against a production build. Unit tests do not show them. The scanner runs in Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, and `--use-file-for-fake-video-capture=<file>.y4m` plays a barcode to it. Make the `.y4m` from a barcode image with `ffmpeg -loop 1 -i code.png -t 5 -pix_fmt yuv420p code.y4m`, outside the repository.
