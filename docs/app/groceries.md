# Groceries

The Groceries tab shows the person's one grocery list. It answers what to buy for the days they shop for, aisle by aisle, and lets them tick each line as it goes in the basket. The person changes the list here too: batches, a line's name, amount and aisle, items of their own, removals and Clear. It is the third tab of the [shell](shell.md), at `/groceries`.

## In detail

### No list yet

With no list, the page reads "Choose the days you shop for. The list gathers what the recipes planned on them need, in whole batches." **Choose days** opens the days sheet on the days the server suggests, and saving them starts the list. Focus then lands on the days button of the new list.

### The head

The head sits above the aisles:

- Under **Days**, a row names the list's days, such as "Mon 7 Dec to Sun 13 Dec", in the display face. Pressing it opens the days sheet.
- The **Days** label's line ends with the count of this device's ticks held back on their way to the server, such as "2 ticks not saved yet.". Where the device cannot keep ticks past a closed app, it reads such as "2 ticks not saved. Keep the app open.". [Ticks on a device](../features/groceries.md#ticks-on-a-device) says when a tick is held back. The count is empty while nothing is held back. It is the label's size, so it never makes the line taller, and it appearing or going moves nothing. At the default text size its longest form fits beside the label at 320 pixels wide. When it does not fit, such as at a large text size, it is cut with an ellipsis, not wrapped. A screen reader hears it whole as it changes.
- The recipes on the list follow as chips, each with its whole batches, such as "Chili con carne ×2". The chips scroll sideways. A chip opens [the recipes sheet](#the-recipes-sheet).
- **Add item** opens [the add item sheet](#the-add-item-sheet). It sits first in the row of buttons under the chips.
- **Copy as text**, beside it, copies the lines still to buy, aisle by aisle, and a toast counts them, such as "Copied 7 lines.". With nothing left to buy it copies nothing, and the toast reads "Nothing left to buy.". When the browser refuses the copy, the toast reads "Could not copy the list.".

### The aisles

Each aisle is a heading in small capitals, such as "Fruit and vegetables", over its lines. While the aisle's lines scroll by, its name stays at the top of the page on one line, over the page's own background and a rule in the rule colour, so no row shows through it. A name too long for its line is cut with an ellipsis, and a screen reader hears it whole. The aisle's end carries the name away, and the next aisle's name follows with no jump. A row the keyboard moves to stops below the name. Aisles come in store order and an aisle with no lines is not shown. [Aisles](../features/groceries.md#aisles) says which aisle a line takes.

A line is a full-width row:

- The tick mark, an open circle or a check in a filled circle.
- The line's name, and under it the amount line in the mono face, such as "3 cloves · 15 g in all" or "150 g more · 600 g in all". A long amount line is cut short with an ellipsis. Its full text is read out with the line. [Lines and amounts](../features/groceries.md#lines-and-amounts) says what it holds.
- An arrow out of a box, which opens the store's search for the line in a new tab. It reads as "Search S-kaupat for Sipuli (opens in a new tab)". The person's store is a setting under [Groceries](settings.md#groceries), and with no store a row has no link.
- **⋯** at the row's end, read as "Change Sipuli", which opens [the line sheet](#the-line-sheet).

The tick mark sits beside the name's first line, so a name that wraps keeps its mark at the top.

Pressing the row ticks or unticks the line at once. A ticked name is struck through and muted. Ticking moves nothing: no row moves, changes height or leaves its aisle. A tick held back shows its new state with a dashed ring around the mark, and is read out as "Waiting for a connection.". A tick that goes straight through shows no ring.

With no recipe planned on the days and no line, the page reads "No recipes are planned on these days. Plan them on the Day tab, or add items here." under the head. With recipes planned and nothing to buy, such as when every line is left off or every recipe is at 0 batches, it reads "Nothing to buy on these days.", and the chips and Left off still show.

### Left off

Lines the person left off their lists sit closed at the list's end, under **Left off**, with their count. Opened, each one has **Put back**, which puts the line back on the list and confirms with a toast, such as "Put Suola back on your lists.". Focus then moves to the next line's Put back, else to the Left off summary, else to the line put back. Left off goes away with its last line. Opening and closing it moves nothing above it.

**Clear list** sits at the list's end, under Left off. It asks first in a dialog, "Clear the list?", which reads "Ticks, changes and the items you added all go. Aisle moves and lines left off stay. The plan stays as it is.". **Clear list** in the dialog clears it, a toast reads "Cleared the list.", and the page shows no list. Focus then lands on **Choose days**. When another device put a new list in its place first, there is nothing left to clear. The dialog closes, a toast reads "The list changed. It now shows as it is.", the page shows that list, and focus goes back to **Clear list**. A clear that fails says why in the dialog, right above its buttons. [The list and its days](../features/groceries.md#the-list-and-its-days) says what Clear keeps.

### The recipes sheet

**Recipes on the list** reads each recipe on the list with a stepper for its whole batches, from 0 to 100. Under the name, a line reads the servings planned and what the batches buy, such as "4 servings planned · 1 batch makes 4 servings". When the plan grew past a count the person set, a further line reads such as "You set 3 before the plan changed.". [Whole batches](../features/groceries.md#whole-batches) says how the batches are counted, and what becomes of a count still waiting when another device replaces the list.

A press shows its count at once and sends it. Counts go out one at a time, whichever recipe they are for, and each recipe ends on the last count shown, also when the sheet is closed and opened again while one is on its way. At 0, **Fewer** is unavailable, and at 100, **More** is. A send that fails puts the list's count back, and that recipe's figures line says why, beside the stepper just pressed. A send with no answer says "Could not confirm. Try again.". A refusal says its own line, such as "That recipe is no longer planned on these days.", which takes two lines on a 320 pixel phone and one from 375. It shows in the room the figures hold, which is two lines at 320, so a failure moves nothing when it comes or goes. The next press on that recipe clears it, and so does opening the sheet again. The stepper never moves whatever count it shows, and each recipe's lines keep the room of their longest form, so a count changing moves nothing.

### The line sheet

**⋯** on a line opens a sheet whose title is the line's name. It holds:

- **Name**, filled with the name shown. Emptied on a recipe's line, it puts the plan's name back. An item needs a name.
- **Amount**, empty unless the person gave one. On a recipe's line, the line under it says what the plan asks, such as "From the plan: 300 g. Leave it empty to use that.". A recipe's line with no amount from the plan reads "Optional, as you want to read it." there. An amount of the person's own shows on the row with the plan's beside it.
- **Aisle**, the platform's own select of the eight aisles. "Kept for later lists." reads under it on a recipe's line: the move holds on every list after this one.
- **Leave off my lists**, on a recipe's line only, with "For this list and later ones. Put it back from the end of the list." under it. While it is checked, Aisle is unavailable.
- A note naming the recipes the line is for, such as "For Chili con carne and Shakshuka.".

**Save** sends only what changed. Nothing changed closes the sheet. After a save, focus goes back to the line's ⋯, in its new aisle when it moved. A save that leaves the line off moves it under Left off, and a toast reads "Left Sipuli off your lists." with **Undo**.

**Remove from list**, or **Remove item** for an item, sits at the start of the sheet's footer. It removes the line at once, and a toast reads "Removed Sipuli." with **Undo**. A removed recipe's line stays off the list until the plan needs more of it. [Ticks](../features/groceries.md#ticks) says when it comes back.

After a removal or a leave off, focus moves to the next line, else to the line before it, else to the days button. [Undo](../features/groceries.md#undo) says what Undo puts back. Undo or **Try again** pressed from the keyboard puts focus on the line it brought back.

### The add item sheet

**Add an item** has **Name**, **Amount** with "Optional, as you want to read it." under it, and **Aisle**, which starts on Other. **Add** adds the item to its aisle in name order, and a toast names the aisle first, such as "Added to Other: washing-up liquid.", so a long name never hides it. Focus goes back to **Add item**. A name or an amount over [the limits](../features/groceries.md#api) is refused under its field. An Add pressed again after an answer that was lost adds the item once.

### The days sheet

The days sheet, "Days to shop for", has **From** and **To** as the platform's date fields, with "Up to 14 days." under them. **Save** sets the list's days. A span over 14 days, or a last day before the first, is refused with "Choose 1 to 14 days, in order." before anything is sent.

When the new days make a span the list can cover, share none with the list's days, and the list holds anything of the person's, the line under the fields reads "These days share none with the list's days, so a new list starts. This list's ticks, changes and items go." and the button reads **Start new list**. That line keeps its room while empty, so nothing in the sheet moves when it appears. [The list and its days](../features/groceries.md#the-list-and-its-days) says what a new list keeps.

### Loading, failure and offline

Before the first read lands, a quiet frame holds the place of the days row and the chips row. At a phone's width it is the head's own height, so the head lands where the frame stood. Where the days or the chips wrap, the head is taller than the frame. A read that fails reads "The list did not load." with **Try again**. Offline with nothing read, the page reads "The list needs a connection.", and it reads the list again once the browser is back online. Ticks still work offline on a list that has loaded.

### On a phone

Below the `md` breakpoint the sheets and the Clear dialog slide up from the bottom, and the date fields stack. In the line sheet, the removal in the footer gives its room to the keyboard while a field is typed in.

## How it works

### Route and entry

The route is `app/(app)/groceries/page.tsx`, which renders `GroceriesTab`. It sits inside the signed-in layout, under the shell. The tick outbox is mounted in the layout, inside the shell, so a tick keeps going when the person leaves the tab.

### Layout

The page is one column in `PageContainer`, with the head, the aisles, Left off and Clear list in that order. The aisle names' words sit 16px under the head and 32px under the aisle before, and Left off sits 32px under the last aisle. An aisle's name is `stickyListHeading` from `apps/web/src/components/ui/styles/lists.ts`, sticky in `<main>`, the page's one scroll container. It is 35px tall: 8px over the words, which overlap the gap above it, 8px under them and the aisle's top rule as its bottom edge. Its words stay on one line. Its rows take `rowsUnderStickyHeading`, whose scroll margin keeps a focused row below the name. Every row is at least 56px tall, and the pressed shapes of the store link and of ⋯ are 44px. Pressing the row washes it edge to edge, and pressing the link or ⋯ washes only its shape. A row with no store link keeps its name where a row with one has it. The rows use [the row primitives](shell.md#the-row-primitives).

### Data and refresh

The page reads `GET /groceries` through `groceryListQuery`. The read refreshes when the window regains focus and when the browser comes back online. A write to the plan, a recipe, a food, the food-name language or the store reads the list again. Every change answers the whole list, which replaces the cached one. Clear answers nothing, so the page reads the list again before it shows no list. Each row draws the outbox's entry for its line over the line read, so a read that lands while a tick waits still shows the press. [The tick outbox](../features/groceries.md#the-tick-outbox) says how a tick is sent, and what a removal, a leave off and Clear do to one still waiting.

A read can bring a list another device put in place of this one, such as after it moved the list to days that share none. The page then shows the new list, and a sheet open over the page stays open, with what was typed and with focus where it was. The sheet then works on the new list:

- The line sheet saves to the line of the same key on the new list. When the new list has no such line, Save keeps the sheet open and says "That line is no longer on the list.".
- The add item sheet adds to the new list.
- The recipes sheet shows the new list's recipes and counts, and a failure's line from the list before goes.

When a sheet's save meets the refusal for a list that changed, the sheet stays open and says "The list changed. It now shows as it is.". The recipes sheet says it on the recipe's figures line. The list is read again, and the next press goes to the new list.

## Features on this page

- [Grocery list](../features/groceries.md): the list, its lines, its aisles, its ticks and its days.
