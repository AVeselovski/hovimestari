import { releaseHeldLists } from "@/components/log/heldList";
import {
  averageOfDays,
  type Day,
  type DaySummaryList,
  type FoodDetail,
  type Me,
  type Portion,
  type Recipe,
  type SavedMeal,
  type TargetChange,
} from "@hovimestari/types";
import { matchQuery, onlineManager, type Query, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { daySummaryOf } from "./daySummary";
import {
  dropFood,
  dropPortion,
  putBarcodeOwned,
  putNewFoodInSearches,
  putNewOwnFood,
  putPortion,
  putSavedFood,
} from "./foodCache";
import { dropMeal, putMeal, putNewMeal, takeMealOutOf } from "./mealCache";
import { forgetSeen } from "./pendingIds";
import { isFavouritesSearchKey, isSplitSearchKey, queryKeys } from "./queryKeys";
import { dropRecipe, moveRecipe, putRecipe } from "./recipeCache";
import { refresh } from "./refreshReads";
import { settledWithin } from "./settledWithin";
import { putSavedChange } from "./targetsCache";

// ---------------------------------------------------------------------------
// What each write makes stale, in one place, so a screen never guesses which
// reads to refresh. One function per kind of write. Later steps add theirs.
//
// Every refresh first cancels the reads still on their way. A read that left
// before the write was stored answers the old state, and an invalidation
// joins a running read instead of starting a new one while the query holds
// no data yet. So a write that answers while the first read is out (the
// device's time zone at app start does, often) would leave that old answer
// in place. Cancelled first, the read that follows always starts after the
// write.
// ---------------------------------------------------------------------------

// The connections list's refreshes live beside the list's cache, and are named here with the rest.
export {
  afterActivityOpened,
  afterConnectionCreated,
  afterConnectionCreateFailed,
  afterConnectionRevoked,
} from "./connectionInvalidation";

/**
 * After an account change: a sign-in method added or removed, Google linked
 * or the password changed. A write that answers the account puts it in the
 * cache at once, and the read is refreshed either way.
 */
export async function afterAccountChange(client: QueryClient, me?: Me): Promise<void> {
  await refresh(client, [queryKeys.me()], me);
}

/** How long a page that returns to a day waits for that day's new answer, at most. */
export const RETURN_WAIT_MS = 2000;

/**
 * After a targets change is saved or removed: the targets read and every day, which answers the targets in force and the
 * positions against them. The days are read even off screen. Targets change in Settings or the first run, where no day
 * is shown, and a day only marked stale would open with the old targets and change height as its read lands. A day
 * that only an entry write put in the cache has no read of its own, and stays marked stale.
 *
 * `returnTo` is the day a page is about to show, the first-run page opened again from that day, and `saved` the change
 * it stored. The saved change goes into the cached targets at once. The promise then waits for the targets and that one
 * day only, so the page leaves as soon as the day can open with its new answer. It waits `RETURN_WAIT_MS` at most, and
 * not at all while the device is offline. Online, when the day has no new answer by then, its old one is dropped, so it
 * opens on its loading frame, laid out from the new targets, and never shows the old targets as current. Offline it
 * keeps its held answer, entries and all, whose row the saved change already sets, until the connection returns. The other days are
 * read all the same, without waiting for them, since a person may hold many.
 */
export async function afterTargetsChange(
  client: QueryClient,
  { returnTo, saved }: { returnTo?: string; saved?: TargetChange } = {},
): Promise<void> {
  const edit = saved ? () => putSavedChange(client, saved) : undefined;
  const withRead = (query: Query) => typeof query.options.queryFn === "function";
  if (returnTo === undefined) {
    await refresh(client, [queryKeys.targets(), queryKeys.days(), queryKeys.suggestions()], undefined, edit);
    await client.refetchQueries({ queryKey: queryKeys.days(), type: "inactive", predicate: withRead });
    return;
  }
  const shown = queryKeys.day(returnTo);
  const answersBefore = client.getQueryState(shown)?.dataUpdateCount;
  const isShown = (query: Query) => matchQuery({ queryKey: shown, exact: true }, query);
  const reads = (async () => {
    await refresh(client, [queryKeys.targets(), queryKeys.days(), queryKeys.suggestions()], undefined, edit);
    // The shown day's read leaves first, so it never queues behind the others for a connection.
    const read = client.refetchQueries({ queryKey: shown, exact: true, type: "inactive", predicate: withRead });
    void client.refetchQueries({
      queryKey: queryKeys.days(),
      type: "inactive",
      predicate: (query) => withRead(query) && !isShown(query),
    });
    await read;
  })();
  await settledWithin(reads, RETURN_WAIT_MS);
  const state = client.getQueryState(shown);
  const answered = state !== undefined && state.status === "success" && state.dataUpdateCount !== answersBefore;
  // Offline the held answer stays, entries and all: the read waiting for the
  // connection replaces it, and the cached targets already hold the change.
  if (state !== undefined && !answered && onlineManager.isOnline()) {
    await client.resetQueries({ queryKey: shown, exact: true });
  }
}

/**
 * After the food-name language changes: the account, and every food name,
 * which the server answers in it, also inside a day's entries and recent
 * items. A food read not on screen is dropped, so no list can come back in
 * the old language while its read is out.
 */
export async function afterFoodNameLanguageChange(client: QueryClient, me: Me): Promise<void> {
  client.removeQueries({ queryKey: queryKeys.foods(), type: "inactive" });
  await refresh(
    client,
    [
      queryKeys.me(),
      queryKeys.foods(),
      queryKeys.days(),
      queryKeys.log(),
      queryKeys.suggestions(),
      queryKeys.groceries(),
    ],
    me,
  );
}

/** After the grocery store is chosen: the account, and the list, whose lines link to that store or to none. */
export async function afterGroceryStoreChange(client: QueryClient, me: Me): Promise<void> {
  await refresh(client, [queryKeys.me(), queryKeys.groceries()], me);
}

/** After the device's time zone is stored: the account, and "today", which every targets and day read answers. */
export async function afterTimeZoneChange(client: QueryClient, me: Me): Promise<void> {
  // Writes still out were sent in the old zone: their answers no longer go into the cache.
  zoneChanges.set(client, zoneEpoch(client) + 1);
  await refresh(client, [queryKeys.me(), queryKeys.targets(), queryKeys.days(), queryKeys.suggestions()], me);
}

/**
 * Cancels every food read, makes the write's edits to the cache, then reads
 * again what the edits could not settle. The edits go in once the cancel has
 * settled, so no read that left before the write is still out to answer
 * over them.
 */
async function editFoods(client: QueryClient, edit: () => void, refetch: () => Promise<unknown>): Promise<void> {
  await client.cancelQueries({ queryKey: queryKeys.foods() });
  edit();
  await refetch();
}

/** How a save changed the user's own food. */
export type OwnFoodChange = "added" | "renamed" | "edited";

/**
 * After the user's own food is saved. Its answer goes into its detail and
 * into its row in every cached list at once, so a list that comes back shows
 * the new name and figures before its read lands. Every food read is then
 * read again, for an order a new name changes.
 *
 * A new food goes into the cached own foods at its place in their order. A
 * new name changes which searches find the food, for a new food and a
 * renamed one alike. A search that found nothing for exactly the new name
 * gets the food as its one result. Every other cached search is dropped
 * when off screen, and read afresh when on it, so none can come back with
 * the food where it no longer matches or without it where it now does.
 */
export async function afterOwnFoodSaved(client: QueryClient, food: FoodDetail, change: OwnFoodChange): Promise<void> {
  await editFoods(
    client,
    () => {
      // The barcode it held before, as its cached detail says, is no longer one of the user's own.
      const before = client.getQueryData<FoodDetail>(queryKeys.foodDetail(food.id))?.barcode ?? null;
      if (before !== null && before !== food.barcode) putBarcodeOwned(client, before, null);
      // With its name, so a copy's form names the food a scan finds, a renamed one by its new name.
      if (food.barcode !== null) putBarcodeOwned(client, food.barcode, { id: food.id, name: food.name });
      putSavedFood(client, food);
      if (change === "added") putNewOwnFood(client, food);
      if (change === "edited") return;
      const written = putNewFoodInSearches(client, food);
      const other = (q: { queryKey: QueryKey }) => !written.has(JSON.stringify(q.queryKey));
      client.removeQueries({ queryKey: queryKeys.foodSearches(), type: "inactive", predicate: other });
      // A plain search on screen (the log sheet's, the picker's) shows nothing until its new answer lands. A split
      // search on screen (the Library's) keeps its rows while it reads again, here and in the refetch below: the
      // Library's food view sits over them, and the row it was opened from takes focus back when it closes.
      void client.resetQueries({
        queryKey: queryKeys.foodSearches(),
        type: "active",
        predicate: (q) => other(q) && !isSplitSearchKey(q.queryKey),
      });
    },
    () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.foods() }),
        // Read at once, also while not on screen, for its order. While a log sheet view covers the lists, only
        // disabled observers keep them (`useKeepLogLists`), so this marks them stale and the read waits for Back.
        // `putNewOwnFood` has already put the food in its place, so Back shows it either way.
        change === "added" && client.invalidateQueries({ queryKey: queryKeys.foodOwn(), refetchType: "all" }),
        // Its planned entries from today on take its new values, and so do the recipes that use it.
        change !== "added" && afterFoodChangeOnDays(client),
        change !== "added" && client.invalidateQueries({ queryKey: queryKeys.recipes() }),
      ]),
  );
}

