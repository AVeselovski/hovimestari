# Grocery list

The grocery list is one list over the days a person picks. It gathers the recipes planned on those days, buys each in whole batches, and merges their ingredients by food into lines sorted by aisle. Each line links to the store's own search. Ticks live on the server, so every device reads them, and a tick holds until the plan needs more. A person adds items of their own, renames a line, gives it their own amount, moves it to another aisle, leaves a line off their lists for good and clears the list. The lines still to buy copy as plain text, aisle by aisle, to paste into a message or a store's own list.

The list's lines are worked out from the plan on every read, and what the person did is kept beside them. So a recipe planned, eaten or moved shows on the list at once. The server keeps the list and answers it through the API. The [Groceries](../app/groceries.md) tab shows it, and a connected assistant reads and changes it too.

## In detail

### The list and its days

A person has one list at a time. It covers up to 14 days in a row, the first and the last included. With no list, the days suggested are today and the six days after it.

Moving the days keeps the list when the new days share at least one day with the old ones. Every tick, batch count, item and change stays, and each is judged again against the new days. Days that share none start a new list, and the old one goes with everything on it. Clear deletes the list with its ticks, counts, changes and items. Aisle moves and lines left off belong to the person, not to one list, so Clear keeps them.

Two devices may write one list at once. Each write names the list it saw. A write to a list cleared or replaced meanwhile is refused with `grocery_list_changed`. Clear of a list another device replaced changes nothing, and the screen then says the list changed.

### What the list is built from

The list counts recipes planned on its days: planned entries of a recipe that no logged batch feeds. An eaten entry, an entry a logged batch feeds, a food, a saved meal and an estimate are left out. Their ingredients are already in the kitchen, or they have none. A recipe that is archived or deleted still counts while it is planned. 1.5 servings count as 1.5.

Logging a batch that feeds planned entries takes those entries off the list.

### Whole batches

A recipe is bought in whole batches. The list starts from the fewest batches that cover the servings planned on its days. Chili con carne for 4, planned 2, 2 and 1.5 servings, is 2 batches, buying for 8. Its 300 g of onion reads 600 g.

A person can set the count from 0 to 100, for guests or for a pot already in the freezer. A recipe at 0 batches adds nothing, and a food only it needs leaves the list. The count a person sets holds until the plan needs more servings than they saw, or plans the recipe on a day of the list outside the days they saw. Eating, removing or moving servings within those days never undoes it. When the plan needs more, the list goes back to the plan's own count and says what the person set before, when that differs from the plan's count. Setting the count back to the plan's own makes the recipe follow the plan again.

On the screen, a count pressed while another is on its way waits for it. A waiting count is never sent when another device replaces the list meanwhile, because it was set against what the list before showed.

### Lines and amounts

Every ingredient that points at a food adds to that food's line. An ingredient not counted, such as salt, adds to a line of its name, with case and spaces folded, so "Salt" and "salt" are one line. Such a line is in Pantry and shows the first spelling.

Each ingredient adds its shopping amount, times the batches:

- the amount written in words, when its unit is not grams or kilograms,
- else a count of a portion, in that portion,
- else its grams.

A written "400 g" gives way to a portion count or the ingredient's grams, which are its true amount. An ingredient not counted adds its written amount, whatever the unit, and nothing when it has none. Amounts add within one unit, and different units sit side by side. Fineli's decilitre, tablespoon and teaspoon join a written decilitre, tablespoon and teaspoon. Olive oil as 15 g and 13.5 g written "1 tbsp" reads "15 g + 1 tbsp · 28.5 g in all". A food line adds the grams in all when any of its units is not grams.

| Unit                                       | Shown as                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| grams                                      | up to one decimal under 1000 g, "28.5 g", then kilograms, "2.05 kg"     |
| millilitres, decilitres, litres            | ml under 100 ml, dl to 999 ml, "3.5 dl", then litres                    |
| tablespoon, teaspoon, pinch, handful       | up to two decimals, "1.5 tbsp"                                          |
| piece, clove, slice, can, pack, jar, bunch | a whole number, rounded up after adding, so 0.5 can and 1 can, "2 cans" |
| a Fineli portion                           | its count, pieces rounded up, "6 × Medium piece"                        |
| a portion of the person's own              | its count rounded up, "3 × One tub"                                     |

