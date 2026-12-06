# Grocery list screen (G3a)

What the code does not show, from building the Groceries tab and its tick outbox.

## Gotchas that cost a round trip

- **TanStack's onlineManager starts online.** v5 listens only to `online`/`offline` events and never reads `navigator.onLine` at start. A page loaded offline therefore fails its first read (no pause), and the browser's `online` event changes nothing for TanStack, so no refetch on reconnect. `GroceriesTab` reads `useOnlineStatus()` (navigator) like DayTab, shows the offline notice on a failed read while offline, and refetches itself when the browser comes back. Test: spy `navigator.onLine` false, reject with `new AxiosError("Network Error", "ERR_NETWORK")`, then flip and dispatch `online`.
- **A provider in the signed-in layout breaks suites that mock the shell.** `connectionReveal.test.tsx` renders `(app)/layout.tsx` with `AppShell` mocked as a pass-through. The outbox provider calls `useToast`, which needs the shell's `ToastProvider`. The mock now wraps children in the real `ToastProvider`. The summary called that suite "load-sensitive"; it was this, and it failed alone too. Run a failing suite alone before calling it flaky.
- **The orphan-key sweep resolves keys per file.** A translator passed across files (`words.t`) makes its keys unreachable to the sweep. Give each component its own `useTranslations`, and wrap callbacks that outlive a render (mutation callbacks) as small functions in a ref (`copyRef`), not a ref to `t` called with a key elsewhere. With `t` in a ref, read it as `const t = tRef.current;` inside the callback: the sweep matches `t("key")`, never `tRef.current("key")`. Run the orphan suite after any translator refactor.
- **Form sheets hold the height they opened at.** Text that appears later (the new-list warning) lands in the scrolled body, below the fold. Reserve its room from the start (`min-h-18`, three lines at 320). Measured: 68 px at 320 to 390, 44 px at 1280.
- **The shell's offline strip pushes `<main>` down 37 px.** Measure boxes against `<main>`'s scrolled content (`main.getBoundingClientRect().top - main.scrollTop`), never the window: `<main>` is the only scroll container, and the strip is the shell's, not the page's.
- **The row wash is on the body's `::before`.** Read `getComputedStyle(body, "::before")` for the press wash and its width.
- **Grocery batches are whole.** To lapse a ticked line in a seed, plan a whole batch more (a recipe's full servings), or the need does not grow.
- **Own foods land in Other.** A seed spreads them across aisles with `PATCH /groceries/list/:id/lines { key, aisle }`.

- **Focus after Put back can land on a node about to unmount.** Left off goes away with its last line, after the new read renders. Aim at the summary only while the list holds more than one line, else at the restored row's tick.
- **`CSS.escape` may be missing in jsdom.** Find a row by `dataset.groceryLine === key` over the list, not by an escaped selector.
- **`pkill -f` missed a `next start` here, and `ss` is not installed.** Find servers with `ps -eo pid,lstart,cmd` and kill by pid before starting another on the same port.

## Decisions

- The waiting cue shows only on a `stalled` entry (offline, or failed once and waiting to retry), so an online tick never flashes it. The owner's reviewer asked for this in the G3a fix batch.
- The retry loop lives inside the observer's `mutationFn` (`retry: false`), so a 401 retries, a superseded press is never sent, and the `online` event wakes the sleep at once.

- The outbox provider sits inside `AppShell` (not above it), so its toasts render.
- Rows have no change control in G3a. The store link is the row's end control. The next slice adds the change control after it.
- The scratch scripts for this slice (seed, measure, lapse, offline, sheetfit) live in the session scratchpad only.
- **A context value that holds a version redraws every reader, `memo` or not.** Keep stable things (the outbox, `press`) in one context and the version in another, and read the version only where a count is shown.
- **A focus target armed by "the render after the write" needs a mark of which render.** TanStack notifies observers after a timer, so the write's answer renders after the `await` returns. Compare the shown list to `client.getQueryData(...)` taken after the write.
- **The backend's migrations need a UTF8 database**: `createdb -E UTF8 -T template0`. On the default template `db:migrate` fails with no message behind its spinner.