/**
 * After a food is deleted, or turns out to be gone: its detail is dropped
 * and its row leaves every cached list at once, so no list can offer it
 * again, an open list that holds its rows too (`releaseHeldLists`). The rest
 * is read again.
 */
export async function afterFoodGone(client: QueryClient, id: string): Promise<void> {
  await editFoods(
    client,
    () => {
      const gone = client.getQueryData<FoodDetail>(queryKeys.foodDetail(id));
      if (gone?.source === "user" && gone.barcode !== null) putBarcodeOwned(client, gone.barcode, null);
      dropFood(client, id);
      releaseHeldLists(client);
    },
    () =>
      Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.foods() }),
        afterFoodChangeOnDays(client),
        // A recipe line on it now reads "This food was deleted.".
        client.invalidateQueries({ queryKey: queryKeys.recipes() }),
      ]),
  );
}

/**
 * After a portion is saved: the answered portion goes into the food's cached
 * detail at once, a new one added and an edited one replaced, then the
 * detail is read again.
 */
export async function afterPortionSaved(client: QueryClient, foodId: string, portion: Portion): Promise<void> {
  const key = queryKeys.foodDetail(foodId);
  await editFoodDetail(client, key, () => putPortion(client, foodId, portion));
}

/**
 * After a portion is deleted, or found gone: it leaves the food's cached
 * detail at once, so it can no longer be opened, then the detail is read
 * again.
 */
