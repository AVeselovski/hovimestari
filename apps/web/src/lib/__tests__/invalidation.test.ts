import type { Me } from "@hovimestari/types";
import { QueryClient, QueryObserver, type QueryKey } from "@tanstack/react-query";
import { TEST_USER } from "../../__tests__/helpers/auth";
import { deferred, registerTestQueryClient } from "../../__tests__/helpers/queryClient";
import { detailOf, fineliFood, ownFood } from "../../components/foods/__tests__/support";
import {
  afterAccountChange,
  afterAddUnconfirmed,
  afterBarcodeFound,
  afterFavourite,
  afterFoodGone,
  afterFoodNameLanguageChange,
  afterOwnFoodSaved,
  afterTargetsChange,
  afterTimeZoneChange,
} from "../invalidation";
import { queryKeys } from "../queryKeys";

const OLD = "read before the write";
const NEW = "read after the write";
const written: Me = { ...TEST_USER, timeZone: "America/New_York" };

/**
 * A read of `key` that is still on its way, as the first read of an app start
 * is. The first answer is held until the test lets it go; every later read
 * answers at once.
 */
function readOnItsWay(client: QueryClient, key: QueryKey) {
  const first = deferred<string>();
  const fn = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValue(NEW);
  const observer = new QueryObserver(client, { queryKey: key, queryFn: fn, retry: false });
  const unsubscribe = observer.subscribe(() => {});
  return { first, fn, unsubscribe };
}

describe("a write that answers while a read from before it is still out", () => {
  const cases: [string, QueryKey, (client: QueryClient) => Promise<void>][] = [
    ["the time zone: today", queryKeys.targets(), (c) => afterTimeZoneChange(c, written)],
    ["a targets change: a day", queryKeys.day("2026-11-20"), (c) => afterTargetsChange(c)],
    ["the food-name language: the foods", queryKeys.foods(), (c) => afterFoodNameLanguageChange(c, written)],
    ["a food deleted: a search", queryKeys.foodSearch("rahka"), (c) => afterFoodGone(c, "gone")],
    ["a food deleted: another food's detail", queryKeys.foodDetail("a-food"), (c) => afterFoodGone(c, "gone")],
    ["a food deleted: the favourites", queryKeys.foodFavourites(), (c) => afterFoodGone(c, "gone")],
    ["a food deleted: the user's own foods", queryKeys.foodOwn(), (c) => afterFoodGone(c, "gone")],
  ];

  it.each(cases)("%s are read again, and the old answer never lands", async (_name, key, write) => {
    const client = registerTestQueryClient(new QueryClient());
    const read = readOnItsWay(client, key);
    await write(client);
    read.first.resolve(OLD);
    await new Promise((r) => setTimeout(r, 0));
    expect(read.fn).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(key)).toBe(NEW);
    read.unsubscribe();
  });

  it.each([
    ["the time zone", (c: QueryClient) => afterTimeZoneChange(c, written)],
    ["the food-name language", (c: QueryClient) => afterFoodNameLanguageChange(c, written)],
    ["an account change", (c: QueryClient) => afterAccountChange(c, written)],
  ])(
    "%s: the account the write answered stays, and an account read from before it never overwrites it",
    async (_name, write) => {
      const client = registerTestQueryClient(new QueryClient());
      const first = deferred<Me>();
      const fn = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValue(written);
      const observer = new QueryObserver(client, { queryKey: queryKeys.me(), queryFn: fn, retry: false });
      const unsubscribe = observer.subscribe(() => {});
      await write(client);
      expect(client.getQueryData(queryKeys.me())).toEqual(written);
      first.resolve(TEST_USER);
      await new Promise((r) => setTimeout(r, 0));
      expect(fn).toHaveBeenCalledTimes(2);
      expect(client.getQueryData(queryKeys.me())).toEqual(written);
      unsubscribe();
    },
  );
});

describe("an add that could not confirm", () => {
  it("marks the recipes stale without reading them, so a recipe's latest day is read when its page next shows", async () => {
    const client = registerTestQueryClient(new QueryClient());
    const detail = queryKeys.recipeDetail("a-recipe");
    const list = queryKeys.recipeList(false);
    client.setQueryData(detail, OLD);
    client.setQueryData(list, OLD);
    client.setQueryData(queryKeys.foodDetail("a-food"), OLD);
    // An observer, as an open recipe page has: marked stale, it must not read now.
    const fn = jest.fn().mockResolvedValue(NEW);
    const observer = new QueryObserver(client, { queryKey: detail, queryFn: fn, staleTime: Infinity });
    const unsubscribe = observer.subscribe(() => {});
    await afterAddUnconfirmed(client, "2026-11-20");
    expect(client.getQueryState(detail)!.isInvalidated).toBe(true);
    expect(client.getQueryState(list)!.isInvalidated).toBe(true);
    expect(fn).not.toHaveBeenCalled();
    // What the add cannot have changed is left fresh.
    expect(client.getQueryState(queryKeys.foodDetail("a-food"))!.isInvalidated).toBe(false);
    unsubscribe();
  });
});

