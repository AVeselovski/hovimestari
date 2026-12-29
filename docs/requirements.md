# Hovimestari requirements

**This file is the source of truth for what Hovimestari must do.** It belongs to Artur. Agents reference it often and never edit it without explicit permission from Artur. When the code or a request drifts from it, an agent reports the drift with proposed replacement wording, and Artur decides.

Every requirement has a stable ID so designs, tests and feature docs can cite it. The format is `FR-AREA-NN` for functional requirements and `NFR-AREA-NN` for non-functional ones, for example `FR-AUTH-01` or `NFR-PERF-02`. An ID is never reused once retired.

## 1. Scope

In scope: a hosted web app, installable on a phone, in which a signed-in user sets calorie and protein targets, logs what they eat, keeps recipes with computed nutrition figures, plans days against the targets, builds a grocery list from the plan, and may connect their own AI assistant.

Deliberately out of scope:

- **Nutrition advice.** The app never computes, suggests or judges targets, and never recommends what to eat for a weight, a goal or a condition.
- **Inference run by the app.** The app calls no language model. It holds no model provider keys and bills nobody for AI.
- **Chat in the app.**
- **Prices, budgets and cost estimates.**
- **Live grocery store data.** No product catalogue, no availability and no basket integration. The app links out to a store's own search.
- **Weight, body measurement and training tracking.**
- **Native app store apps.** The app is a web app that installs to the home screen.
- **Recipe discovery.** The app holds the user's own library. It has no public recipe catalogue and no social features.

## 2. Users and roles

- **User.** A person with an account. Everything they create belongs to them alone: targets, foods they added, saved meals, recipes, days, grocery lists and connections.
- **Connected assistant.** An AI assistant acting for one user through a key that user made. A key reads, or reads and writes. An assistant never has more access than its key, and never reaches another user's data.

There is no shared space between users and no administrator role in the app.

## 3. Functional requirements

### 3.1 Targets

- **FR-TGT-01**: The system shall let a user set a daily calorie range as a lower and an upper bound in kilocalories.
- **FR-TGT-02**: The system shall let a user set a daily protein range as a lower and an upper bound in grams, and shall treat the lower bound as a floor the day should reach.
- **FR-TGT-03**: The system shall ask a new user for both ranges when they first open the app, and shall let them go on without setting any.
- **FR-TGT-04**: The system shall offer no default, example or computed value for a target. The fields for new targets start empty. Opening an existing change shows that change's own targets.
- **FR-TGT-05**: The system shall refuse a range whose lower bound is above its upper bound, and a bound that is zero or negative.
- **FR-TGT-06**: The system shall let a user change the targets at any time, taking effect from a date the user picks, today by default.
- **FR-TGT-07**: The system shall measure each day against the targets in force on that day. Targets apply from their start date until the next change starts. A day before the first start date has no targets and is shown without ranges.

### 3.2 Foods

- **FR-FOOD-01**: The system shall hold a food catalogue in which every food has energy in kilocalories and protein, carbohydrates and fat in grams, per 100 g.
- **FR-FOOD-02**: The system shall include the Fineli foods in the catalogue for every user.
- **FR-FOOD-03**: The system shall let a user search the catalogue by name in Finnish and in English, and shall match partial words.
- **FR-FOOD-04**: The system shall let a user add a food of their own with a name and the four values per 100 g, and optionally a barcode. The user may start it from a Fineli or Open Food Facts food, with that food's values and portions, and change them before saving. The food it starts from does not change.
- **FR-FOOD-05**: The system shall let a user edit and delete a food they added. Foods from Fineli and from Open Food Facts are read-only.
- **FR-FOOD-06**: The system shall hold named portions for a food where they are known, such as one egg or one tub, each with its weight in grams, and shall let a user add portions to any food.
- **FR-FOOD-07**: The system shall show where a food's figures come from: Fineli, Open Food Facts or the user.
- **FR-FOOD-08**: The system shall let a user mark a food as a favourite.
- **FR-FOOD-09**: The system shall let a user narrow the foods they browse or search in the library to their favourites.

### 3.3 Days and entries