export async function afterPortionDeleted(client: QueryClient, foodId: string, portionId: string): Promise<void> {
  const key = queryKeys.foodDetail(foodId);
  await editFoodDetail(client, key, () => dropPortion(client, foodId, portionId));
}

/** Cancels the detail's read on its way, makes the edit, and reads the detail again. */
async function editFoodDetail(client: QueryClient, key: QueryKey, edit: () => void): Promise<void> {
  await client.cancelQueries({ queryKey: key, exact: true });
  edit();
  // A favourite's amount in a portion weighs what the portion weighs now, so the suggestions are read again too.
  await Promise.all([
    client.invalidateQueries({ queryKey: key, exact: true }),
    client.invalidateQueries({ queryKey: queryKeys.suggestions() }),
  ]);
}

/**
 * After the last favourite mark out, of any food, has settled: the details of
 * the foods marked and the favourites list, for the figures only the server
 * knows, such as the last amount. The searches, the own foods and the
 * recently scanned keep their order: the marks already flipped their stars
 * in place (`putFavourite`), and a list read again now would re-rank under
 * the thumb.
 */
export async function afterFavourite(client: QueryClient, foodIds: readonly string[]): Promise<void> {
  await refresh(client, [
    ...foodIds.map((id) => queryKeys.foodDetail(id)),
    queryKeys.foodFavourites(),
    queryKeys.suggestions(),
  ]);
  // A cached search of favourites only follows both kinds of mark: a set one is read again here, the next time the
  // search shows and never under the thumb, since only the server knows where it ranks, and a cleared one was already
  // dropped by `putFavourite`, so it does not flash back while that read runs. Each half alone leaves the other wrong.
  await client.invalidateQueries({
    queryKey: queryKeys.foodSearches(),
    predicate: (q) => isFavouritesSearchKey(q.queryKey),
    refetchType: "none",
  });
}

