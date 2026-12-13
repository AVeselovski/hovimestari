import {
  expandUpcE,
  type FavouriteFoodList,
  type FoodDetail,
  type FoodList,
  type FoodSearchResult,
  type FoodSummary,
  type Portion,
  type RecentList,
} from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { isFavouritesSearchKey, queryKeys } from "./queryKeys";

// ---------------------------------------------------------------------------
// Edits to the cached food reads, from a write's own answer. A list that is
// not on screen is only marked stale by an invalidation, and when it comes
// back it shows its cached answer until the read lands. So a write puts what
// it knows into every cached read first, and the list that comes back shows
// the new state at once. Each edit is exact: it changes a row the write
// answered, and leaves every order to the server.
// ---------------------------------------------------------------------------

/** A food as a list shows it, from its detail. */
export function summaryOf(food: FoodDetail): FoodSummary {
  const { id, source, name, otherName, per100g, isFavourite, isOwn, retired } = food;
  return { id, source, name, otherName, per100g, isFavourite, isOwn, retired };
}

/** `rows` with each row edited, in place. `null` drops the row. The same array when no row changed. */
function mapList<R extends FoodSummary>(rows: R[], edit: (row: R) => R | null): R[] {
  const next: R[] = [];
  let changed = false;
  for (const row of rows) {
    const edited = edit(row);
    if (edited !== row) changed = true;
    if (edited !== null) next.push(edited);
  }
  return changed ? next : rows;
}

function mapRows<L extends { foods: FoodSummary[] }>(
  list: L | undefined,
  edit: (row: L["foods"][number]) => L["foods"][number] | null,
): L | undefined {
  if (!list) return list;
  const foods = mapList(list.foods, edit);
  return foods === list.foods ? list : { ...list, foods };
}

/** A search's answer with the rows of every list it holds edited, in place: `own` too when the split answer has it. `null` drops the row. */
function mapSearchRows(
  result: FoodSearchResult | undefined,
  edit: (row: FoodSummary) => FoodSummary | null,
): FoodSearchResult | undefined {
  if (!result) return result;
  const foods = mapList(result.foods, edit);
  const near = mapList(result.near, edit);
  const own = result.own && mapList(result.own, edit);
  if (foods === result.foods && near === result.near && own === result.own) return result;
  return own === undefined ? { ...result, foods, near } : { ...result, foods, near, own };
}

/** The recent items with each food item's food edited, in place. `null` drops the item. */
function mapRecentFoods(
  list: RecentList | undefined,
  edit: (food: FoodSummary) => FoodSummary | null,
): RecentList | undefined {
  if (!list) return list;
  const items: RecentList["items"] = [];
  let changed = false;
  for (const item of list.items) {
    if (item.kind !== "food") {
      items.push(item);
      continue;
    }
    const food = edit(item.food);
    if (food !== item.food) changed = true;
    if (food !== null) items.push(food === item.food ? item : { ...item, food });
  }
  return changed ? { ...list, items } : list;
}

/**
 * Edits the row of food `id` in every cached search, in each of its lists,
 * the own foods, the recently scanned products, the favourites and the
 * recent items. `null` drops it. Each food list is reached by its key as a
 * prefix, so a list cached under a longer key, such as the scanned products
 * at one limit, is edited too.
 */
export function editRows(client: QueryClient, id: string, edit: <R extends FoodSummary>(row: R) => R | null): void {
  const at = <R extends FoodSummary>(row: R): R | null => (row.id === id ? edit(row) : row);
  client.setQueriesData<FoodSearchResult>({ queryKey: queryKeys.foodSearches() }, (l) => mapSearchRows(l, at));
  client.setQueriesData<FoodList>({ queryKey: queryKeys.foodOwn() }, (l) => mapRows(l, at));
  client.setQueriesData<FoodList>({ queryKey: queryKeys.foodScanned() }, (l) => mapRows(l, at));
  client.setQueriesData<FavouriteFoodList>({ queryKey: queryKeys.foodFavourites() }, (l) => mapRows(l, at));
  client.setQueryData<RecentList>(queryKeys.recents(), (l) => mapRecentFoods(l, at));
}

/** The user's own food as saved: its detail, and its row wherever a list holds it. */
export function putSavedFood(client: QueryClient, food: FoodDetail): void {
  client.setQueryData(queryKeys.foodDetail(food.id), food);
  const summary = summaryOf(food);
  editRows(client, food.id, (row) => ({ ...row, ...summary }));
}