- **FR-DAY-01**: The system shall keep one day per calendar date per user, holding a list of entries.
- **FR-DAY-02**: The system shall support four kinds of entry: a food with a weight in grams, a recipe with a number of servings, a saved meal with a count, and an estimate with a name and typed-in figures.
- **FR-DAY-03**: The system shall show for each day two totals of energy, protein, carbohydrates and fat: what has been eaten, and what the day comes to if everything planned is eaten too.
- **FR-DAY-04**: The system shall show for each day where both totals stand against the calorie range and the protein range, as figures and as a visual gauge that tells eaten from planned. An untracked day shows both totals with no position.
- **FR-DAY-05**: The system shall let a user add, edit, move to another day, copy to another day and remove an entry.
- **FR-DAY-06**: The system shall accept entries on any date, past or future.
- **FR-DAY-07**: The system shall keep the totals of a past day unchanged when a food, recipe or saved meal used on it is later edited or deleted. An entry the user attaches to a batch takes that batch's figures, and a change to a batch works out the figures of every entry from it again, on any day, from its foods as they are then.
- **FR-DAY-08**: The system shall show a week at a glance, with each day's totals against the targets. It shall show which days are untracked.
- **FR-DAY-09**: The system shall compute every figure it shows from stored food values. The only figures typed in are a saved meal's and an estimate's totals and a user's own food's values per 100 g.
- **FR-DAY-10**: The system shall give every entry one of two states, planned or eaten. An entry added through quick logging is eaten. An entry added to a plan is planned.
- **FR-DAY-11**: The system shall let a user mark a planned entry as eaten in one tap, and mark everything planned on a day as eaten in one action.
- **FR-DAY-12**: The system shall let a user change the amount of a planned entry as they mark it eaten, and turn an eaten entry back to planned.
- **FR-DAY-13**: The system shall leave a planned entry planned until the user marks it eaten or removes it, and shall show on a past day which entries were never marked.
- **FR-DAY-14**: The system shall let a user add an estimate for a meal whose contents are unknown, such as a restaurant dinner, with a name, the four figures and an optional note, without saving it to any library.
- **FR-DAY-15**: The system shall mark an estimate as an estimate wherever it appears, and shall show on a day's totals that they include one.
- **FR-DAY-17**: The system shall let a user mark any day as untracked, and take the mark off again. An untracked day keeps its entries and shows both totals, with no position against the targets and no gap, and counts in no average. The system shall never mark a day as untracked by itself, nor suggest it.

### 3.4 Quick logging

- **FR-LOG-01**: The system shall let a user add a food to today from the main screen by searching, picking a food and giving an amount.
- **FR-LOG-02**: The system shall accept the amount in grams or as a number of named portions, and shall show the resulting figures before the user confirms.
- **FR-LOG-03**: The system shall offer the user's recent foods, favourite foods and saved meals before they type anything.
- **FR-LOG-04**: The system shall remember the last amount a user logged for a food and offer it the next time.
- **FR-LOG-05**: The system shall let a user log a recent or favourite item again with its last amount in one action.

### 3.5 Barcode scanning

- **FR-SCAN-01**: The system shall let a user scan a product barcode with the phone camera wherever they search for a food: in the logging flow, when adding a recipe ingredient, and in the library.
- **FR-SCAN-02**: The system shall look the barcode up among the user's own foods first, then in Open Food Facts.
- **FR-SCAN-03**: The system shall show the product found with its figures per 100 g and let the user adjust the amount before logging it.
- **FR-SCAN-04**: The system shall keep a product found in Open Food Facts as a food, so that the next scan and the next search find it without a new lookup.
- **FR-SCAN-05**: The system shall, when no product is found, or its figures are incomplete or cannot all be right, let the user keep that barcode on a food of their own: a new one with the values from the label, a new one named or copied after searching by name, or one they already have. A shop's own number, which can change from pack to pack, such as on a weighed pack, is not kept with the food.
- **FR-SCAN-06**: The system shall let a user type a barcode by hand where a camera is unavailable or refused.
- **FR-SCAN-07**: The system shall list, outside the logging flow, the Open Food Facts products a user or their connected assistant looked up by barcode most recently, scanned or typed, so they can be found again without a search.

### 3.6 Saved meals

- **FR-MEAL-01**: The system shall let a user save a meal with a name and its total energy, protein, carbohydrates and fat, as read from a label or a menu.
- **FR-MEAL-02**: The system shall let a user log a saved meal to any day and reuse it without retyping.
- **FR-MEAL-03**: The system shall let a user edit, archive and delete a saved meal.
- **FR-MEAL-04**: The system shall let a user tag a saved meal with where it comes from, such as a delivery service, and filter by that tag.
- **FR-MEAL-05**: The system shall let a user mark a saved meal as a favourite, and shall list favourite meals first where saved meals are offered for logging.
- **FR-MEAL-06**: The system shall let a user narrow their saved meals to favourites, to one source, and to figures per meal within bounds, and sort them by name, by protein per meal or by calories per meal.
- **FR-MEAL-07**: The system shall let a user give a saved meal an optional description.

### 3.7 Recipes