/**
 * After a barcode lookup found a food: it goes into its cached detail, so
 * the food view opens on it with no read, and the recently scanned products
 * are read again, since their order changed. When the lookup made the food
 * visible to this user, every cached search is stale, since a search by
 * name now finds it. Searches on their way are cancelled first, so none
 * answers from before the lookup.
 */
export async function afterBarcodeFound(client: QueryClient, food: FoodDetail, newlyVisible: boolean): Promise<void> {
  client.setQueryData(queryKeys.foodDetail(food.id), food);
  // Every lookup that found a product moves it to the top of the recently scanned, so that list reads again when
  // it is next on screen.
  void client.invalidateQueries({ queryKey: queryKeys.foodScanned() });
  if (!newlyVisible) return;
  await client.cancelQueries({ queryKey: queryKeys.foodSearches() });
  await client.invalidateQueries({ queryKey: queryKeys.foodSearches() });
}

// ---------------------------------------------------------------------------
// Days and logging. A write answers every day it changed, so the answer goes
// into the cache first and the reads that follow only settle what it could
// not: ranges, recent items and last amounts.
// ---------------------------------------------------------------------------

/**
 * After an entry write. Each answered day goes into the cache under its own
 * date, after the reads still out for it are cancelled, so a read that left
 * before the write cannot land after it. The answers carry `today`, which
 * `TodayProvider` reads from the cache. When the answer holds no day for the
 * date on screen (a mark that changed nothing answers no days), that day is
 * read again, so the row shows what the server holds. An answered day whose
 * `today` is older than the app's (`appToday`) was answered before midnight,
 * so its `relation`, `unmarkedCount` and positions are stale (an empty
 * reading loses its position once its day is past): it is read again too. Then
 * the ranges, recent items, saved meals, favourites and food details, whose
 * last amounts follow eaten entries, and the recipes, whose latest day follows
 * their entries. Before that, each answered day also goes
 * into every cached range that holds its date (`putDaysInRanges`), so a week
 * never shows a day's old figures while its read is out.
 *
 * Resolves once the answered days are in the cache, and gives the reads that
 * follow as `settled`: a write's toast and its row's state never wait for an
 * unrelated read.
 */
export async function afterEntryWrite(
  client: QueryClient,
  days: readonly Day[],
  shownDate?: string,
  appToday?: string | null,
  sentInZone?: number,
): Promise<{ settled: Promise<void> }> {
  // Sent before the account's zone changed: its days, and the today they
  // carry, are the old zone's. They are read again instead.
  const oldZone = sentInZone !== undefined && sentInZone !== zoneEpoch(client);
  await Promise.all(days.map((d) => client.cancelQueries({ queryKey: queryKeys.day(d.date), exact: true })));
  if (!oldZone) for (const day of days) client.setQueryData(queryKeys.day(day.date), day);
  // An add whose answer was lost earlier is in one of these days: its id is let go.
  for (const day of days) forgetSeen(client, day);
  await putDaysInRanges(client, days, oldZone);
  const reread = shownDate !== undefined && !days.some((d) => d.date === shownDate) ? [queryKeys.day(shownDate)] : [];
  const stale = oldZone
    ? days.map((d) => queryKeys.day(d.date))
    : appToday
      ? days.filter((d) => d.today < appToday).map((d) => queryKeys.day(d.date))
      : [];
  const settled = refresh(client, [
    ...reread,
    ...stale,
    queryKeys.dayRanges(),
    queryKeys.log(),
    queryKeys.savedMeals(),
    queryKeys.foodFavourites(),
    queryKeys.foodDetails(),
    // The latest day a recipe is on moves with every add, removal, restore, move
    // and copy of one of its entries. A removal's answer no longer holds the
    // entry, so the write cannot say whether a recipe was touched: every cached
    // recipe read is read again, which is none away from the Library.
    queryKeys.recipes(),
    // The day's gap and the uses that order its suggestions moved.
    queryKeys.suggestions(),
    // The grocery list counts the planned recipe servings.
    queryKeys.groceries(),
  ]);
  return { settled };
}