/**
 * A new or renamed own food in the one search that must now answer it: the
 * search for exactly the food's name, when it is cached with no food that
 * held every word. Every word of it is in the name, so the food goes among
 * its foods, and leaves its near list if a rename found it there, since a
 * food is never in both. The other near foods stay under it, and the read
 * that follows settles the list. The split answer for the same text, which
 * lists own foods apart, gets the food as its `own` when that list is empty:
 * a split answer never holds an own food in `foods` or `near`. Returns the
 * keys it wrote.
 */
export function putNewFoodInSearches(client: QueryClient, food: FoodDetail): Set<string> {
  const written = new Set<string>();
  const key = queryKeys.foodSearch(food.name);
  const held = client.getQueryData<FoodSearchResult>(key);
  if (held && held.foods.length === 0) {
    client.setQueryData<FoodSearchResult>(key, {
      ...held,
      foods: [summaryOf(food)],
      near: held.near.filter((row) => row.id !== food.id),
    });
    written.add(JSON.stringify(key));
  }
  const splitKey = queryKeys.foodSearch(food.name, { own: true });
  const split = client.getQueryData<FoodSearchResult>(splitKey);
  if (split && (split.own ?? []).length === 0) {
    client.setQueryData<FoodSearchResult>(splitKey, { ...split, own: [summaryOf(food)] });
    written.add(JSON.stringify(splitKey));
  }
  return written;
}

/**
 * Finnish alphabetical order, as the server sorts the own foods and the
 * user's own portions: the name under `fi-x-icu`, where two names it holds
 * equal fall back to their code points, then the id. ICU's Finnish rules are
 * the browser's `Intl.Collator("fi")` too, so a row goes where the server
 * puts it. The read that follows settles any difference between two ICU
 * releases.
 */
const finnish = new Intl.Collator("fi");

/** Two names in the server's Finnish order: under `fi-x-icu`, then by code point where the collation holds them equal. */
export function compareNames(x: string, y: string): number {
  return finnish.compare(x, y) || (x < y ? -1 : x > y ? 1 : 0);
}

function byName(a: { name: string | null; id: string }, b: { name: string | null; id: string }): number {
  return compareNames(a.name ?? "", b.name ?? "") || (a.id < b.id ? -1 : 1);
}

/** `rows` with `row` put in, before the first row from `from` on that sorts after it, in the server's Finnish order. */
export function insertSorted<R extends { name: string | null; id: string }>(rows: R[], row: R, from = 0): R[] {
  const after = rows.findIndex((r, i) => i >= from && byName(row, r) < 0);
  const next = [...rows];
  next.splice(after === -1 ? rows.length : after, 0, row);
  return next;
}

/** A new own food in the cached own foods, at the place the server's order gives it. */
export function putNewOwnFood(client: QueryClient, food: FoodDetail): void {
  client.setQueryData<FoodList>(queryKeys.foodOwn(), (l) =>
    !l || l.foods.some((f) => f.id === food.id) ? l : { ...l, foods: insertSorted(l.foods, summaryOf(food)) },
  );
}

/**
 * A portion as saved, in the food's cached detail, at the place the server's
 * order gives it: Fineli's measures first, then the user's own by name. An
 * edit takes the old one out first, since a new name may move it.
 */
export function putPortion(client: QueryClient, foodId: string, portion: Portion): void {
  client.setQueryData<FoodDetail>(queryKeys.foodDetail(foodId), (d) => {
    if (!d) return d;
    const rest = d.portions.filter((p) => p.id !== portion.id);
    const firstOwn = rest.findIndex((p) => p.unit === null);
    return { ...d, portions: insertSorted(rest, portion, firstOwn === -1 ? rest.length : firstOwn) };
  });
}

/** A deleted portion leaves the food's cached detail. */
export function dropPortion(client: QueryClient, foodId: string, portionId: string): void {
  client.setQueryData<FoodDetail>(queryKeys.foodDetail(foodId), (d) =>
    d && d.portions.some((p) => p.id === portionId)
      ? { ...d, portions: d.portions.filter((p) => p.id !== portionId) }
      : d,
  );
}

/** A barcode's 14-digit form, and a UPC-E's as the GTIN-12 it stands for when the 8 digits are one. */
function formsOf(barcode: string): string[] {
  const upcA = barcode.length === 8 ? expandUpcE(barcode) : null;
  return upcA === null ? [barcode.padStart(14, "0")] : [barcode.padStart(14, "0"), upcA.padStart(14, "0")];
}

/** Whether two answers name the same own food under the same name, or both name none. */
function sameHolder(a: FoodDetail["ownFoodWithBarcode"], b: FoodDetail["ownFoodWithBarcode"]): boolean {
  if (a == null || b == null) return a == b;
  return a.id === b.id && a.name === b.name;
}