- **FR-REC-01**: The system shall let a user create a recipe with a name, a number of servings, a cooking time, ingredients, instructions, notes and an optional cover image.
- **FR-REC-02**: The system shall require each ingredient to either point at a food with a weight in grams, or be marked as not counted, as for water and seasoning.
- **FR-REC-03**: The system shall let an ingredient carry a cooking amount and unit for display, such as two cloves, alongside its weight in grams.
- **FR-REC-04**: The system shall compute a recipe's energy, protein, carbohydrates and fat per serving from its counted ingredients, and shall not accept typed-in totals for a recipe.
- **FR-REC-05**: The system shall show a recipe's figures per serving and for the whole recipe.
- **FR-REC-06**: The system shall let a user view a recipe scaled to another number of servings, with amounts and figures following.
- **FR-REC-07**: The system shall let a user edit, duplicate, archive and delete a recipe.
- **FR-REC-08**: The system shall let a user search and filter their recipes by name, by tag and by figures per serving, such as protein at or above a value.
- **FR-REC-09**: The system shall let a user tag recipes with their own tags and mark recipes as favourites.
- **FR-REC-10**: The system shall record when a recipe was last put on a day, and let the user sort by it.
- **FR-REC-11**: The system shall let a user log a recipe as made: for one cook, change the amount of any ingredient, leave one out, add one, swap its food, and change the number of servings the cook gave.
- **FR-REC-12**: The system shall compute the figures of a cook logged as made from its changed ingredients, and shall leave the recipe as written.
- **FR-REC-13**: The system shall let a user change a logged batch, its day, its ingredients and the servings it gave, and shall apply the change to every entry that comes from that batch, eaten or planned, on any day, and to no entry from another batch.
- **FR-REC-14**: The system shall show on an entry that it differs from its recipe, and let the user save the changed version as a new recipe.

### 3.8 The gap and suggestions

- **FR-GAP-01**: The system shall show for a day the gap after everything eaten and planned: the protein still needed to reach the floor, and the calories left before the lower and the upper bound of the range. An untracked day has no gap.
- **FR-GAP-02**: The system shall show, on any day that has a gap, a list of recipes, saved meals and the favourite foods the user has eaten, from the user's own library and less what the user left out, ranked by how well adding them closes it, without the user asking.
- **FR-GAP-03**: The system shall never suggest something that takes the day above the upper calorie bound, unless the user asks to see those too.
- **FR-GAP-04**: The system shall show for each suggestion the amount it proposes and what the day's totals would become.
- **FR-GAP-05**: The system shall let a user add a suggestion to the day's plan in one tap, change its amount first, or ignore it.
- **FR-GAP-06**: The system shall rank and fill by a fixed rule that the app documents, with no model. Among items that fit equally well it prefers the one used least recently, so the plan varies.
- **FR-GAP-07**: The system shall treat an empty day and a day with entries the same way, so that planning from zero and planning around fixed meals are the same action.
- **FR-GAP-08**: The system shall offer a separate action that fills the days the user selects: for each selected day it proposes a set of planned entries from the user's library that closes that day's gap, leaving every existing entry in place. An untracked day cannot be selected.
- **FR-GAP-09**: The system shall show a proposed fill before it is applied, and let the user accept it, swap any one item for an alternative, remove an item, or ask for a different proposal.
- **FR-GAP-10**: The system shall, when it proposes a recipe on more than one of the selected days, say so plainly, so that the user can decline the repeat.
- **FR-GAP-11**: The system shall say plainly when the user's library cannot close a day's gap, and propose the closest it can.
- **FR-GAP-12**: The system shall let a user leave kinds of item, and saved meals from chosen sources, out of the gap's list and out of every fill, and keep that choice on every device and for a connected assistant. Anything the user has not left out, such as a source added later, is listed.

### 3.9 Grocery list

- **FR-GROC-01**: The system shall build a grocery list from the recipes planned in a date range the user picks.
- **FR-GROC-02**: The system shall buy whole recipes by default. For each planned recipe the list starts from the smallest number of full batches that covers the planned servings, shows the servings it buys for, and lets the user change that number up or down.
- **FR-GROC-03**: The system shall merge ingredients that point at the same food into one line, adding amounts in the same unit and listing amounts in different units side by side.
- **FR-GROC-04**: The system shall leave not-counted ingredients on the list by name, so that seasoning is still bought.
- **FR-GROC-05**: The system shall group the list by aisle, in the walking order of a store, and sort by name within an aisle.
- **FR-GROC-06**: The system shall let a user add items by hand, and remove or change any line.
- **FR-GROC-07**: The system shall let a user tick lines off, and keep the ticks across devices until the list is cleared.
- **FR-GROC-08**: The system shall give each line a link that opens the user's chosen store's search for that item, and shall support S-kaupat first.
- **FR-GROC-09**: The system shall let a user copy the list as plain text.