describe("an own food saved, and a barcode found, under the Library's lists", () => {
  const plain = queryKeys.foodSearch("rahka");
  const split = queryKeys.foodSearch("rahka", { own: true });

  /** An active read of `key` that answers `first`, then `next`, and every answer its screen was shown. */
  function watched(client: QueryClient, key: QueryKey, first: unknown, next: unknown) {
    const fn = jest.fn().mockResolvedValueOnce(first).mockResolvedValue(next);
    const observer = new QueryObserver(client, { queryKey: key, queryFn: fn, retry: false });
    const shown: unknown[] = [];
    const unsubscribe = observer.subscribe((result) => shown.push(result.data));
    return { fn, shown, unsubscribe };
  }

  it("keeps an active split search's answer on screen while it reads again, and resets an active plain one", async () => {
    const client = registerTestQueryClient(new QueryClient());
    const before = { own: [], foods: [], near: [] };
    const after = { own: [], foods: [fineliFood("Rahka, maustamaton")], near: [] };
    const splitRead = watched(client, split, before, after);
    const plainRead = watched(client, plain, { foods: [], near: [] }, { foods: [], near: [] });
    await waitForAnswer(client, split);
    await waitForAnswer(client, plain);
    splitRead.shown.length = 0;
    plainRead.shown.length = 0;
    await afterOwnFoodSaved(client, detailOf(ownFood("Oma pulla")), "added");
    // Both read again. A reset starts the plain search's count of answers afresh, so wait on the reads themselves.
    for (let i = 0; i < 50 && (plainRead.shown.at(-1) === undefined || splitRead.fn.mock.calls.length < 2); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    // From the save to the new answer, the split search showed its old answer, then the new one, never nothing.
    expect(splitRead.shown).not.toContain(undefined);
    expect(splitRead.shown.at(-1)).toEqual(after);
    expect(splitRead.fn).toHaveBeenCalledTimes(2);
    expect(plainRead.shown).toContain(undefined);
    splitRead.unsubscribe();
    plainRead.unsubscribe();
  });

  it("marks Recently scanned stale on every found answer, a product seen before too", async () => {
    const client = registerTestQueryClient(new QueryClient());
    client.setQueryData(queryKeys.foodScannedList(5), { foods: [] });
    await afterBarcodeFound(client, detailOf(ownFood("Valio rahka")), false);
    expect(client.getQueryState(queryKeys.foodScannedList(5))!.isInvalidated).toBe(true);
  });
});

/** Waits until `key` has answered `times` reads. */
async function waitForAnswer(client: QueryClient, key: QueryKey, times = 1): Promise<void> {
  for (let i = 0; i < 50 && (client.getQueryState(key)?.dataUpdateCount ?? 0) < times; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  expect(client.getQueryState(key)!.dataUpdateCount).toBeGreaterThanOrEqual(times);
}

describe("afterFavourite", () => {
  it("marks a search of favourites only as stale without reading it now, and leaves every other search fresh", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    registerTestQueryClient(client);
    const favourites = queryKeys.foodSearch("rahka", { own: true, favourites: true });
    const all = queryKeys.foodSearch("rahka", { own: true });
    const plain = queryKeys.foodSearch("rahka");
    const reads = jest.fn().mockResolvedValue({ own: [], foods: [], near: [] });
    // Each search cached and on screen.
    for (const key of [favourites, all, plain]) {
      client.setQueryData(key, { own: [], foods: [], near: [] });
      new QueryObserver(client, { queryKey: key, queryFn: reads }).subscribe(() => {});
    }
    await afterFavourite(client, []);
    expect(client.getQueryState(favourites)!.isInvalidated).toBe(true);
    expect(client.getQueryState(all)!.isInvalidated).toBe(false);
    expect(client.getQueryState(plain)!.isInvalidated).toBe(false);
    // Nothing on screen is read under the thumb.
    expect(reads).not.toHaveBeenCalled();
  });
});