/**
 * Writes each answered day, without its entries, into every cached range that
 * holds its date, so a week's row equals that day's own summary from the
 * moment the write answers. The range's average day is computed again over
 * its patched days with `averageOfDays`, the server's own computation, so the
 * average row equals the rows as they do.
 *
 * It cancels every range read first, so a read that left before the write
 * cannot answer after the patch and write the older week over it. Invalidate
 * does not read an unobserved range again (a week read ahead), so that old
 * answer would then count as fresh. Inside `afterEntryWrite` the refresh's
 * own cancel follows, but only after this function returns. This cancel
 * closes that gap, and keeps the function safe when called on its own.
 *
 * A range with no data yet is left alone, and its read answers the new state.
 * With `oldZone` the days belong to the account's old time zone and nothing
 * is written: the refresh reads the ranges again.
 */
export async function putDaysInRanges(client: QueryClient, days: readonly Day[], oldZone = false): Promise<void> {
  await client.cancelQueries({ queryKey: queryKeys.dayRanges() });
  if (oldZone || days.length === 0) return;
  const byDate = new Map(days.map((d) => [d.date, daySummaryOf(d)]));
  client.setQueriesData<DaySummaryList>({ queryKey: queryKeys.dayRanges() }, (range) => {
    if (range === undefined) return undefined;
    if (!range.days.some((d) => byDate.has(d.date))) return range;
    const patched = range.days.map((d) => byDate.get(d.date) ?? d);
    return { ...range, days: patched, average: averageOfDays(patched) };
  });
}

/**
 * After days were marked untracked, or the mark was taken off. The answered
 * days go into the cache and into every cached range, whose average is worked
 * out again (`putDaysInRanges`). Then the ranges are read again, as after an
 * entry write: the patch cancels a range's read and takes away its mark to be
 * read again, and it knows only the answered days. An open week sheet reads
 * once behind its patched figures. A range no screen shows is only stale.
 * Besides them only a day's own suggestions follow the mark, because an
 * untracked day has no gap. So nothing else is read again.
 *
 * The suggestions are marked stale with no read while the day has no gap: the
 * list is still on screen until the next paint takes it away, and a read for
 * it would be thrown away. A day with a gap again reads them once, as its
 * list shows.
 *
 * As after an entry write, an answer from before a time-zone change stays out
 * of the cache and its days and ranges are read again, and a day answered
 * under an older today than the app's (`appToday`) is read again. The first
 * waits for those reads, so the row shows what was set until the day says it.
 */
export async function afterDaysMarked(
  client: QueryClient,
  days: readonly Day[],
  sentInZone: number,
  appToday?: string | null,
): Promise<void> {
  const dayKeys = days.map((d) => queryKeys.day(d.date));
  if (sentInZone !== zoneEpoch(client)) {
    await refresh(client, [...dayKeys, queryKeys.dayRanges(), queryKeys.suggestions()]);
    return;
  }
  await Promise.all([
    ...dayKeys.map((queryKey) => client.cancelQueries({ queryKey, exact: true })),
    ...days.map((d) => client.cancelQueries({ queryKey: queryKeys.suggestionsOn(d.date) })),
  ]);
  for (const day of days) {
    client.setQueryData(queryKeys.day(day.date), day);
    // An add whose answer was lost earlier is in one of these days: its id is let go.
    forgetSeen(client, day);
  }
  await putDaysInRanges(client, days);
  void client.invalidateQueries({ queryKey: queryKeys.dayRanges() });
  for (const day of days) {
    const queryKey = queryKeys.suggestionsOn(day.date);
    void client.invalidateQueries({ queryKey, refetchType: day.gap === null ? "none" : "active" });
    if (appToday && day.today < appToday) {
      void client.invalidateQueries({ queryKey: queryKeys.day(day.date), exact: true });
    }
  }
}