### 3.10 Connected AI

- **FR-AI-01**: The system shall let a user create a named connection key for an AI assistant in settings.
- **FR-AI-02**: The system shall let the user choose the key's access, read only or read and write, and its lifetime, with a shorter maximum lifetime for a key that can write.
- **FR-AI-03**: The system shall show a key once, at creation, and store only a hash of it.
- **FR-AI-04**: The system shall list a user's connections with their name, access, expiry and last use, and let the user revoke one at once.
- **FR-AI-05**: The system shall limit how many live keys a user can hold.
- **FR-AI-06**: The system shall expose to a connected assistant, over the Model Context Protocol, the user's targets, days with totals and gaps and whether they are untracked, the food catalogue search, saved meals, recipes and grocery list.
- **FR-AI-07**: The system shall let an assistant with a writing key add foods of the user's own, create and edit saved meals and recipes, add, change, move and remove entries of every kind on days, as planned or as eaten, log a recipe as made, mark entries eaten, and change the user's targets, and mark days as untracked and take the mark off.
- **FR-AI-08**: The system shall hold an assistant to the same rules as the app's own screens. A recipe from an assistant needs every ingredient pointed at a food or marked as not counted, and the app computes its figures.
- **FR-AI-09**: The system shall keep the account and the connections out of an assistant's reach.
- **FR-AI-10**: The system shall record every change an assistant makes, with the connection's name and the time, and show the record to the user.
- **FR-AI-11**: The system shall make a repeated write with the same request key apply once, so that an assistant's retry does not duplicate an entry.
- **FR-AI-12**: The system shall limit how fast a key can write.
- **FR-AI-13**: The system shall give the assistant the rules for reading the app's figures, including that nothing the app returns is nutrition advice, that the assistant should quote figures and not recompute them, and that a figure the assistant judged from a photo or a description goes in as an estimate.
- **FR-AI-14**: The system shall show the user ready-made setup steps for connecting common assistants with their new key.
- **FR-AI-15**: The system shall revoke every connection a user made when that user changes or resets their password.
- **FR-AI-16**: The system shall let the operator switch connected AI off, and switch its writing off, for the whole deployment.
- **FR-AI-17**: The system shall let an assistant with a writing key ask to delete a recipe, a saved meal or one of the user's own foods, and shall delete nothing on an assistant's request until the user has approved that deletion.

### 3.11 Authentication and account

- **FR-AUTH-01**: The system shall let a person sign up and sign in with an email address and a password.
- **FR-AUTH-02**: The system shall let a person sign up and sign in with a Google account, on a deployment that has Google configured.
- **FR-AUTH-03**: The system shall keep a user signed in across visits and let them sign out, on one device or on all.
- **FR-AUTH-04**: The system shall let a user reset a forgotten password through a link sent by email, on a deployment that has email configured, without revealing whether an address has an account.
- **FR-AUTH-05**: The system shall let a signed-in user link and unlink Google and add or remove a password, and shall never remove their last way in.
- **FR-AUTH-06**: The system shall rate limit sign-in, sign-up and password reset.
- **FR-AUTH-07**: The system shall let a user delete their account and everything in it.
- **FR-AUTH-08**: The system shall let the operator limit sign-up to a list of email addresses, or open it to anyone. A sign-up from an address not on the list is refused, by password and by Google alike. Signing in is never limited by the list.

### 3.12 Settings

- **FR-SET-01**: The system shall let a user choose the language food names are shown in, Finnish or English.
- **FR-SET-02**: The system shall let a user choose the grocery store their list links to.
- **FR-SET-03**: The system shall let a user choose between a light and a dark theme, or follow the device.

## 4. Non-functional requirements

