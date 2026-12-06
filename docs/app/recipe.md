# A recipe

One recipe on a page of its own: what goes in it, what one serving and all its servings come to, the same at any number of servings, and the ways to put servings on a day, as written or as one batch. It opens from a row on [the Library](recipes.md), and from Open recipe in a recipe entry's sheet on [the Day tab](day.md#the-entry-sheet).

## In detail

### The top

**Back** at the start of the first row, and **Edit** at its end, a lower button than the page's full ones. Back returns to where the page was opened from, as it was left. The Library shows its search, its chips, its archived list if that was open and its scroll, with focus on the row that was pressed. The day shows where it was scrolled, with focus on the entry whose sheet held **Open recipe**. The browser's own back does the same. A page opened by its address goes back to the Library. **Edit** opens [the recipe editor](recipes.md#the-recipe-editor) on the recipe as the server holds it. A recipe read in the last 30 seconds and not changed since opens at once. Otherwise it is read first, and the button shows it is busy meanwhile.

Then the name in the display face, with the favourite star at its end, which marks the recipe at once by [the favourite's rules](../features/recipes.md#tags-and-favourites). The name takes focus as the page arrives, and the browser's title names the recipe. Under it "Serves 2 · 25 min" and the tags. An archived recipe says "Archived. It can still be logged." under them.

The star and **Archive recipe** wait while the app asks the server for today, and dim meanwhile.

### Servings and figures

The figures card. Its first row holds **Servings** at the start and the stepper at the end: a minus, the number and a plus. The number takes a whole number from 1 to 100 typed too, and keeps the last one while the field holds anything else. At 1 the minus dims and does nothing, and at 100 the plus, each keeping focus. A change of servings is said aloud with its four figures, as "For 4 servings" and the figures.

Once the servings differ from the recipe's own, a button with a turning-back arrow shows before the minus. It puts the recipe's own servings back, and a screen reader hears "Back to 2 servings". After a press it hides and focus is on the minus. Its room is always kept, so the minus, the number and the plus stay where they are.

Then a table, a row per figure with its dot: calories, protein, carbohydrates and fat. The first column is one serving, "Per serving". The second is "Total", the figures for the servings the stepper shows: the whole recipe to start with, and 5 servings once the stepper is at 5. The two headings never change. On a phone each row's label carries the unit, "Calories kcal" and "Protein g", and the columns hold the numbers alone. From `md` each figure carries its unit. The figures are [the recipe's figures](../features/recipes.md#a-recipes-figures), and at another number of servings [the scaled ones](../features/recipes.md#another-number-of-servings), exactly what a day shows for that many servings as one entry.

### Log

**Log** opens "Log Shakshuka": **Eaten or planned**, **Date**, today to start with, **Servings**, [the servings last eaten](../features/recipes.md#a-recipe-on-a-day) to start with, else 1, and "For this amount" with the four figures. A future date takes Planned only, with "Future days hold planned entries." under the date, and the button reads **Add to plan**. One serving shows the page's per serving. [The log sheet](log-sheet.md#a-recipe) logs a recipe too, to the day it opened on. After the add the sheet closes and a toast names the day, such as "Added Shakshuka to the plan for Sat 21 Nov.", with **Undo**. A log today reads "Logged Shakshuka, 1 serving.".

**Log a batch**, under **Log**, is for one batch with its own ingredients and servings, changed or as written. It opens [the batch sheet](batch-sheet.md) with no entry: made today, with a first row of new servings for today, 1 serving, eaten. The button shows it is busy while the recipe is read for it, and waits, dimmed, while the app does not yet know today.

### Ingredients, method and notes

**Ingredients**: the lines as [the editor](recipes.md#the-recipe-editor) shows them, scaled with the stepper, so 4 eggs at 2 servings are 8 at 4. A line not counted reads "Not counted". A line whose food is gone says "This food was deleted.", "No longer in Fineli." or "No longer on Open Food Facts." under its name. **Method** lists the steps by number. **Notes** shows the notes as typed, their line breaks kept. A heading shows only when it has something under it. The ingredients are [rows](shell.md#rows).

### Archive and delete

At the end, three text buttons: **Duplicate**, **Archive recipe** or **Restore recipe**, and **Delete recipe**. **Delete recipe** is the page's last row.

**Duplicate** opens the editor as a new recipe filled in from this one, with its name, read first as **Edit** reads it. Saved, the copy opens its own page. What a copy keeps is in [copying a recipe](../features/recipes.md#copying-a-recipe). **Archive recipe** moves the recipe to the archived list and says "Archived Shakshuka." in a toast, and the button turns into **Restore recipe**. **Delete recipe** asks first, "Delete Shakshuka?" with "Days it was planned or eaten on keep their figures.", then leaves for the Library, where the next recipe by name takes focus and is brought into view, in the middle of the page, and says "Deleted Shakshuka.". What a delete does to the days is in [archiving and deleting](../features/recipes.md#archiving-and-deleting).

### Other states

- Opened from a row, the name, the servings and the figures show at once from the list, and the rest as the recipe is read.
- A recipe that is not there, or another person's, says "This recipe is no longer available." with **Back to recipes**.
- Offline and never read, the page says "This recipe needs a connection.". A read that fails says "This recipe shows once Hovimestari can reach the server.", under the row's figures when the page was opened from a row.
- A deleted recipe, opened from a day, says "This recipe was deleted. Days it was on keep their figures." and offers no Edit, Log, Log a batch, star, Duplicate, Archive or Delete.

## How it works

### Route and entry

The page is `/recipes/[id]`, `apps/web/src/app/(app)/recipes/[id]/page.tsx`, which renders `RecipePage.tsx` in `apps/web/src/components/recipes/`. [The tab bar](shell.md#the-tabs) shows it under Library. `RecipeLogSheet.tsx` is its log sheet, `useCookSheet.tsx` opens [the batch sheet](batch-sheet.md#route-and-entry), and `useRecipeActions.ts`, `useRecipeFavourite.ts` and `useRecipeDelete.ts` its favourite, archive and delete. `apps/web/src/lib/recipeNav.ts` keeps whether the page was opened from inside the app, and the place of the page that was left. A place is written on the browser's history entry of that page as the press leaves it, so it is there when that entry shows again and nowhere else. The page that comes back reads its place as it mounts and takes it off the entry once used. It uses the place only when its data is there as it first shows. A page that answers later opens at its top, so a scroll and a focus never land on a person already using it. Any other way to the list or the day, such as the tab bar, is a new entry with no place, and opens fresh.

### Layout

One column in the shell's page column, opening at its top whatever the page before it scrolled. The first row is 44 pixels tall with **Back** alone and with **Edit**, so **Edit** arriving with the recipe moves nothing under it. **Edit** is `btnCompact`: 40 pixels tall, with a press target of 44. The shell's title is the page's level 1 heading, the recipe's name the level 2 heading under it, and Figures, Ingredients, Method and Notes level 3.

The figures card is `RecipeFigures.tsx`, the one card the recipe editor and [the batch sheet](batch-sheet.md#figures) show too. Its two figure columns have fixed widths, each wide enough for the largest figure a recipe can have at 100 servings, with 12 pixels or more before each. Each figure keeps one line, in the monospaced face, smaller on a phone. Each heading keeps one line. On a phone "Per serving" is wider than its column, and runs from the column's end back over the empty corner before it.

The servings row is `stepperRow`. The stepper is one width whatever it shows: the button that puts the servings back, 44 pixels, then the minus, the number and the plus, 6 pixels apart. From 354 pixels of screen the title and the stepper share one line, 48 pixels tall. Under that, as at 320, the stepper takes a line of its own under the title, at the row's end, in every state. The row keeps its room while the recipe is read.

Measured on a production build at 320 by 568, 360 by 740, 390 by 844 and 1280 by 800, in both themes, for a recipe at 10000 kcal a serving and one at 1000 g of protein a serving: the card, the minus, the number, the plus and **Log** under them hold their boxes to the pixel at the recipe's own servings, at 5 with the button that puts them back, after that button, and at 100 typed. The card holds from the page opened cold by its address to the recipe read. Two figures in a row are never closer than 25 pixels, and a label and a figure never closer than 24. In the editor's sheet, which is 8 pixels narrower than the page, the card keeps 10 pixels at its sides on a phone, so "Calories kcal" fits at 320. On a phone the table names carbohydrates "Carbs", and "Carbohydrates" aloud and from `md`. Ingredient rows put the amount under the name on a phone, and in a column of its own before the name from `md`.

Under **Delete recipe** the page keeps half the tallest toast's room, 58 pixels. With the page scrolled to its end, a toast covers part of **Delete recipe** for the seconds it shows. See the known gaps.

### Data and refresh

The page reads `GET /recipes/:id` and scales on the device with `scaleRecipe` and `entryFigures` on the recipe's basis, which is how [the server scales](../features/recipes.md#another-number-of-servings). The log sheet's add goes through `useEntryActions`, so the day it lands on is in the cache when the Day tab opens it. Every entry write reads the recipe again. A star press that finds the recipe deleted reads the page again, so it shows as gone. An archive or a restore shows as soon as its answer is in. A delete keeps the page's own read from running again while the page leaves. `apps/web/src/hooks/useDocumentTitle.ts` names the browser's title.

### Known gaps

- With the page scrolled to its end, a toast covers part of **Delete recipe**'s 44 pixel press target. A toast of one line covers its bottom 9 pixels, a toast of two lines 33, and a toast of three lines all of it. A press there reaches the toast. The numbers are the same at 320 and 390 pixels wide. A toast shows for 6 seconds, longer while it is pointed at or focused. Scrolling up a little, or waiting, brings the button back.

## Features on this page

- [Recipes](../features/recipes.md): the recipe, its figures and their scaling, archiving, deleting and [copying](../features/recipes.md#copying-a-recipe).
- [Quick logging](../features/quick-logging.md): putting servings on a day, with Undo.
- [Logging a batch](../features/recipes.md#logging-a-batch): a batch with its own ingredients and servings, from **Log a batch**.