/**
 * After an add that could not confirm: no answer came, it timed out or the
 * server faulted, so it may have landed. Its day and the ranges are read
 * again, so an entry that did land shows with both totals at once. The
 * recent items, and with `meal`, for a "Save and log", the saved meals, are
 * only marked stale: they are lists the open log sheet shows, and a read now
 * could move a row under the finger that presses again. They are read once
 * the sheet has closed (`prefetchLogLists`), so the next open shows them. One
 * read: a read that fails is not tried again from here.
 *
 * The recipes are marked stale too: an add of a recipe's entry that did land
 * moved the latest day that recipe is on. Nothing is read now. A recipe's
 * page and the Library read again when they next show.
 */
export async function afterAddUnconfirmed(client: QueryClient, date: string, meal = false): Promise<void> {
  const lists = [queryKeys.log(), ...(meal ? [queryKeys.savedMeals()] : [])];
  // A list read already out answers the state before the add, and would clear the mark as it lands.
  await Promise.all(lists.map((queryKey) => client.cancelQueries({ queryKey })));
  await Promise.all([
    refresh(client, [queryKeys.day(date), queryKeys.dayRanges(), queryKeys.suggestions(), queryKeys.groceries()]),
    ...[...lists, queryKeys.recipes()].map((queryKey) => client.invalidateQueries({ queryKey, refetchType: "none" })),
  ]);
}

/**
 * After a fill's Add to plan that could not confirm: no answer came, so it
 * may all have landed. Each day of the proposal is read again, with the
 * ranges and the suggestions, so entries that did land show at once. The
 * recipes are only marked stale, since a recipe's latest day may have moved.
 * The sheet keeps its ids, so the same press sent again adds nothing twice.
 */
export async function afterPlanUnconfirmed(client: QueryClient, dates: readonly string[]): Promise<void> {
  await Promise.all([
    refresh(client, [
      ...[...new Set(dates)].map((date) => queryKeys.day(date)),
      queryKeys.dayRanges(),
      queryKeys.suggestions(),
    ]),
    client.invalidateQueries({ queryKey: queryKeys.recipes(), refetchType: "none" }),
  ]);
}

/**
 * After a batch that could not confirm: no answer came, so it may have
 * landed. Also when an entry whose batch was to change has moved to another
 * batch or is gone, so its day on screen is out of date. Each day one of its servings is on is read again, with the
 * ranges, so servings that did land show with the batch's figures. The
 * recent items and the recipes are only marked stale, as after an add that
 * could not confirm. The batch keeps its id, so the same press sent again
 * writes nothing twice.
 */
export async function afterCookUnconfirmed(client: QueryClient, dates: readonly string[]): Promise<void> {
  await client.cancelQueries({ queryKey: queryKeys.log() });
  await Promise.all([
    refresh(client, [
      ...[...new Set(dates)].map((date) => queryKeys.day(date)),
      queryKeys.dayRanges(),
      queryKeys.suggestions(),
      queryKeys.groceries(),
    ]),
    ...[queryKeys.log(), queryKeys.recipes()].map((queryKey) =>
      client.invalidateQueries({ queryKey, refetchType: "none" }),
    ),
  ]);
}

/** How many times the account's time zone changed, per client. */
const zoneChanges = new WeakMap<QueryClient, number>();

/**
 * The account's time zone, as a count of its changes. An entry write takes it
 * when it is sent and gives it to `afterEntryWrite`, which leaves an answer
 * from before a zone change out of the cache.
 */
export function zoneEpoch(client: QueryClient): number {
  return zoneChanges.get(client) ?? 0;
}

/** The entry writes still out, per date, and whether two of them overlapped on it. */
const writesOut = new WeakMap<QueryClient, Map<string, { count: number; overlapped: boolean }>>();

/**
 * Before an entry write is sent: counts it against each date it may answer.
 * Two writes out at once on one date can answer in either order, and the
 * older answer, landing last, would put back the older day. So when the last
 * of overlapping writes on a date settles, that day is read again once. Call
 * the function it returns when the write has settled, its answer in the cache
 * or failed.
 */