- **NFR-UX-01**: Visual and interaction quality is part of correctness. A feature that works but looks or feels rough is not done.
- **NFR-UX-02**: The phone is the primary surface. Every screen is designed for a phone held in one hand first and widened for larger screens second.
- **NFR-UX-03**: Logging a recent or favourite food takes at most three taps from opening the app.
- **NFR-UX-04**: Light and dark themes are both first-class.
- **NFR-UX-05**: The interactive pieces that are hard to get right on a phone come from an established, accessible component library and are not built by hand: sheets that slide up from the bottom with a drag handle, dialogs, menus, pickers, comboboxes and toasts. Building one by hand needs a stated reason.
- **NFR-UX-06**: The app feels native on a phone. Sheets follow the finger, nothing jumps when the keyboard opens, and no tap lands on the wrong thing.
- **NFR-UX-07**: The app has no advertising and no gamification: no streaks, badges, points, celebrations or prompts to come back. It never interrupts the user to ask for attention.
- **NFR-ADV-01**: No screen, message, suggestion or tool response states or implies what a user's targets or intake should be. The app reports figures against the user's own targets and attaches no judgement.
- **NFR-ADV-02**: The app shows that it is not a source of nutrition or medical advice, where targets are set and in the rules given to an assistant.
- **NFR-ADV-03**: A target an assistant sets is the user's own assistant acting for the user. The app applies it under the same rules as a target typed on screen, records it under the connection's name and adds no view of its own.
- **NFR-AI-01**: The app runs no model inference and stores no model provider credentials.
- **NFR-AI-02**: Every figure an assistant reads comes from the same service the app's own screen reads, so the two can never disagree.
- **NFR-AI-03**: Every feature a user can reach on screen ships with its assistant tools in the same change, unless the requirement keeps it out of an assistant's reach.
- **NFR-SEC-01**: A user can read and change only their own data. Every query is scoped to the signed-in user or to the key's user.
- **NFR-SEC-02**: Passwords are stored hashed with a slow hash. Refresh tokens and connection keys are stored only as hashes.
- **NFR-SEC-03**: The refresh token is never readable by JavaScript in the browser.
- **NFR-SEC-04**: No log line holds a key, a password, a token or the arguments of an assistant's call.
- **NFR-PRIV-01**: What a user eats is personal data. It is used for nothing but showing it back to that user and to the assistants they connected.
- **NFR-PRIV-02**: Deleting an account removes its data from the live database at once.
- **NFR-PWA-01**: The app installs to the home screen on iOS and Android and opens without browser chrome.
- **NFR-PWA-02**: The app shell loads without a network connection and says plainly when it is offline.
- **NFR-PERF-01**: Food search answers fast enough to feel instant while typing on a phone connection.
- **NFR-DATA-01**: The app credits Fineli and Open Food Facts as their licences require, and never implies that either endorses it.
- **NFR-COPY-01**: Interface copy is in English. Food names follow the user's food-name language.

## 5. Data and integrations

- **Fineli.** The open data release is loaded into the food catalogue by a repeatable import. A new release is loaded the same way and keeps food identities stable, so entries and recipes keep pointing at the same food.
- **Open Food Facts.** Looked up by barcode from the backend, one product at a time, at the moment a user scans. Products found are kept in the catalogue.
- **Grocery stores.** Search links only. The app builds a link to the store's own search page and calls no store system.
- **Email.** Password reset mail goes through a transactional email service.
- **Google.** Sign-in only.
- **Images.** Recipe cover images are stored by the app and served only to their owner.
- **Retention.** Days, recipes and foods are kept until the user deletes them or their account.

## MVP scope and later

The feature catalog lists what is built today. This section says what is planned. The build order within the MVP is in `docs/design/pivot-plan.md`.

| Area             | MVP                                                                                                      | Later                                                                                                             |
| ---------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Targets          | Calorie and protein ranges, dated changes                                                                | Optional carbohydrate and fat ranges, with the user choosing which targets to track. Different targets by weekday |
| Foods            | Fineli catalogue, own foods, portions, favourites                                                        | More open food databases                                                                                          |
| Days and logging | Entries of four kinds, planned and eaten states, both totals, gauge, week view, quick logging, estimates | Meal slots within a day, usual items that appear on every day as planned                                          |
| Barcode scanning | Camera scan, Open Food Facts lookup, label entry                                                         | Scanning several products in a row                                                                                |
| Saved meals      | Create, log, tag by source                                                                               | Import of a delivery service's menu                                                                               |
| Recipes          | Editor, computed figures, scaling, tags, cover image, logging a cook as made                             | Sharing a recipe by link                                                                                          |
| The gap          | Gap figures, an automatic ranked list per day, filling selected days with a proposal the user can adjust | Preferences such as dislikes and appliances                                                                       |
| Grocery list     | From planned recipes, aisles, ticks, S-kaupat links                                                      | K-Ruoka and Lidl links, recurring staples                                                                         |
| Connected AI     | Keys, read and write tools for every MVP feature, change record                                          | Assistant access to preferences                                                                                   |
| Account          | Password and Google sign-in, reset, delete account                                                       | A shared household, data export                                                                                   |
| App              | Installable PWA with an offline shell                                                                    | Offline reading of today and the grocery list, a store app wrapper                                                |
