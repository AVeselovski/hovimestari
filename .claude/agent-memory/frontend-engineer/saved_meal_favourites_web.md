---
name: Saved meal favourites, web half
description: Gotchas from the S5b meal star slice: refetch masking rollbacks, remount reads, the meal view's star source, the held key choice
type: project
---

- **A rollback test must hold the lists' reads.** `afterLast` reads the lists once the mark settles, and the fake server answers the old state, so a `putBack` that writes nothing still passes. Set `getSavedMeals` to a never-settling promise before rejecting the write, then assert the star. Seen: the first refusal tests passed with `putBack` emptied.
- **A list remounted in a test refetches.** The test client's staleTime is 0: Back from a view remounts My meals, which reads the fake server while the mark is still out, and the row draws the old mark in the place the cache gave it. Hold the list reads before the press when a test looks at the list mid-mark.
- **The meal view's star reads the cache.** `view.meal` is a snapshot taken when the row opened it. `useMealViewStar` reads both cached lists (observers with `enabled: false` and the lists' own query options, never a stub `queryFn`, which TanStack could adopt for a refetch).
- **Library Meals stars hold no key.** A held key would put a meal saved from New meal at the end instead of its place by name. S6b adds the key with the Favourites chip. Why: owner asked for no row to move, and the list is by name.
- **Destructuring away a field trips `no-unused-vars` in tests** even with a `_` prefix. Use `const x: Partial<T> = make(); delete x.field;`.