/**
 * Which of the user's own foods holds `barcode` (`holder`), or none (null),
 * written into every cached detail of a product that holds it in any form
 * (`barcodeInOwnFood` and `ownFoodWithBarcode`), so Copy as my food reads the
 * change, and the name its form shows, before the detail's read lands. A
 * rename of that own food writes its new name the same way. That read settles
 * it, also in the rare case it reads a UPC-E the server does not.
 */
export function putBarcodeOwned(
  client: QueryClient,
  barcode: string,
  holder: { id: string; name: string } | null,
): void {
  const forms = new Set(formsOf(barcode));
  const owned = holder !== null;
  for (const [key, detail] of client.getQueriesData<FoodDetail>({ queryKey: queryKeys.foodDetails() })) {
    if (detail === undefined || detail.source === "user" || detail.barcode === null) continue;
    if (!formsOf(detail.barcode).some((f) => forms.has(f))) continue;
    if (detail.barcodeInOwnFood === owned && sameHolder(detail.ownFoodWithBarcode, holder)) continue;
    client.setQueryData<FoodDetail>(key, { ...detail, barcodeInOwnFood: owned, ownFoodWithBarcode: holder });
  }
}

/** A food that is gone: its detail is dropped, and its row leaves every list. */
export function dropFood(client: QueryClient, id: string): void {
  client.removeQueries({ queryKey: queryKeys.foodDetail(id), exact: true });
  editRows(client, id, () => null);
}

/**
 * A favourite mark, in place. The star flips in the detail and in every row
 * that shows the food, the recent items and the recently scanned products
 * included, and no list is put in a new order, so the list under
 * the thumb never moves. The favourites list gains the food at its top,
 * newest first, or loses it. A search of favourites only loses it too, and
 * gains nothing, since only the server knows whether the food matches.
 * `previous` puts back a row at the place it held.
 */
export function putFavourite(
  client: QueryClient,
  food: FoodSummary,
  on: boolean,
  previous?: { index: number; row: FavouriteFoodList["foods"][number] },
): void {
  const id = food.id;
  client.setQueryData<FoodDetail>(queryKeys.foodDetail(id), (d) => (d ? { ...d, isFavourite: on } : d));
  const flip = <R extends FoodSummary>(row: R): R =>
    row.id === id && row.isFavourite !== on ? { ...row, isFavourite: on } : row;
  client.setQueriesData<FoodList>({ queryKey: queryKeys.foodOwn() }, (l) => mapRows(l, flip));
  client.setQueriesData<FoodList>({ queryKey: queryKeys.foodScanned() }, (l) => mapRows(l, flip));
  client.setQueriesData<FoodSearchResult>({ queryKey: queryKeys.foodSearches() }, (l) => mapSearchRows(l, flip));
  // A cached search of favourites only follows both kinds of mark: a cleared one is dropped here, so the food does
  // not flash back when the search shows again, and a set one is read again through `afterFavourite`'s stale mark,
  // since only the server knows where it ranks. Each half alone leaves the other kind wrong. A list on screen still
  // holds the row its person pressed (useHeldMembership).
  if (!on)
    client.setQueriesData<FoodSearchResult>(
      { queryKey: queryKeys.foodSearches(), predicate: (q) => isFavouritesSearchKey(q.queryKey) },
      (l) => mapSearchRows(l, (row) => (row.id === id ? null : row)),
    );
  client.setQueryData<RecentList>(queryKeys.recents(), (l) => mapRecentFoods(l, flip));
  client.setQueriesData<FavouriteFoodList>({ queryKey: queryKeys.foodFavourites() }, (l) => {
    if (!l) return l;
    const rest = l.foods.filter((f) => f.id !== id);
    if (!on) return rest.length === l.foods.length ? l : { ...l, foods: rest };
    if (rest.length !== l.foods.length) return l;
    if (previous) {
      const foods = [...rest];
      foods.splice(Math.min(previous.index, foods.length), 0, previous.row);
      return { ...l, foods };
    }
    const detail = client.getQueryData<FoodDetail>(queryKeys.foodDetail(id));
    const row = { ...food, isFavourite: true, lastAmount: detail?.lastAmount ?? null };
    return { ...l, foods: [row, ...rest] };
  });
}

/** Where food `id` sits in the cached favourites, to put it back there. */
export function favouriteRowOf(
  client: QueryClient,
  id: string,
): { index: number; row: FavouriteFoodList["foods"][number] } | undefined {
  const foods = client.getQueryData<FavouriteFoodList>(queryKeys.foodFavourites())?.foods ?? [];
  const index = foods.findIndex((f) => f.id === id);
  return index === -1 ? undefined : { index, row: foods[index] };
}