A line reads in the person's food-name language, English falling back to Finnish. A person may give a line a name of their own, which the line then reads and searches by. They may also give it an amount in their own words, which shows beside what the plan needs. Lines sort by the name shown, in Finnish order, so å, ä and ö come after z.

A person adds items of their own, up to 100 on a list. Each has a name, an aisle and, when the person gives one, an amount in their own words.

### Aisles

The aisles come in a shop's walking order: Fruit and vegetables, Bread, Meat and fish, Dairy and eggs, Frozen, Pantry, Drinks and Other. An aisle with no line is not shown.

A line's aisle is, first that applies:

1. the aisle the person moved it to,
2. for a Fineli food, the aisle its Fineli classes give,
3. Pantry, for an ingredient not counted,
4. Other.

A person's own food and a scanned product are in Other until the person moves them. A move is kept for that food or name on every later list.

Fineli gives each food an ingredient class, such as onions, and a use class, such as rye bread. A food takes its aisle from its ingredient class, and a dish from its use class. A frozen food is in Frozen. Dried, canned, salted or soured fruit and vegetables are in Pantry. Peas and beans are in Fruit and vegetables raw and in Pantry otherwise.

| Aisle                | Ingredient classes                                                                                                                                                                                                                  | Use classes, for a dish                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Fruit and vegetables | APPLE, CITRUS, FRUITOTH, BERRY, VEGLEAF, VEGFRU, CABBAGE, VEGONI, ROOT, MUSHRO, POTATO                                                                                                                                              | POTACOOK, VEGPOT, VEGFRESH, FRUFRESH, BERFRESH                                                                                 |
| Bread                | BRHARD                                                                                                                                                                                                                              | BAKSALT, BAKSWEET, BRMIX, BRRYE, BRWHITE, BUN, CERPR, PIZZA, SANDWICH                                                          |
| Meat and fish        | FISH, FISHPROD, SHELLFIS, BEEF, PORK, LAMM, POULTRY, SAUSAGE, MEATPROD, GAME, OFFAL                                                                                                                                                 | MSTEAK, POULTDI, MINCMED, SAUSAGE, OFFALDI, FISH, FISHPROD                                                                     |
| Dairy and eggs       | MILK, SMILK, CHEESE, CREAM, MILKOTH, BUTTMIX, FATVEG, FATLVEG, EGG, EGGOTH, SOYAPROD                                                                                                                                                | CHEESHAR, CHEESOFT, MILKFF, MILKHF, MILKLF, MILKPUDD, FATPROD, FATSAUCE, EGGMIX                                                |
| Frozen               | ICECREAM                                                                                                                                                                                                                            | ICECREAM                                                                                                                       |
| Pantry               | FRUITCAN, VEGCANN, PEABEAN, NUTSEED, POTAPROD, WHEAT, RYE, OATBAR, PASTA, RICE, CEROTH, BISCUIT, STARCH, OIL, FATHARD, FATOTH, FATANIM, SUGARSYR, SWEET, CHOCOLAT, SUGAROTH, HERB, FLAVSEED, FLAVSAUC, SALT, SWEAGE, INGRMIS, SNACK | BISCUIT, CERBRKF, PASTAADD, RICEADD, PORR, JAM, SPISAUCE, SNACK, DRESSING, SUGADD, SWEET, MEATSOUP, VEGSOUP, FISHSOUP, VEGCANN |
| Drinks               | JUICE, FBDRINK, COFFEE, TEA, WATER, SDRINK, BEER, WINE, SPIRIT, ALCOTH                                                                                                                                                              | DRJUICE, FRUBJUIC, VEGJUICE, ALCOTH                                                                                            |
| Other                | every other class, and a food without one                                                                                                                                                                                           |                                                                                                                                |

A person can leave a line off their lists, such as tap water. It leaves every aisle and is listed under Left off at the end, from where it can be put back. Leaving a line off forgets its aisle move, and putting it back gives it its own aisle again. Items of the person's own cannot be left off. They are removed instead.

### Ticks

A person ticks a line as it goes in the basket. Every device reads the same ticks.

**When the app cannot know whether what was bought is still there, it asks again.** A tick remembers what the line asked of each recipe and the list's days at that moment. It holds until the plan needs more:

- A recipe new to the line asks its full amount. Onion ticked when Chili asked 300 g, and Lohikeitto now adding 150 g, reads "150 g more · 450 g in all" and is not ticked.
- A recipe that grew asks its growth. A drop is never set against it, and a drop in one recipe never hides a rise in another.
- A recipe planned on a day the tick did not cover asks those servings as their own whole batches. The same dish planned again next week is bought again.
- A whole unit bought for a part, such as a can for 0.5 can, covers the growth on the days seen of the recipes already seen, up to the whole can. It never covers a recipe new to the line or servings on a day the tick did not cover, which may need the opened half at home or a can of their own.
- A line with no amounts, such as salt with no words or an item, has nothing to need more of, so its tick always holds.

When the plan shrinks back, the tick holds again. Grams in all are shown and never tested: a recipe edit that changes a clove's weight buys no more cloves. Raising a batch count after a tick asks for the new batch.

Removing a line follows the same rule. The line leaves the list while the plan asks no more of it, and comes back unticked when the plan needs more, saying how much more. Removing an item of the person's own deletes it, and adding it again brings it back. Removing a line that is already removed keeps the removal it has, while the line stays off the list. A removal that lapsed is replaced by the new one. A line left off is not among the list's lines, so there is nothing to remove, and putting it back brings it back.

Ticking a line that shows ticked keeps the tick it has. A tick that lapsed is replaced by the new one. Ticking a removed line brings it back, ticked.

A tick or a removal is kept for a line the plan does not hold at that moment. When the line comes back, it is judged by what that tick saw. A list holds at most 500 ticks, removals and changes.

### Ticks on a device

A tick shows the moment it is pressed, and the device sends it to the server on its own. Shopping often happens where the signal is weak, so a tick never waits on the connection to show.

- The device keeps each press in its own storage until the server answers. A press made offline waits, and the device sends it when the browser is back online. A closed app loses nothing: the next open sends what waits.
- Each line keeps only its latest press. A press that a later one replaced before it went out is never sent, so pressing a line ten times while offline sends one tick. Presses on one line go out in the order pressed.
- The last press to reach the server wins. A phone that ticked a line offline ticks it again when it reconnects, even if another device unticked it meanwhile.
- A tick is held back while the device is offline, and after a send failed while it waits to be tried again. A held-back tick shows as waiting, and the list counts such ticks, such as "2 ticks not saved yet.". A new press on a held-back line stays held back until the server answers it, and it does not wait out the earlier press's pause. A tick that goes straight through never shows as waiting.
- A tick that gets no answer, or that meets a server failure, is tried again without end, a little less often each time, up to once a minute. A tick sent while the session renews is tried again too. When the browser is back online, a tick waiting to be tried again goes at once. While the browser reads as offline, such a tick is still tried once a minute, in case the device missed the browser's return.
- A tick the server refuses is dropped, the list is read again, and a toast names the line: "Could not save the tick on Sipuli.".
- A tick for a list that was cleared or replaced meanwhile is dropped with every other tick for that list, the list is read again, and a toast counts them: "The list changed, so 2 ticks were not saved.".
- A device that cannot store anything, such as a private window, or whose storage is full, keeps the ticks while the app is open, and the count reads "2 ticks not saved. Keep the app open.". A press stored before storage filled leaves storage once the server answers it, or once a later press on its line replaces it, so a later open never sends it again.
- A read of the list that lands while ticks wait shows those ticks as pressed.
- A tick pressed in another tab of the app on the same device shows in this tab too, and that tab sends it. Once that tab has the server's answer, this tab reads the list again and shows what the server holds. While the device is offline, that read waits for the connection.
- Ticks are kept per person on the device. Signing out removes them, and another person signing in on the device never sends them.
- A line that the person removes or leaves off drops this device's tick on it still waiting, with no toast, so the tick never brings the line back. A tick already on its way lands first, and the removal follows it. When the removal or the leave off fails, the line stays and its tick is sent again. Clear drops every waiting tick of the list once the clear has landed. A clear that fails keeps them.

### Undo

Removing a line and leaving a line off each offer Undo, which puts the line back as it showed.

- A removed line not ticked has its removal taken back. A line that asked for more comes back asking for its whole amount, because the removal replaced what its tick saw.
- A removed line that showed ticked is ticked again, which brings it back ticked.
- A removed item is added again under its own id, with its name, amount and aisle. A ticked item is then ticked again.
- A line left off is put back in the aisle it showed. A name or an amount changed in the same save goes back to what the line had. A tick still waiting on the device goes again.

An Undo that may not have reached the server, offline or with no answer, says "Could not undo." with Try again. Sending it again is safe: an item added again under its id is a replay, and every other Undo is a set. An Undo the server refuses says why, and the list is read again.

