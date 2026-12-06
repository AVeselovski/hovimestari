import { TickOutboxProvider } from "@/components/groceries/TickOutboxProvider";
import { shownTick, useTick } from "@/components/groceries/useTick";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { setGroceryTicks } from "@/lib/api/groceries";
import { groceryListQuery } from "@/lib/queryOptions";
import type { GroceryList, GroceryTicksBody } from "@hovimestari/types";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { act, within } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import type { ReactElement } from "react";
import { TEST_USER } from "../../../__tests__/helpers/auth";
import { keyOf, LIST_ID } from "./groceryFixtures";

// ---------------------------------------------------------------------------
// The screen the tick outbox suites drive: rows through `useTick`, the list
// read through its query, and helpers to read what was sent and stored.
// Each suite mocks `@/lib/api/groceries` and `@/contexts/AuthContext` itself.
// ---------------------------------------------------------------------------

export const ONION = keyOf("onion");
export const GARLIC = keyOf("garlic");
export const OTHER_USER = { ...TEST_USER, id: "5c0ffee0-0000-4000-8000-000000000009" };

/** The lines of the shown list as rows: each a checkbox, its waiting cue and the list's waiting count. */
export function Rows({ list }: { list: GroceryList }): ReactElement {
  const ticks = useTick(list);
  return (
    <div>
      <p data-testid="waiting">{`${ticks.waiting}${ticks.persistent ? "" : " memory"}`}</p>
      {list.aisles.flatMap((a) =>
        a.lines.map((line) => {
          const entry = ticks.entryOf(line.key);
          const shown = shownTick(line, entry);
          return (
            <button
              key={line.key}
              type="button"
              role="checkbox"
              aria-checked={shown.ticked}
              aria-label={line.name}
              data-waiting={shown.waiting}
              data-entry={entry?.state ?? "none"}
              onClick={() => ticks.tick(line, !shown.ticked)}
            />
          );
        }),
      )}
    </div>
  );
}

function Screen(): ReactElement | null {
  const { data } = useQuery(groceryListQuery());
  return data ? <Rows list={data} /> : null;
}

/** A refetch the test can start, to read the list again at a moment it picks. */
export let refetch: () => Promise<unknown> = async () => undefined;
function Refetcher(): null {
  const client = useQueryClient();
  refetch = () => client.refetchQueries({ queryKey: ["groceries", "list"] });
  return null;
}

export function App(): ReactElement {
  return (
    <ToastProvider>
      <TickOutboxProvider>
        <Screen />
        <Refetcher />
      </TickOutboxProvider>
      <ToastRegion />
    </ToastProvider>
  );
}

/** Lets every timer due now run: the cache's notices to its observers, a request's answer. */
export const settle = () => new Promise((r) => setTimeout(r, 20));

export const row = (name: string, scope: HTMLElement = document.body) => within(scope).getByRole("checkbox", { name });
export const waitingCount = (scope: HTMLElement = document.body) => within(scope).getByTestId("waiting").textContent;

/** A failure with no answer: a timeout, as on a shop's weak connection. */
export const timeout = () => new AxiosError("timeout of 10000ms exceeded", "ECONNABORTED");
/** No answer at all: the browser had no network, though the query client thought it did. */
export const noNetwork = () => new AxiosError("Network Error", "ERR_NETWORK");
/** A refusal with the server's code. */
export function refusal(status: number, code: string): AxiosError {
  const response = { status, data: { code }, headers: {}, statusText: "", config: {} } as AxiosResponse;
  return new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, response);
}

/** The stored ticks, by item name. */
export function stored(): Record<string, unknown> {
  const all: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i)!;
    if (k.startsWith("hovi-grocery-ticks:")) all[k] = JSON.parse(localStorage.getItem(k)!);
  }
  return all;
}
export const itemOf = (key: string, listId = LIST_ID, userId = TEST_USER.id) =>
  `hovi-grocery-ticks:${userId}:${listId}:${key}`;

/**
 * Every moment the waiting cue showed, from now on: a row's `data-waiting` or a count above 0, as the DOM
 * changed. Across states, not only at the ends.
 */
export function recordCue(): { seen: string[]; stop: () => void } {
  const seen: string[] = [];
  const look = () => {
    for (const el of document.querySelectorAll('[data-waiting="true"]'))
      seen.push(`ring ${el.getAttribute("aria-label")}`);
    const count = document.querySelector('[data-testid="waiting"]')?.textContent ?? "0";
    if (!count.startsWith("0")) seen.push(`count ${count}`);
  };
  look();
  const watcher = new MutationObserver(look);
  watcher.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true });
  return { seen, stop: () => watcher.disconnect() };
}

/** The body each tick request sent, in order. */
export const sent = (): [string, GroceryTicksBody][] =>
  jest.mocked(setGroceryTicks).mock.calls.map(([id, body]) => [id, body]);

export function goOffline(): void {
  act(() => onlineManager.setOnline(false));
}
export function goOnline(): void {
  act(() => {
    onlineManager.setOnline(true);
    window.dispatchEvent(new Event("online"));
  });
}
