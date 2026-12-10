import { useQueries, type QueryKey } from "@tanstack/react-query";

/**
 * Keeps `keys` in the cache without reading them or rendering on their
 * answers. Each key gets an observer that never fetches and is told of no
 * change, so the cache does not collect the query while a screen is away
 * from it, such as a list under a view in a sheet, and the host never renders
 * because an answer landed.
 *
 * What a kept query is not:
 * - Not read again. A query whose only observers are kept ones counts as
 *   disabled, and a refetch skips it, also one with `refetchType: "all"`.
 *   An invalidation only marks it stale, and it is read once a screen that
 *   reads it shows again.
 * - Not safe from removal. It counts as inactive, so
 *   `removeQueries({ type: "inactive" })` still removes it.
 */
export function useKeptQueries(keys: readonly QueryKey[]): void {
  useQueries({ queries: keys.map((queryKey) => ({ queryKey, enabled: false, notifyOnChangeProps: [] })) });
}
