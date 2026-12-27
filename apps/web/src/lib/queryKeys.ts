// ---------------------------------------------------------------------------
// Every query key, from one factory, so a read and its invalidation can
// never spell a key two ways. One key family per area. Later steps add
// theirs here.
// ---------------------------------------------------------------------------

export const queryKeys = {
  /** The signed-in user. */
  me: () => ["me"] as const,
  /** Which sign-in providers this deployment offers. */
  providers: () => ["providers"] as const,
  /**
   * The targets in force today, every change and the user's today. No date
   * in the key: the first-run gate reads it, and a key that changed at
   * midnight would put the gate back into a pending state.
   */
  targets: () => ["targets"] as const,
  /** Every food read. A food-name language change and every food write refresh them all. */
  foods: () => ["foods"] as const,
  /**
   * The search results for one query, keyed by `foodSearchKey(q)`. With `own`, the answer that lists the person's
   * own foods apart (the Library's search), under the same prefix, marked `"own"` at index 3. A filter the split
   * search gains goes after `"own"`, so `isSplitSearchKey` still knows the key.
   */
  foodSearch: (q: string, options?: { own: true; favourites?: boolean }) =>
    options?.own
      ? options.favourites === true
        ? (["foods", "search", foodSearchKey(q), "own", "favourites"] as const)
        : (["foods", "search", foodSearchKey(q), "own"] as const)
      : (["foods", "search", foodSearchKey(q)] as const),
  /** Every cached search, for a write that changes what a row shows. */
  foodSearches: () => ["foods", "search"] as const,
  /** One food with its portions. */
  foodDetail: (id: string) => ["foods", "detail", id] as const,
  /** The user's favourites. */
  foodFavourites: () => ["foods", "favourites"] as const,
  /** The user's own foods. */
  foodOwn: () => ["foods", "own"] as const,
  /** Every cached list of the products the user looked up by barcode, for a write that changes what a row shows. */
  foodScanned: () => ["foods", "scanned"] as const,
  /** The products the user looked up by barcode most recently, at most `limit`. */
  foodScannedList: (limit: number) => ["foods", "scanned", limit] as const,

  // Days and logging -------------------------------------------------------
  /** Every day read: one day and the ranges. */
  days: () => ["days"] as const,
  /**
   * One day, always by a concrete date, never "today": one cache entry per
   * day, so a write's answered day lands in exactly one place, and midnight
   * changes the key instead of leaving yesterday under a key named today.
   */
  day: (date: string) => ["days", "day", date] as const,
  /** Every cached range of day summaries (the week sheet reads under it). */
  dayRanges: () => ["days", "range"] as const,
  /** The day summaries from `from` to `to`, both included: a week in the week sheet. */
  dayRange: (from: string, to: string) => ["days", "range", from, to] as const,
  /** Every food detail, for a write that changes what any of them shows, such as a last amount. */
  foodDetails: () => ["foods", "detail"] as const,
  /** Every log read: recent items live under it. */
  log: () => ["log"] as const,
  /** The recent items the log sheet offers to log again. */
  recents: () => ["log", "recents"] as const,
  /** Every saved meal read. */
  savedMeals: () => ["savedMeals"] as const,
  /** The active saved meals, or the archived ones. */
  savedMealList: (archived: boolean) => ["savedMeals", "list", archived] as const,

  // The gap ----------------------------------------------------------------
  /** Every list of suggestions. Any write that changes a day, the library or the targets drops them all. */
  suggestions: () => ["suggestions"] as const,
  /** Every list of suggestions for one day. Marking the day untracked, or taking the mark off, changes no other day's. */
  suggestionsOn: (date: string) => ["suggestions", date] as const,
  /**
   * The suggestions for one day, with or without the items past the upper
   * bound, under one choice of what the list leaves out (`leftOutKey`).
   */
  suggestionList: (date: string, includeOver: boolean, leftOut: string) =>
    ["suggestions", date, includeOver, leftOut] as const,
  /**
   * What else fits in place of one item of a fill's proposal, for one open of
   * the swap sheet. Its own family, never refreshed by a write: each open
   * asks for the proposal on screen then.
   */
  fillAlternatives: (open: number) => ["fillAlternatives", open] as const,

  // Recipes ----------------------------------------------------------------
  /** Every recipe read. */
  recipes: () => ["recipes"] as const,
  /** The active recipes, or the archived ones. */
  recipeList: (archived: boolean) => ["recipes", "list", archived] as const,
  /** One recipe with its lines. */
  recipeDetail: (id: string) => ["recipes", "detail", id] as const,
  /** One logged batch, read fresh before its sheet opens to change it. */
  cook: (id: string) => ["cooks", id] as const,

  // Groceries --------------------------------------------------------------
  /** Every grocery read. Any write that changes the plan, a recipe, a food or the store drops it. */
  groceries: () => ["groceries"] as const,
  /** The person's one grocery list. */
  groceryList: () => ["groceries", "list"] as const,

  // Connected AI -----------------------------------------------------------
  /** The user's connections and what the server offers. Never a key: the list answer holds none. */
  connections: () => ["connections"] as const,
  /**
   * One connection's record of changes, page by page, as one open of the
   * Activity sheet read it. Its own family, not under `connections`, so a read
   * of the list never reads every page of an open record again. Each open has
   * its own entry, so an open starts from the newest page and never shows
   * pages an earlier open read.
   */
  connectionChanges: (id: string, open: number) => ["connectionChanges", id, open] as const,
};

/**
 * A search query as the cache keys it and the request sends it: trimmed and
 * lower-cased. The server lower-cases and folds accents before it matches,
 * so "Rahka" and "rahka" answer the same and share one cache entry. The
 * client folds no further, so two queries the server reads alike may still
 * have two entries.
 */
export function foodSearchKey(q: string): string {
  return q.trim().toLowerCase();
}

/**
 * Whether a cached search key is the split answer's, which lists the person's
 * own foods apart. Only the marker is read, never the length, so a filter
 * added after `"own"` keeps the key a split one.
 */
export function isSplitSearchKey(key: readonly unknown[]): boolean {
  return key[0] === "foods" && key[1] === "search" && key[3] === "own";
}

/** Whether a cached search key is a split search of the person's favourites only. */
export function isFavouritesSearchKey(key: readonly unknown[]): boolean {
  return isSplitSearchKey(key) && key[4] === "favourites";
}