### The list and an assistant

A connected assistant reads the list as the API answers it, and makes every change a person makes: it sets the days, sets a batch count, ticks and unticks lines, adds an item, changes a line, removes lines and clears the list. [What an assistant can change](connected-ai.md#what-an-assistant-can-change) names the tools. Each change names the list the assistant read, so a change to a list cleared or replaced meanwhile is refused, and the assistant reads the list again. Clearing is the exception. Clearing a list that is already gone changes nothing, and the answer shows the list there is now.

A tick, a removal and a batch count send back what the assistant read, as the screen does. So the tick holds against the plan the person was shown, and asks again when the plan needs more.

Each change the assistant makes is recorded and reads in Settings under [Activity](../app/settings.md#activity). A change counts by what the list shows of each line it names: where the line sits, whether it is ticked, and how much more it asks for. A change that leaves all of that as it was records nothing: a tick on a line already ticked, a removal of a line already removed, a count already in use, or the days the list already has. The record follows what the list shows, not what is kept behind it. So a tick or a removal on a key the list does not show at all records nothing, though it is kept for when the line comes back.

A tick or a removal sent with what the assistant read, after the plan has grown past it, lapses at once. The line then stays on the list unticked, asking for more. When that changes what the list shows of the line, it is recorded as the tick or the removal it was.

### Store links

Each line links to the store's own search for the line. The store is a setting of the account: S-kaupat, the default, or no store, which gives no links. The API reads and changes it.

The search words are the person's own name for the line when it has one. For a Fineli food they come from its Finnish name, as the shop searches in Finnish: a leading "(arc)" goes, the name is cut at its first comma, and the word "keskiarvo" goes. When the next part of the name is one word ending in the first part's last word, that word is taken instead. "Sipuli, keltasipuli" searches "keltasipuli", "Jauho, vehnäjauho, puolikarkea" searches "vehnäjauho" and "Juusto, edam, 24 % rasvaa" searches "Juusto". Any other line searches its name as it is.

## How it works

### The list in code

`buildGroceryList(input)` in `packages/types/src/groceryList.ts` works out the list. It is pure: the server calls it on every read, and nothing else keeps a copy of the rule. `groceryInputOf` in `apps/backend/src/services/groceryRows.ts` reads what it needs: the list row, the planned servings per recipe and day (`plannedServings`), each recipe as it is now with its lines, the foods those lines name whatever their visibility, the batch counts, marks, items and choices, the user's store and food-name language, and today in the user's time zone.

All arithmetic is in integers. Servings and every amount but grams count in hundredths, and grams count in tenths. The API answers each amount in these steps, with a whole unit in `need` and `more` already rounded up. The readings in the table under Lines and amounts are the ones `reads` in `packages/types/src/__tests__/support/groceryInput.ts` gives, which the list's tests pin. `batchHolds(row, recipe)` applies a batch count while the servings planned are at most `seen_planned` and no serving falls on a day of the list outside `seen_from` to `seen_to`. Each recipe's contribution to a line is kept apart in `sources`, raw, before any rounding. The line's amounts are their sum, rounded once.

`moreToBuy(sources, seen)` answers what a line needs beyond a tick's `seen`, per unit. For a recipe not in `seen` it is the recipe's whole amount. For a recipe with servings outside the days seen it is those servings' whole batches, capped at its amount, plus its growth beyond them. Otherwise it is its growth, never below 0. For a whole unit, the rounding surplus of what was seen, `ceil(seen) − seen`, is taken off the growth only, never off a new recipe or the servings outside the days seen, and the sum is rounded up. A recipe in `seen` with no amounts counts as not seen. A tick or removal holds when every unit needs 0. Otherwise the line answers `more` with what it needs.

`fineliAisle(type, process, igClass, fuClass)` gives a Fineli food's aisle by the table above. `searchWordsOf` and `fineliSearchWords` give the search words, and `storeSearchUrl(store, words)` the link: `https://www.s-kaupat.fi/hakutulokset?queryString=<words>` for S-kaupat, encoded with `URLSearchParams`, and null for no store. `groceryNameKey` folds a name for its key: Unicode NFC, trimmed, runs of space as one, lower case in Finnish.

A line's key names it: `f:<food id>` for a food, `n:<name key>` for an ingredient not counted and `h:<item id>` for an item. Both ids are UUIDs in lower case. `GROCERY_LINE_KEY_PATTERN` and `GROCERY_CHOICE_KEY_PATTERN` hold the patterns, and both the schemas and the table CHECKs use them.

### The tick outbox

`TickOutbox` in `apps/web/src/components/groceries/tickOutbox.ts` holds the presses the server has not confirmed, one entry per list and line key. Each entry is also one `localStorage` item, `hovi-grocery-ticks:<user id>:<list id>:<key>`, holding the press with a version. An item that cannot be read, or is of another version, is removed on load. One item per line means two tabs never overwrite each other's presses, and a `storage` event carries a press from one tab to the other. A storage write that throws turns the outbox to memory only (`persistent` false) for the rest of its life.

An entry is `waiting` until the server confirms it, then `sent` until a read of the list that started after the confirmation lands, then it goes. A waiting entry is `stalled` once its send is held back, and only a stalled entry draws the waiting cue.

`TickOutboxProvider` in the same folder sends. It is mounted once, inside the shell, so a tick keeps going on any tab. Each press is a mutation scoped by its line, with `networkMode: "online"`, sending `PUT /groceries/list/:id/ticks` with one line. `retryTick` decides what is tried again: no answer, a timeout, a 401 and a 5xx. Any other refusal is final. The waits are 2, 4, 8, 16 and 30 seconds, then 60 seconds without end, and the browser's `online` event ends a wait early. On 204 the tick is written into the cached list. On `grocery_list_changed`, `dropList` drops every entry of that list. `withdraw` drops the entries of lines the person takes off the list, through `discard`, and ends their waits. A removal and a leave off then run in the line's own mutation scope (`tickScope`), so they go after a press already on its way. When one fails, the press it withdrew is pressed again. Clear withdraws every entry of the list only after it lands, then reads the list. A list in that read means the clear met a list another device put in its place. `forgetStoredTicks` in `apps/web/src/lib/groceryTicks.ts` removes every stored press at sign-out.

### Writes and locks

`apps/backend/src/services/writes/groceries.ts` holds the writes, and `services/reads/groceries.ts` the read. Every write but the days takes the user's row `FOR KEY SHARE`, then the user's list `FOR UPDATE`, then checks that the list in the path is that list. When it is not, a write answers 409 `grocery_list_changed`, and `clearGroceryList` deletes nothing and answers 204. Two devices' writes to one list run one after the other, and the last tick to land stands.

- `setGroceryDays` takes the user's row `FOR NO KEY UPDATE`, since a first list has no row to lock. Two first creates queue, and the second answers `grocery_list_changed`. The list's own id is a replay, which keeps the days the list has, whatever days it carries. An assistant's call sends a new id every time, so its answer always holds the days now in force. An id another account's list holds answers `grocery_list_changed` too.
- `setGroceryBatches` stores the count against the servings and days the person saw, never what the server reads at that moment. A count equal to the plan's own deletes the row.
- `setGroceryTicks` and `setGroceryRemovals` store a mark for an `f:` or `n:` key whatever the plan holds, and skip an `h:` key whose item is gone, so an item's Undo brings back no stray tick. Both keep a mark of their own state already stored unless the list shows it lapsed, which takes building the list. A mark has lapsed when its line, in an aisle or left off, asks for more. `setGroceryRemovals` skips a key the person leaves off. A write that would pass 500 marks is refused whole. A mark's `seen` is stored with recipe ids in lower case and without the recipes that give the line no amounts.
- `addGroceryItem` takes the client's id. The same id with the same fields is a replay.
- `changeGroceryLine` stores a plan line's own name and amount on its mark, an aisle or `off` as the person's choice, and an item's changes on the item. A plan line must be on the list now, in an aisle or left off, else 404 `grocery_line_not_found`, so a removed line that holds cannot be changed. A name equal to the plan's own is stored as none.

Every write is a set or carries a client id, so a retry changes nothing twice. Every write but a tick and Clear answers the whole list.

`apps/backend/src/services/writes/recorded/groceries.ts` runs each write for an assistant inside the record of changes. Its before-read holds the list's row `FOR UPDATE`, as the service does, and reads the list as it shows. The record is what differs between that list and the list after the write. A tick and a removal record the lines the list shows otherwise after the write: where the line sits, whether it is ticked, or its `more`. A line change records each field that changed.

### API

Every route is under `/api/v1`, needs a Bearer token, and answers 401 without one. A refusal answers `{ message, code }`.

| Method | Path                           | Answers                                                                                                                                                                   |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/groceries`                   | 200 with the list, `list` null when there is none                                                                                                                         |
| PUT    | `/groceries/list`              | Takes `id`, `ifList`, `from` and `to`. 201 when it started a list, 200 when it moved one or repeated a request. 400 `grocery_days_invalid`. 409 `grocery_list_changed`    |
| DELETE | `/groceries/list/:id`          | 204, also when that list is already gone                                                                                                                                  |
| PUT    | `/groceries/list/:id/batches`  | Takes `recipeId`, `batches` and `seen`. 200 with the list. 404 `grocery_recipe_not_on_list`                                                                               |
| PUT    | `/groceries/list/:id/ticks`    | Takes `ticked` and up to 100 lines, each a key and, for a tick, its `seen`. 204. 400 `grocery_marks_too_many`                                                             |
| PUT    | `/groceries/list/:id/removals` | Takes `removed` and lines as ticks do. An item removed is deleted. 200 with the list. 400 `grocery_marks_too_many`                                                        |
| POST   | `/groceries/list/:id/items`    | Takes `id`, `name`, `amount` and `aisle`. 201 with the list, 200 on a repeat. 400 `grocery_items_too_many`. 409 `grocery_item_id_taken`                                   |
| PATCH  | `/groceries/list/:id/lines`    | Takes `key` and any of `name`, `amount`, `aisle` and `leftOff`. 200 with the list. 404 `grocery_line_not_found`. 400 `grocery_name_required` and `grocery_marks_too_many` |

Every write to `/groceries/list/:id` answers 409 `grocery_list_changed` when the user's list is not `:id`. A `seen` covers 1 to 14 days, the last on or after the first, and names up to 200 recipes. A batch count's `seen.planned` has at most two decimals. A body outside these answers `invalid_request`. A name over 80 characters answers `grocery_name_too_long` and an amount over 40 `grocery_amount_too_long`. `PATCH /users/me/settings` takes `groceryStore`, alone or with the other settings, and the account carries it.

### Data

- `grocery_lists`: one row per user (`user_id` unique), with `from_date` and `to_date` at most 13 days apart.
- `grocery_batches`: a person's count per list and recipe, 0 to 100, with `seen_planned`, `seen_from` and `seen_to`.
- `grocery_marks`: per list and key, `state` (`ticked`, `removed` or empty) with its `seen` and `state_at`, and the line's `own_name` and `own_amount`. CHECKs keep the key to its pattern, `seen` set exactly when `state` is, and an item from ever being marked removed.
- `grocery_items`: the person's own items per list, with `name` (1 to 80 characters), `amount` (1 to 40) and `aisle`.
- `grocery_choices`: per user and `f:` or `n:` key, an aisle or `off`. It outlives every list.
- `users.grocery_store`: `s_kaupat` or `none`, `s_kaupat` by default.

Every row carries its `user_id`. A list's children point at the list and its user together, so they cannot reach another user's list, and they go with the list. Every grocery row goes with its account.

### Known gaps

- A recipe that leaves the plan and comes back with the same or fewer servings on the same days brings back its old batch count and ticks.
- A serving moved from a day the tick covered to a day it did not counts as a new batch, though nothing more is needed. Moving it back makes the tick hold again.
- A recipe split across the edge of the days a tick covered asks a second whole batch, though one pot would cover both.
- Shrinking the days, ticking a line again and growing the days back asks again for the recipes on the days added back.
- A serving eaten after a tick, with the same recipe planned again on another of the days the tick covered, asks nothing more, though what was bought has been eaten. It reads the same as a serving moved within those days.
- A person's own foods and scanned products land in Other until moved.
- Two of Fineli's most used foods search weakly: tap water and Fineli's average cooking fat, which no shop sells by that name. The person's own name on the line fixes the link.
- A Fineli food stored without its classes is in Other until [the import](foods.md#the-fineli-import) runs again.

Requirements: FR-GROC-01 to FR-GROC-09 (requirements 3.9)

## Where it appears

- [Groceries](../app/groceries.md): the list by aisle, its days, its ticks, Copy as text, the lines left off, and every change a person makes to it.
- [Settings](../app/settings.md#groceries): the store the lines link to.
- [Settings](../app/settings.md#activity): an assistant's changes to the list read under Activity.
