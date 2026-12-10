/**
 * The items with the favourites first, then the rest, each group in the
 * order `items` has: the log sheet's order for recipes and saved meals.
 */
export function favouritesFirst<T>(items: readonly T[], isFavourite: (item: T) => boolean): T[] {
  return [...items.filter((item) => isFavourite(item)), ...items.filter((item) => !isFavourite(item))];
}
