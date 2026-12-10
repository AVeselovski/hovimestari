# Library

The place to keep your recipes, your saved meals and your own foods, and to browse every food: to make a recipe from foods, find one, add a meal or a food, look a food up, fix a typo, archive what you stopped making, or delete what you no longer want. It is the second tab, **Library**, and its title says the same. The page keeps things. A recipe is put on a day from [its own page](recipe.md), and [the log sheet](log-sheet.md), which knows its day, logs recipes, meals and foods.

## In detail

### The three segments

A row of three segments sits at the top: **Recipes**, **Meals** and **Foods**. Each carries a mark before its word: the pot and the knife and fork, as their rows carry, and an apple for Foods, which stands for every food. One shows at a time, Recipes to start with. The chosen one is in the accent. The segment is in the page's address, so Back and a reload keep it, and a press on the tab bar's **Library** comes back to Recipes.

Under the segments, in the same place whatever the segment, sit its one action and its search field. The segments, the action and the search field are one height:

- Recipes: **New recipe**, then "Search my recipes", with **Filter** after it in the same row.
- Meals: **New meal**, then "Search my meals", with **Filter** after it in the same row.
- Foods: **New food**, then "Search foods", with the camera button at its end while it is empty.

On Foods the search field takes the whole row.

Under the search row every segment has a row of chips, **Favourites** first. It shows from the first frame, while the lists load, and keeps its place when you change segment. On Recipes the tags follow, on Meals the sources, and on Foods it holds **Favourites** alone. The chosen chips are in the accent. For a screen reader the chips are a group named "Show only". The row has the page's whole width. On a phone the chips keep one line that scrolls sideways to both edges of the screen, so chips joining it move nothing below. From `md` they wrap and take the lines they need, so the list under them starts lower once the tags or the sources are read. Leaving a segment lets go of its chips, its order and its bounds.