export function beginEntryWrite(client: QueryClient, dates: readonly string[]): () => void {
  let byDate = writesOut.get(client);
  if (!byDate) {
    byDate = new Map();
    writesOut.set(client, byDate);
  }
  const own = [...new Set(dates)];
  for (const date of own) {
    const out = byDate.get(date) ?? { count: 0, overlapped: false };
    if (out.count > 0) out.overlapped = true;
    out.count += 1;
    byDate.set(date, out);
  }
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    for (const date of own) {
      const out = byDate.get(date);
      if (!out) continue;
      out.count -= 1;
      if (out.count > 0) continue;
      byDate.delete(date);
      if (out.overlapped) void client.invalidateQueries({ queryKey: queryKeys.day(date), exact: true });
    }
  };
}

/**
 * After the server's today moved to a new date: every day answered under the
 * old today holds an old `relation`, `unmarkedCount` and positions (an empty
 * reading loses its position once its day is past), so every day and every
 * targets read is read again. So is every list of suggestions: yesterday has
 * no gap any more, and every item's nearest use moved by a day.
 */
export async function afterDayChange(client: QueryClient): Promise<void> {
  await refresh(client, [queryKeys.targets(), queryKeys.days(), queryKeys.suggestions(), queryKeys.groceries()]);
}

/**
 * After the user's own food changed or went away: its planned entries from
 * today on take its new values, and a hidden food leaves recent items.
 */
export async function afterFoodChangeOnDays(client: QueryClient): Promise<void> {
  await refresh(client, [queryKeys.days(), queryKeys.log(), queryKeys.suggestions(), queryKeys.groceries()]);
}

// ---------------------------------------------------------------------------
// Saved meals. A write's answer goes into the lists in place first, so a row
// never moves under the thumb, then the lists are read again for what only
// the server knows: a new meal's place in the Finnish order, last counts.
// ---------------------------------------------------------------------------

/** Cancels the saved meal and log reads on their way, makes the edit, and reads `keys` again. */
async function editMeals(client: QueryClient, edit: () => void, keys: readonly QueryKey[]): Promise<void> {
  await Promise.all([queryKeys.savedMeals(), queryKeys.log()].map((queryKey) => client.cancelQueries({ queryKey })));
  edit();
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}

/**
 * After a new meal is saved without logging: its answer goes into the active
 * meals at its place by name, then the lists are read again. Resolves once
 * the meal is in the cache, so the sheet that saved it can close after, and
 * gives the read as `settled`. Also, with no answer, after a "Save meal" that
 * could not confirm, which may have landed. A "Save and log" that could not
 * confirm is an add (`afterAddUnconfirmed`).
 */
export async function afterSavedMealCreated(
  client: QueryClient,
  meal?: SavedMeal,
): Promise<{ settled: Promise<void> }> {
  await client.cancelQueries({ queryKey: queryKeys.savedMeals() });
  if (meal) putNewMeal(client, meal);
  const settled = Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.savedMeals() }),
    client.invalidateQueries({ queryKey: queryKeys.suggestions() }),
  ]).then(() => {});
  return { settled };
}

/**
 * After a meal is edited: the answer replaces its row in place in both lists
 * and the recent items. Its planned entries from today on took the new
 * figures, so the days are read again, and the log for its rows. Also, with
 * no answer, after an edit that could not confirm, which may have landed.
 */
export async function afterSavedMealChange(client: QueryClient, meal?: SavedMeal): Promise<void> {
  await editMeals(client, () => meal && putMeal(client, meal), [
    queryKeys.savedMeals(),
    queryKeys.days(),
    queryKeys.log(),
    queryKeys.suggestions(),
  ]);
}

/**
 * After a meal is archived or restored: it leaves the list it was in, in
 * place. The lists and the recent items are read again, which leave an
 * archived meal out of recent items.
 */
export async function afterSavedMealArchived(client: QueryClient, id: string, archived: boolean): Promise<void> {
  await editMeals(client, () => takeMealOutOf(client, id, !archived), [
    queryKeys.savedMeals(),
    queryKeys.log(),
    queryKeys.suggestions(),
  ]);
}

/**
 * After the last favourite mark of any meal out has settled: both lists are
 * read again, for the rest of what they show. A meal has no read of its own,
 * so the meals marked (`ids`) are read with the lists.
 */
