// ---------------------------------------------------------------------------
// keepShownRows: the one rule for a list that holds the rows it showed. The
// rows stay in the order they were shown, and each shows its latest data
// where `items` still holds it. A shown row `items` no longer holds draws
// what `gone` answers for it, or leaves when that is undefined. Rows new to
// `items` join at the end when `join` is set, so nothing above them moves.
//
// When nothing changed, the answer is `shown` itself, so a caller that keeps
// the answer in state can tell a change by identity.
// ---------------------------------------------------------------------------

export interface KeepShownOptions<T> {
  /** A shown row `items` no longer holds: what to draw for it, or undefined to let it leave. */
  gone: (row: T, id: string) => T | undefined;
  /** Rows new to `items` join at the end of the list. */
  join: boolean;
}

export function keepShownRows<T>(
  shown: readonly T[],
  items: readonly T[],
  idOf: (item: T) => string,
  { gone, join }: KeepShownOptions<T>,
): readonly T[] {
  const latest = new Map(items.map((item) => [idOf(item), item]));
  const next: T[] = [];
  const seen = new Set<string>();
  for (const row of shown) {
    const id = idOf(row);
    const drawn = latest.get(id) ?? gone(row, id);
    if (drawn === undefined) continue;
    seen.add(id);
    next.push(drawn);
  }
  if (join) for (const item of items) if (!seen.has(idOf(item))) next.push(item);
  return next.length === shown.length && next.every((row, i) => row === shown[i]) ? shown : next;
}