Each segment's list is a list of [rows](shell.md#rows), and each row's line under its name starts with [its kind mark](shell.md#what-kind-a-row-is). On Recipes and Meals the search narrows the list as you type, every word part of a name, whatever the case and the accents. On Foods it searches the whole catalogue, as [Foods](#foods) says. Each segment keeps its own search while the page is open. A search, a chip or a filter that matches nothing says so, "No recipe matches.", "No meal matches." or "No food matches.". Under that line, centred, sits **Clear search** when only the search is in force, or **Clear search and filters** when a chip or the filter is in force too. It empties the search, lets go of every chip and bound, puts the order back to by name, and puts focus in the search field. On Foods it sits under both lists.

### Recipes

**Filter** is a square button with a funnel on it, after the search field and as tall as it. It opens [the filter sheet](#the-filter-sheet). While a bound on the figures or an order other than by name is in force, it is in the accent and carries the count of them on its corner. The count hangs outside the button, so the button is one size with and without it. A screen reader hears "Filter", or "Filter, 2 on". **Filter** shows while the list loads.

The chips are **Favourites**, then every tag your recipes use, in Finnish order. A tag shows once whatever its case, so "Dinner" and "dinner" are one chip, in the spelling of the first recipe by name that has it. An accent makes another tag, so "Häät" and "Haat" are two chips. A chip pressed narrows the list to the recipes that have it, and the chips chosen all hold together.

Then your [recipes](../features/recipes.md#a-recipe), by name in Finnish order unless the filter sheet chose another order. Each row shows the name, at most two lines, "Serves 2 · 25 min" when it has a time, and one serving's calories and protein, each figure after its dot: "365 kcal" and "21.8 g protein", and from `md` "per serving" after them. The figures keep one line at every width, so rows with a one-line name are all one height. A line too long for its row loses the word "protein" whole and keeps both figures. Every row ends in a star: filled in the accent for a favourite, an outline in muted ink for the rest. A press on the star marks or clears the favourite at once, without opening the recipe, and a press anywhere else on the row opens it. Its target reaches the row's end, which on a phone is the screen's edge. A screen reader hears "Favourite, Shakshuka" and whether it is pressed, after the row's link. Each press follows [the favourite's rules](../features/recipes.md#tags-and-favourites), quick presses down the list included. Nothing else moves when a star is pressed. With **Favourites** on, a recipe whose star you clear stays where it is, its star empty, until you change the search, the chips, the order or the bounds, or leave the tab. A recipe made a favourite on another device meanwhile joins at the end of the list. While the list is in the order of [the latest day](../features/recipes.md#finding-a-recipe), each row gains a line under its figures: "On a day Sat 21 Nov", or "Not on a day yet". A row opens [the recipe's page](recipe.md). Back from that page shows the list as the row left it: the search, the chips pressed, the order and the bounds, **Archived recipes** open if it was, and the scroll, with focus on that row. A press on the tab bar's **Library** from a recipe's page opens the list fresh, at its top, by name with no bound.

With no recipes the list says "Recipes you save appear here.". When they cannot be read it says "Your recipes show here once Hovimestari can reach the server.". After **Clear search and filters**, **Filter** is plain, with no count, as after the filter sheet's **Clear**.

**Archived recipes**, under the list, opens the archived recipes in place, by name, read the first time it opens, and closes them again. Their rows have no star to press. A favourite one shows its star. The search narrows them too. With none it says "Recipes you archive appear here.".

**New recipe** opens [the recipe editor](#the-recipe-editor). A saved recipe opens its page.

### The filter sheet

A sheet titled "Filter recipes", for the order of the list and for bounds on one serving's figures. On Meals the same sheet is titled "Filter meals", for bounds on one meal's figures. Top to bottom:

- **Sort by**, the phone's own picker: "Name", "Last on a day", "Most protein per serving" and "Fewest calories per serving". [Finding a recipe](../features/recipes.md#finding-a-recipe) says what each order is. On Meals: "Name", "Most protein per meal" and "Fewest calories per meal", as [filtering and sorting the meals](../features/saved-meals.md#filtering-and-sorting-the-meals) says.
- **Per serving**, or **Per meal** on Meals, with four fields two by two: **Protein at least** and **Protein at most** in grams, **Calories at least** and **Calories at most** in kcal. Each is optional and takes a number with one decimal at most. How a bound is compared is in [finding a recipe](../features/recipes.md#finding-a-recipe).

The sheet holds a draft. Its button is **Show recipes**, or **Show meals** on Meals, and only that button applies a draft. Nothing chosen or typed reaches the list before it, so the list under the sheet never moves while you type. **Clear** empties the draft: by name, with no bound. The button then shows the list so. **Cancel**, Escape, a tap outside and a drag down all close the sheet and drop the draft, changed or not, and the list stays as it was. The next open starts from what is in force.

A bound that is not a number, or has more than one decimal, says "Enter a number, one decimal at most." in the line its pair shares, with focus on it, and the list stays as it was. A bound that may hold a thousands group, such as "2,000", says "No comma or point, or fewer decimals." in the same line. A lower bound above its upper one is taken as typed, and the list then says that no recipe matches.

After the sheet closes, by any way, focus is on **Filter**.

### The recipe editor

A tall sheet, "New recipe" or "Edit recipe", that makes or changes a recipe. Top to bottom:

- **Name**.
- **Serves**, a whole number of servings from 1 to 100, 2 to start with, and **Time (optional)** in minutes, side by side.
- **Ingredients**: each line with its name, its note under it, and its amount in the monospaced face, such as "4 × Medium piece · 220 g", "2 cloves · 10 g" or "400 g". A line not counted reads "Not counted". A line opens to change it. Lines keep the order they were added in. After a line is removed, focus goes to the next line, else the one before, else **Add ingredient**. With none, the line under the list says "Add at least one ingredient.". Then **Add ingredient** and **Add a line not counted**.
- The figures card: "Per serving" and "Total", worked out as the lines are typed, by the same computation the server runs, so they are the figures the save stores. With no line yet the card's figures are empty.
- **Method**, one step per line. "One step per line." under it.
- **Notes**.
- **Tags**: text and Enter, or a comma, make a tag, each with a cross that takes it off. Your other tags show under the field as chips to tap, each once, as the chips on the list show them. A tag is kept once, [compared without case](../features/recipes.md#tags-and-favourites). With 10 tags the field takes no more, dims, and the line under it says "A recipe can have up to 10 tags.". After a tag is taken off or one of your other tags is tapped, focus is in the field.
- When editing, **Archive recipe** or **Restore recipe**, which turns in place.

**Save recipe** sends the whole recipe, and the sheet closes as soon as the answer is in. **Cancel** closes it. When editing, **Delete** asks first, as [the page's delete](recipe.md#archive-and-delete) does. It sits at the footer's start from `md`, and on a phone in a row of its own over **Cancel** and **Save recipe**. A refusal shows under its field, with focus on it. A refusal about one serving's size shows under the figures, and goes when the ingredients or **Serves** change. A refusal about one ingredient shows under that ingredient, its row marked. A line typed as a count of a portion that was removed since turns into its grams and says so under the line, "This portion is no longer available. The line is now 110 g.", and the next **Save recipe** passes. A refusal that belongs to no field shows in the footer. What a save does to the days that use the recipe is in [a recipe on a day](../features/recipes.md#a-recipe-on-a-day).

### Adding an ingredient

**Add ingredient** opens the ingredient picker over the editor: one tall sheet that finds a food and takes its amount, so its top edge never moves. On a phone its results take no press until it has finished sliding in and half a second has passed, by [the entry guard](shell.md#the-sheet-primitives) the log sheet uses, so the second tap of a double tap on **Add ingredient** opens no food. Enter or a screen reader's activation on a row counts as soon as it is at rest.

Its first line says "Adding to Shakshuka", with the recipe's name. Under it the food search, the same search as the log sheet's: typed words, a barcode typed or scanned with the camera, and **New food**. A barcode that finds nothing offers [the same ways on](log-sheet.md#a-typed-barcode) as in the log sheet: **Search by name**, the label, and **Scan again**. **Search by name** carries the barcode, with [the same line](log-sheet.md#the-search) at the top of the search and **Forget the barcode**. Each food row carries [its source mark](../features/foods.md#a-foods-source-mark), as in the log sheet. With fewer than two letters it shows your favourite foods and your own foods, under "My foods" with the person before it. With no favourites it says "Foods you mark as favourites appear here.". A food pressed opens its amount:

- **Back** and the food's name, on two lines at most. **Change food** goes back to the search, and the amount typed is kept, in grams. Both show the search at its top, with focus in the search field. The search's last answer stays in the cache while the picker is open, so Back to it shows it at once.
- The amount, as the log sheet takes it: grams, or a count of one of the food's portions, chosen with the chips. It opens on grams with the field empty. "Weigh it as it goes into the pot." under it while the amount is in grams.
- "For this amount" and the four figures.
- **As written**: a number and a unit from the fixed list, such as 2 cloves, for the recipe's own words. Both or neither. A number with no unit says "Choose a unit, or clear the number." at the unit.
- **Note**, such as chopped.
- For a food from Fineli or Open Food Facts, **Copy as my food** below a divider, taking a press once the food's detail is in and gone when the detail cannot be read, or **Copy as my food with the barcode** while the search carries one. It opens the own-food sheet filled in with the food's name, its four values, its portions and the barcode, as [the log sheet's food view](log-sheet.md#a-food) does, so a close food becomes [your own](../features/foods.md#copying-a-food-into-your-own) with your changes. Saved, your copy opens on its amount, with the grams typed kept. What it does to later lookups of that barcode is in [looking up a barcode](../features/foods.md#looking-up-a-barcode). A food of your own you already have cannot take the carried barcode here. The log sheet's edit can give it one.

**Add** puts the line in the editor, behind the picker, and the picker goes back to its empty search, at its top, with focus in the field. A barcode the search carried is dropped, since the food added does not hold it. Its first line says "Added 60 g of Fetajuusto." for a few seconds, the amount first, since a long name is cut at the sheet's width. Five ingredients are five searches and five amounts, with no sheet opening or closing. **Done** closes the picker.

A line opened from the editor opens the picker on its amount, its first line "Changing an ingredient of Shakshuka", with **Save** and **Remove ingredient**.

The amount appears under the finger that tapped the row, a food in the search or a line in the editor, so the second tap of a double tap lands in it. For half a second after, its body and footer take no press, as [the log sheet's food view](log-sheet.md#a-food) waits: a chip keeps its unit, and **Add**, **Save**, **Remove ingredient**, **Leave out** and **Copy as my food** do nothing. The keyboard waits the same way: Enter or Space on a focused button does nothing, and neither does Enter in the amount field. The amount, **As written** and **Note** fields take a tap at once. **Back** takes a press at once. A food you saved as your own opens its amount with no wait.

Assistive technology hears the sheet by what it shows: "Add ingredient" on the search, "Change ingredient" on the search of a line being changed, and the food's name on its amount.

### A line not counted

**Add a line not counted** opens "Line not counted": a name, such as salt, its amount as written and a note. "Not counted lines add no figures. Use them for water, salt and spices." over the fields. **Add**, or for a line opened from the editor **Save** and **Remove**.

### Meals

The chips are **Favourites**, then each source your meals name, as [finding a meal by its source](../features/saved-meals.md#finding-a-meal-by-its-source) says. One source holds at a time, so pressing another moves the choice to it. A chosen source keeps its chip while it is chosen, also when no meal names it any more. **Filter** opens [the filter sheet](#the-filter-sheet) for meals, with its count as on Recipes.

Your [saved meals](../features/saved-meals.md#a-saved-meal) by name, under "My meals", unless the filter sheet chose another order. Each row shows the name, the source when it has one, and one meal's calories and protein after their dots, "640 kcal" and "42.0 g protein", and from `md` "per meal" after them, as a recipe row shows a serving's. The figures keep one line at every width. A row opens the meal's edit sheet, "Edit meal". With no meals the list says "Meals you save appear here.". When the meals cannot be read it says "Your saved meals show here once Hovimestari can reach the server.".

Every row has a star at the end of the name's line: filled in the accent for a [favourite](../features/saved-meals.md#favourite-meals), an outline in muted ink for the rest. A press on the star marks or clears the favourite at once, without opening the meal. A screen reader hears "Favourite, Chicken bowl" and whether it is pressed, after the row's button. Nothing moves when a star is pressed. With **Favourites** on, a meal whose star you clear stays where it is, its star empty, until you change the search, the chips, the order or the bounds, or leave the tab. A meal you archive or delete leaves the list at once. A change that cannot be saved puts the star back, and a toast says why. When the app knows the device is offline, a press changes nothing and a toast says "You are offline. Changes need a connection.". While the app asks the server for today, the stars are dimmed and take no press. A meal a press finds deleted leaves the list. Archived meals have no star to press. A favourite one shows its star.

**New meal** opens the saved meal sheet with no day, titled "New meal", so it saves only. It asks for the name, where the meal comes from and its figures per meal, as [a new meal from the log sheet](log-sheet.md#a-new-meal) does, but without Eaten or planned. The edit sheet saves an edit with **Save meal**, and the row changes in place or moves to its new place by name. At the end of its form it has **Archive meal**, or **Restore meal** for an archived meal. The press keeps the sheet open, and the button turns into the other one where it is, with focus on it. When an archive or a restore fails, the sheet's own error line says why.

**Delete**, in the sheet's footer, asks first: "Delete Chicken bowl?" with "Days it was logged on keep their figures." and **Delete**. After the delete both close, and focus moves to the next meal, else the one before, else **New meal**. What a delete does to the days that used the meal is in [archiving and deleting](../features/saved-meals.md#archiving-and-deleting).

**Archived meals**, under the meals, opens the archived list in place and closes it again. Each row opens the meal's edit sheet, with **Restore meal**, and carries **Restore** at its end. A restore that fails there says why in a toast. With none, the list says "Meals you archive appear here.".

### Foods

At rest Foods holds two lists. Your [own foods](../features/foods.md#your-own-foods) by name, under "My foods" with the person before it. Under them, "Recently scanned" with the barcode before it: the five products [you looked up by barcode](../features/foods.md#recently-scanned) most recently, newest first. Each row has its energy and protein, "165 kcal · 31.0 g protein per 100 g", and ends in a star. Neither list shows a row until both have answered, so a late one never pushes the other under your finger. While they load, each keeps one line's room under its heading. With no foods My foods says "Foods you add appear here.", and with nothing scanned Recently scanned says "Products you scan appear here.". A list that cannot be read says so in its own line: "Your foods show here once Hovimestari can reach the server." or "Your scanned products show here once Hovimestari can reach the server.".

With **Favourites** on, the two lists at rest give way to one, "Favourites": your [favourite foods](../features/foods.md#favourites), newest favourite first. With none it says "Foods you mark as favourites appear here.", and when they cannot be read, "Your favourite foods show here once Hovimestari can reach the server.". A food whose star you clear there stays where it is, its star empty, until you search, leave the chip or leave the tab. Foods has no **Filter**.

Two letters or more search [the whole catalogue](../features/foods.md#searching-for-a-food), with your own foods apart. The two lists give way to two others. "My foods" holds your own foods that match. "Other matches" holds the rest of the catalogue that matches, scanned products and Fineli foods in one list, in the order the search gives. Recently scanned does not show while you search. With **Favourites** on, both lists hold your favourites alone. A list with nothing in it says "No food matches.". **Clear search**, or **Clear search and filters** with **Favourites** on, shows only when neither list has anything. A screen reader hears one line per answer, such as "2 of your foods match. 12 other matches.". Offline the search says "Search needs a connection.", and a search that failed says "Search did not work." with **Try again**, each in place of both lists. A barcode typed or scanned shows [the barcode block](log-sheet.md#a-typed-barcode) in their place, as in the log sheet, and a product it finds opens at once.

Every food row, at rest and in a search, ends in a star: filled in the accent for a favourite, an outline in muted ink for the rest. A press on the star marks or clears the favourite at once, without opening the food. A press anywhere else on the row opens [the food](#a-food-from-the-library). The star sits at the top of the row, where a favourite's star mark sits in the log sheet's rows, and its target reaches the row's end, which on a phone is the screen's edge. Tab reaches the row, then its star. A screen reader hears the star as "Favourite, Rye bread" and whether it is pressed.

Each press follows [the favourite's rules](../features/foods.md#favourites), quick presses down the list included. A change that cannot be saved puts the star back, and a toast says why. When the app knows the device is offline, a press changes nothing and a toast says "You are offline. Changes need a connection.". While the app asks the server for today, the stars are dimmed and take no press. Nothing moves when a star is pressed. A search's rows keep their place while its answer shows, also when the search is read again, and a new search text starts from its own order. My foods stays by name and Recently scanned by the time of the scan. A food you delete, or one a press finds deleted, leaves the lists.

**New food** opens the own-food sheet, titled "New food". Saved, the sheet closes and focus goes to the new food's row in My foods. While a search shows, focus goes to the search field instead, and after a barcode that found nothing, to the barcode block's row. A row still loading takes focus once it shows, within three seconds, unless you press, type, click or move focus first.

### A food from the Library

A food opens in a tall sheet over the page, at once, on what its row shows, and its detail fills it in. The top row holds **Back**, the food's name on one line and the star. The body is [the log sheet's food view](log-sheet.md#a-food) without its log block: the name and its other language's name, the source line with **About the data**, **Copy as my food** for a Fineli or Open Food Facts food, the figures per 100 g, the portions with **Add a portion**, and for your own food **Edit food** and **Delete food**. Logging stays in the log sheet.

- **Back** closes the sheet, and focus goes back to the row that opened it, else to the search field.
- **Copy as my food** opens the own-food sheet filled in, as in the log sheet. Saved, the sheet shows your copy, and the copy joins My foods under it. After a barcode lookup, the barcode block then shows your copy.
- **Delete food** asks first. After the delete the sheet closes, and focus goes to the next row of the list it came from, else the one before, else **New food**. A delete from **Edit food** does the same.
- A star pressed offline stays as it is, and the line at the top of the body says the device is offline.
- A food deleted on another device closes the sheet and anything open over it, and leaves the lists. A toast says "This food is no longer available.", and focus goes to the search field.

For half a second after it opens the body takes no press, so the second tap of a double tap on a row presses nothing in it. **Back** and the star take a press at once.

## How it works

### Route and entry

The page is `/recipes?show=recipes|meals|foods`, the second tab of [the app shell](shell.md). It is `RecipesTab.tsx` in `apps/web/src/components/recipes/`, rendered inside Suspense since it reads the address. The recipes segment is `RecipeList.tsx` with `RecipeRow.tsx`, which draws its figures with `PerOneFiguresLine` from `components/figures/`, the line the saved meal rows draw too. The parts every segment shares are in `apps/web/src/components/library/`: the chip row `ListChips.tsx` with each segment's chips in `librarySegments.ts`, **Filter** `FilterButton.tsx`, and its sheet `FilterSheet.tsx` with the draft in `listFilterDraft.ts`. The centred clear button is `ListEmpty.tsx` in `components/ui/`. The page holds the chips, the order and the bounds and hands them to the list. The meals are `SavedMealsSection.tsx`. Foods is `useLibraryFoods.tsx` and `LibraryFoods.tsx`, built on `useFoodFinder` with its results laid out `mineFirst`, and a food opens in `FoodViewSheet.tsx` from `components/foods/`. The editor is `RecipeEditorSheet.tsx` with `IngredientRows.tsx`, `RecipeFigures.tsx`, `ProseField.tsx`, `TagField.tsx`, `NotCountedSheet.tsx`, `WrittenFields.tsx` and the draft in `recipeDraft.ts`. The picker is `IngredientPicker.tsx` with its amount view in `PickerAmountForm.tsx`, built on `useFoodFinder` as [the log sheet](log-sheet.md#route-and-entry) is.

### Layout

One column at every width, in the shell's page column. The segments are `segmentedTray` in equal thirds, 48 pixels tall. Each is drawn 42 pixels tall and pressed over the tray's whole height. The action is one `btnWide`, 48 pixels, and the search field is 48 pixels. **Filter** is a 48 pixel square, 8 pixels after the field on Recipes and Meals, and ends at the page column's edge. The rows are at least 56 pixels tall.

Measured on a production build at 320 by 568, 360 by 740, 390 by 844 and 1280 by 800, in both themes, the segments, the action, the search row and **Filter** hold their boxes to the pixel across the three segments and from loading to loaded. On Foods the field is as wide as the row. The chip row and **Filter** hold their places while a chip is pressed, while the filter sheet opens and closes, and once a filter is in force. **Filter** is 48 by 48 pixels plain, with its count, and with a count of two digits. The count hangs over the button's top right corner, outside its box, and the page never scrolls sideways for it.

On a phone the chip row is 52 pixels tall and as wide as the screen. It scrolls sideways, and a chip is cut by the screen's edge alone. At rest its first chip lines up with the search field, and scrolled to its end its last chip ends where **Filter** does. On a phone held sideways the row still reaches both edges of the screen, and at rest its first chip lines up with the search field inside the side insets. On a phone the segments, the search row, the chip row and the list's first line hold the same place on all three segments, while loading and once loaded, and through every chip, order, bound and empty state.

From `md` the chips wrap. The row grows by the lines the tags on Recipes or the sources on Meals take once they are read, from 52 to 104 pixels at 768 and 1280 in the measured data. The list under it starts lower by as much, so its top differs between segments.

A recipe row with a one-line name is 95 pixels tall at 320, 360 and 390, and its figures hold one line. In the order of the latest day it is 119 pixels tall at 320 to 430. Both heights count the 1 pixel rule under the row. The last row of a list has no rule under it, so it is 1 pixel shorter: 94 for a plain row. A recipe row's star control reaches from its 44 pixel circle's left edge to the row's end. Its glyph sits where the static star of an archived row sits. Rows with the star and without it measure the same to the pixel at 320, 375, 390 and 1280 wide, in both themes, and no row or part of the page head moves when a star is pressed, when the list is read again after it, or when the write fails. A recipe found gone takes its own row away, and the rows under it move up by that row.

Measured on a production build at 320, 375, 390, 393, 430 and 1280 wide, in both themes: a saved meal row with a one-line name and a source is 95 pixels tall at every width, and its figures hold one line with both words. An archived meal's row has **Restore** at its end, so its figures line has 158 pixels at 320, 213 at 375, 228 at 390, 231 at 393 and 268 at 430. At 320 "1480 kcal" sits over "112.5 g protein", and "420 kcal 18.0 g" keeps one line without the word. From 375 to 393 the word "protein" leaves a line that needs the room, and from 430 every line shows it.

On Foods, an own food's row is 72 or 73 pixels from 390. At 375 a food whose figures run long, such as "165 kcal · 31.0 g protein per 100 g", takes a second line for "per 100 g", and its row is 93. "60 kcal · 11.0 g protein per 100 g" keeps one line there. At 320 every own food's line takes two. A food row's star control is 48 by 44 pixels on a phone, where it runs to the screen's edge, and 44 by 44 from `md`. Its glyph sits exactly where a favourite's static star sits, and no row is taller for the star. A food's sheet starts 48 pixels down on a phone, where the log sheet's food view starts, with its drag handle. From `md` it is the centred dialog, 512 pixels wide and 16 pixels down at 1280 by 800.

On every segment **Clear search** and **Clear search and filters** sit centred in the column, their target 44 pixels tall. The target starts 32 pixels under the line box of the last line that says nothing matches. On Recipes and Meals, 20 pixels part it from **Archived recipes** or **Archived meals** under it.

The filter sheet is a [`FormSheet`](shell.md#the-sheet-primitives) as tall as its form, 516 pixels on a phone for recipes and for meals, and its body does not scroll at 320 by 568. With an emulated keyboard of 260 pixels at 320 by 568 and at 390 by 664, the field that holds focus stays in view between the title and the footer, and **Show recipes** ends 16 pixels above the keyboard. A refusal shows in a line that keeps its room, so it moves no field and no button. **Cancel** and **Show recipes** are each 136 pixels wide at 320, and both labels keep one line.

The editor is a [`FormSheet`](shell.md#the-sheet-primitives) with `size="tall"` and the `md:max-w-xl` dialog. The picker is a `BottomSheet` with `size="tall"` stacked on it, and the own-food sheet and the scanner stack on the picker, three deep. Measured on a production build, the picker's top edge holds to the pixel across its search, a food's amount and five adds, at 48 pixels down at 320 and 390 wide and 16 at 1280. With an emulated keyboard of 40 per cent of the screen and **Method** focused, **Save recipe** ends 16 pixels above the keyboard at 320 by 568 and at 390 by 844, and the method box stays above the footer.

### Data and refresh

The recipes are read once, active, then the archived ones when they open, and filtered and sorted on the device with `filterRecipes` and `sortRecipes`, as [finding a recipe](../features/recipes.md#finding-a-recipe) describes. The filter sheet computes nothing: it hands the list an order and four bounds, and the list gives them to those two functions. The list as a row left it, its order and bounds included, is kept on the browser's history entry, as [a recipe's page](recipe.md#route-and-entry) describes. Its scroll and the row's focus come back only when the recipes are there as the list first shows. A list that answers later keeps its search, chips, order and bounds and opens at its top. The meals are narrowed and sorted on the device with `filterMeals` and `sortMeals`, as [filtering in code](../features/saved-meals.md#filtering-in-code) describes. The meals list and My foods read the same cached queries as the log sheet. The Favourites list on Foods reads `GET /foods/favourites`, and a search with **Favourites** on adds `favourites=true`. Recently scanned reads `GET /foods/scanned`, and the search reads `GET /foods/search` with `own=true`. A star, a rename, a delete and a gone food reach every list Foods shows in the cache at once, through `apps/web/src/lib/foodCache.ts`. A copy or a new food saved reads the search on screen again and keeps its rows until the answer lands, so the row that opened a food is still there when it closes. A recipe save puts its answer into the lists and the recipe's page first, through `apps/web/src/lib/recipeCache.ts`, then `afterRecipeSaved` in `apps/web/src/lib/invalidation.ts` reads again what only the server knows, and the editor does not wait for those reads. Every entry write reads the recipes again, since [the latest day a recipe is on](../features/recipes.md#finding-a-recipe) follows its entries. `apps/web/src/components/recipes/tags.ts` holds the one comparison of tags on screen. An own-food edit or delete reads the recipes again, since their figures follow their foods. A meal write follows [the rules for writes from the web app](../features/saved-meals.md#writes-from-the-web-app).

### Known gaps

- A user with more than 200 own foods sees the first 200 by name.
- The Favourites list on Foods shows the 100 newest favourites.
- With **Favourites** on, a meal whose star you cleared and then renamed on the edit sheet keeps its old name in the list until you change the search, the chips, the order or the bounds, or leave the tab.
- The archived recipes are by name whatever the order chosen, and the chips and the bounds do not narrow them. The archived meals are the same.
- From `md`, the list moves down when the tags or sources load and the chip row takes a second line.
- On a phone, a chip tapped where the screen's edge cuts it is chosen but stays cut. Keyboard focus scrolls a chip into view.
- The filter sheet and the chip row have been checked in Chromium only, with an emulated keyboard and a mouse pointer.
- At 320 by 568 with a text keyboard open, the picker's **Done** rides above the keyboard and covers the barcode block's **Look up** completely. A tap there does nothing. Enter on the keyboard still looks the number up.

## Features on this page

- [Recipes](../features/recipes.md): the recipes, the archived ones, finding them by words, tags, favourites and figures, their orders, and new, edit, tags and the figures as typed.
- [Saved meals](../features/saved-meals.md): the meals with their stars, their chips and filter, the archived meals, and new, edit, archive, restore and delete.
- [Foods](../features/foods.md): the user's own foods, the products they scanned, the search with their own foods apart, the favourites alone, a food's view, star, copy, edit and delete, and the food search the picker uses.