export async function afterMealFavourite(client: QueryClient, _ids: readonly string[]): Promise<void> {
  await refresh(client, [queryKeys.savedMealList(false), queryKeys.savedMealList(true)]);
}

/** After a meal is deleted, or found gone: it leaves both lists and the recent items, in place. */
export async function afterSavedMealGone(client: QueryClient, id: string): Promise<void> {
  const drop = (): void => {
    dropMeal(client, id);
    // An open list that holds its rows lets the meal go too.
    releaseHeldLists(client);
  };
  await editMeals(client, drop, [queryKeys.savedMeals(), queryKeys.days(), queryKeys.log(), queryKeys.suggestions()]);
}

// ---------------------------------------------------------------------------
// Recipes. A write's answer goes into the lists and the recipe's page first,
// so a row never moves under the thumb and the page shows the save at once,
// then the reads that follow settle what only the server knows.
// ---------------------------------------------------------------------------

/**
 * Cancels the recipe reads on their way, makes the edit, and starts reading
 * `keys` again. Resolves once the edit is in the cache, and gives the reads
 * that follow as `settled`: a sheet closes, and a toast shows, on the answer,
 * never on an unrelated read.
 */
async function editRecipes(
  client: QueryClient,
  edit: () => void,
  keys: readonly QueryKey[],
): Promise<{ settled: Promise<void> }> {
  await client.cancelQueries({ queryKey: queryKeys.recipes() });
  edit();
  const settled = Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))).then(() => {});
  // A failed read shows in its own view. Nothing waits on this promise by default.
  settled.catch(() => {});
  return { settled };
}

/**
 * After a recipe is saved, new or edited: the answer goes into its page and
 * its row at once. An edit took its planned entries from today on to the new
 * figures, so the days are read again, and the log for its rows.
 */
export function afterRecipeSaved(
  client: QueryClient,
  recipe: Recipe,
  created: boolean,
): Promise<{ settled: Promise<void> }> {
  return editRecipes(
    client,
    () => putRecipe(client, recipe),
    created
      ? [queryKeys.recipeList(false), queryKeys.suggestions()]
      : [queryKeys.recipes(), queryKeys.days(), queryKeys.log(), queryKeys.suggestions(), queryKeys.groceries()],
  );
}

/** After a recipe is archived or restored: it moves between the two lists in place, and both are read again. */
export function afterRecipeArchived(
  client: QueryClient,
  id: string,
  archived: boolean,
): Promise<{ settled: Promise<void> }> {
  return editRecipes(client, () => moveRecipe(client, id, archived), [
    queryKeys.recipes(),
    queryKeys.log(),
    queryKeys.suggestions(),
    queryKeys.groceries(),
  ]);
}

/**
 * After the last favourite mark out has settled: the lists and the pages of
 * the recipes marked are read again, for the rest of what they show.
 */
export async function afterRecipeFavourite(client: QueryClient, ids: Iterable<string>): Promise<void> {
  await refresh(client, [
    queryKeys.recipeList(false),
    queryKeys.recipeList(true),
    ...[...ids].map((id) => queryKeys.recipeDetail(id)),
  ]);
}

/**
 * After a recipe is deleted, or found gone: it leaves both lists and the
 * recent items in place, an open log sheet's held lists too
 * (`releaseHeldLists`), and the lists are read again. Its page is only marked stale, never read
 * now: the page it was deleted from is still leaving, and a read would show
 * it as gone on its way out. An entry's Open recipe reads it afresh.
 */
export async function afterRecipeGone(client: QueryClient, id: string): Promise<void> {
  const drop = (): void => {
    dropRecipe(client, id);
    // An open list that holds its rows lets the recipe go too.
    releaseHeldLists(client);
  };
  const { settled } = await editRecipes(client, drop, [
    queryKeys.recipeList(false),
    queryKeys.recipeList(true),
    queryKeys.log(),
    queryKeys.suggestions(),
    queryKeys.groceries(),
  ]);
  await settled;
  await client.invalidateQueries({ queryKey: queryKeys.recipeDetail(id), exact: true, refetchType: "none" });
}
