# Groceries

The Groceries tab shows the person's one grocery list. It answers what to buy for the days they shop for, aisle by aisle, and lets them tick each line as it goes in the basket. It is the third tab of the [shell](shell.md), at `/groceries`.

## In detail

### No list yet

With no list, the page reads "Choose the days you shop for. The list gathers what the recipes planned on them need, in whole batches." **Choose days** opens the days sheet on the days the server suggests, and saving them starts the list. Focus then lands on the days button of the new list.

### The head

The head sits above the aisles:

- Under **Days**, a row names the list's days, such as "Mon 7 Dec to Sun 13 Dec", in the display face. Pressing it opens the days sheet.
- The recipes on the list follow as chips, each with its whole batches, such as "Chili con carne ×2". The chips scroll sideways. A chip opens **Recipes on the list**, which reads each recipe's planned servings, its batches and the count the person set before the plan changed, when there is one. The sheet only reads. [Whole batches](../features/groceries.md#whole-batches) says how the batches are counted.
- **Copy as text** copies the lines still to buy, aisle by aisle, and a toast counts them, such as "Copied 7 lines.". With nothing left to buy it copies nothing, and the toast reads "Nothing left to buy.". When the browser refuses the copy, the toast reads "Could not copy the list.".
- The waiting line counts this device's ticks held back on their way to the server, such as "2 ticks not saved yet.". Where the device cannot keep ticks past a closed app, it reads such as "2 ticks not saved. Keep the app open.". [Ticks on a device](../features/groceries.md#ticks-on-a-device) says when a tick is held back. The line is empty while nothing is held back, and keeps its one line of room either way.

### The aisles

Each aisle is a heading in small capitals, such as "Fruit and vegetables", over its lines. Aisles come in store order and an aisle with no lines is not shown. [Aisles](../features/groceries.md#aisles) says which aisle a line takes.

A line is a full-width row:

- The tick mark, an open circle or a check in a filled circle.
- The line's name, and under it the amount line in the mono face, such as "3 cloves · 15 g in all" or "150 g more · 600 g in all". A long amount line is cut short with an ellipsis. Its full text is read out with the line. [Lines and amounts](../features/groceries.md#lines-and-amounts) says what it holds.
- An arrow out of a box at the row's end, which opens the store's search for the line in a new tab. It reads as "Search S-kaupat for Sipuli (opens in a new tab)". The person's store is a setting, and with no store a row has no link.

The tick mark sits beside the name's first line, so a name that wraps keeps its mark at the top.

Pressing the row ticks or unticks the line at once. A ticked name is struck through and muted. Ticking moves nothing: no row moves, changes height or leaves its aisle. A tick held back shows its new state with a dashed ring around the mark, and is read out as "Waiting for a connection.". A tick that goes straight through shows no ring.

With no recipe planned on the days and no line, the page reads "No recipes are planned on these days. Plan them on the Day tab." under the head. With recipes planned and nothing to buy, such as when every line is left off or every recipe is at 0 batches, it reads "Nothing to buy on these days.", and the chips and Left off still show.

### Left off

Lines the person left off their lists sit closed at the list's end, under **Left off**, with their count. Opened, each one has **Put back**, which puts the line back on the list and confirms with a toast, such as "Put Suola back on your lists.". Focus then moves to the next line's Put back, else to the Left off summary, else to the line put back. Left off goes away with its last line. Opening and closing it moves nothing above it.

### The days sheet

The days sheet, "Days to shop for", has **From** and **To** as the platform's date fields, with "Up to 14 days." under them. **Save** sets the list's days. A span over 14 days, or a last day before the first, is refused with "Choose 1 to 14 days, in order." before anything is sent.

When the new days make a span the list can cover, share none with the list's days, and the list holds anything of the person's, the line under the fields reads "These days share none with the list's days, so a new list starts. This list's ticks, changes and items go." and the button reads **Start new list**. That line keeps its room while empty, so nothing in the sheet moves when it appears. [The list and its days](../features/groceries.md#the-list-and-its-days) says what a new list keeps.

### Loading, failure and offline

Before the first read lands, a quiet frame holds the place of the days row and the chips row. At a phone's width it is the head's own height, so the head lands where the frame stood. Where the days or the chips wrap, the head is taller than the frame. A read that fails reads "The list did not load." with **Try again**. Offline with nothing read, the page reads "The list needs a connection.", and it reads the list again once the browser is back online. Ticks still work offline on a list that has loaded.

### On a phone

Below the `md` breakpoint the sheets slide up from the bottom, and the date fields stack.

## How it works

### Route and entry

The route is `app/(app)/groceries/page.tsx`, which renders `GroceriesTab`. It sits inside the signed-in layout, under the shell. The tick outbox is mounted in the layout, inside the shell, so a tick keeps going when the person leaves the tab.

### Layout

The page is one column in `PageContainer`, with the head, the aisles and Left off in that order. The first aisle sits 16px under the head, and the aisles and Left off 32px apart. Every row is at least 56px tall, and the store link's pressed shape is 44px. Pressing the row washes it edge to edge, and pressing the link washes only its shape. The rows use [the row primitives](shell.md#the-row-primitives).

### Data and refresh

The page reads `GET /groceries` through `groceryListQuery`. The read refreshes when the window regains focus and when the browser comes back online. A write to the plan, a recipe, a food or the food-name language reads the list again. Choosing the days and Put back answer the whole list, which replaces the cached one. Each row draws the outbox's entry for its line over the line read, so a read that lands while a tick waits still shows the press. [The tick outbox](../features/groceries.md#the-tick-outbox) says how a tick is sent.

## Features on this page

- [Grocery list](../features/groceries.md): the list, its lines, its aisles, its ticks and its days.
