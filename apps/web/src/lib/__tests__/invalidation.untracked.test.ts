import { FakeDays } from "@/components/day/__tests__/fakeDays";
import { foodEntry } from "@/components/day/__tests__/support";
import type { Day, DaySummaryList, Me } from "@hovimestari/types";
import { QueryClient, QueryObserver, type QueryKey } from "@tanstack/react-query";
import { TEST_USER } from "../../__tests__/helpers/auth";
import { deferred, registerTestQueryClient } from "../../__tests__/helpers/queryClient";
import { afterDaysMarked, afterTimeZoneChange, zoneEpoch } from "../invalidation";
import { pendingIdFor, pendingKey } from "../pendingIds";
import { queryKeys } from "../queryKeys";

// ---------------------------------------------------------------------------
// The cache after a day was marked untracked, or the mark taken off: the day
// and every cached range from the answer, the ranges' average worked out
// again. A week on screen is read once behind that, every other week is only
// stale, and a day's own suggestions are read when it has a gap again.
// ---------------------------------------------------------------------------

const TODAY = "2026-11-16";
const YESTERDAY = "2026-11-15";
const WEEK = ["2026-11-10", TODAY] as const;

const written: Me = { ...TEST_USER, foodNameLanguage: "fi" };
const tick = () => new Promise((r) => setTimeout(r, 0));
const newClient = () => registerTestQueryClient(new QueryClient());

const subscriptions: (() => void)[] = [];
afterEach(() => subscriptions.splice(0).forEach((stop) => stop()));

/** A read on screen under `key`, counting its fetches. */
function observed(client: QueryClient, key: QueryKey, read: () => unknown) {
  const fn = jest.fn(async () => read());
  subscriptions.push(new QueryObserver(client, { queryKey: key, queryFn: fn, retry: false }).subscribe(() => {}));
  return fn;
}

/** Two days eaten and today, so the week's average has days to leave out. */
function server(): FakeDays {
  return new FakeDays([
    foodEntry("Quark", 250, { date: "2026-11-13" }),
    foodEntry("Quark", 900, { date: YESTERDAY }),
    foodEntry("Quark", 100, { date: TODAY }),
  ]);
}

/** Everything the app may hold for the server, each on screen. */
function onScreen(client: QueryClient, on: FakeDays) {
  return {
    today: observed(client, queryKeys.day(TODAY), () => on.day(TODAY)),
    yesterday: observed(client, queryKeys.day(YESTERDAY), () => on.day(YESTERDAY)),
    week: observed(client, queryKeys.dayRange(...WEEK), () => on.range(...WEEK)),
    recents: observed(client, ["log", "recents"], () => ({ items: [] })),
    favourites: observed(client, queryKeys.foodFavourites(), () => ({ foods: [] })),
    listToday: observed(client, queryKeys.suggestionList(TODAY, false, ""), () => ({ items: [] })),
    listYesterday: observed(client, queryKeys.suggestionList(YESTERDAY, false, ""), () => ({ items: [] })),
  };
}
const counts = (reads: Record<string, jest.Mock>) =>
  Object.fromEntries(Object.entries(reads).map(([name, fn]) => [name, fn.mock.calls.length]));

describe("afterDaysMarked", () => {
  it.each([TODAY, YESTERDAY])(
    "puts the marked %s and its week in the cache as the server has them, and reads the week on screen once",
    async (date) => {
      const client = newClient();
      const on = server();
      const reads = onScreen(client, on);
      await tick();
      const before = counts(reads);
      const average = client.getQueryData<DaySummaryList>(queryKeys.dayRange(...WEEK))!.average;

      const answer = on.setUntracked([date], true);
      await afterDaysMarked(client, answer.days, zoneEpoch(client));
      // Before the week's read has answered: the figures are the patched ones.
      expect(client.isFetching({ queryKey: queryKeys.dayRanges() })).toBe(1);
      expect(client.getQueryData(queryKeys.dayRange(...WEEK))).toEqual(on.range(...WEEK));
      await tick();

      expect(client.getQueryData(queryKeys.day(date))).toEqual(on.day(date));
      const week = client.getQueryData<DaySummaryList>(queryKeys.dayRange(...WEEK))!;
      expect(week).toEqual(on.range(...WEEK));
      expect(week.average).not.toEqual(average);
      expect(week.average.eaten.dates).not.toContain(date);
      expect(week.average.withPlan.dates).not.toContain(date);
      expect(counts(reads)).toEqual({ ...before, week: before.week! + 1 });
    },
  );

  it("taking the mark off restores the day and the week, and reads that day's list and the week on screen, once each", async () => {
    const client = newClient();
    const on = server();
    const reads = onScreen(client, on);
    await tick();
    const day = client.getQueryData(queryKeys.day(TODAY));
    const week = client.getQueryData(queryKeys.dayRange(...WEEK));
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    await tick();
    const before = counts(reads);

    await afterDaysMarked(client, on.setUntracked([TODAY], false).days, zoneEpoch(client));
    await tick();

    expect(client.getQueryData(queryKeys.day(TODAY))).toEqual(day);
    expect(client.getQueryData(queryKeys.dayRange(...WEEK))).toEqual(week);
    expect(counts(reads)).toEqual({ ...before, week: before.week! + 1, listToday: before.listToday! + 1 });
  });

  it("the marked day's list held off screen is stale, so a day unmarked elsewhere never shows the old one", async () => {
    const client = newClient();
    const on = server();
    client.setQueryData(queryKeys.suggestionList(TODAY, false, ""), { items: [] });
    client.setQueryData(queryKeys.suggestionList(YESTERDAY, false, ""), { items: [] });
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    expect(client.getQueryState(queryKeys.suggestionList(TODAY, false, ""))!.isInvalidated).toBe(true);
    expect(client.getQueryState(queryKeys.suggestionList(YESTERDAY, false, ""))!.isInvalidated).toBe(false);
  });

  it("a read of the day from before the mark never overwrites it", async () => {
    const client = newClient();
    const on = server();
    const old = on.day(TODAY);
    const read = deferred<Day>();
    const fn = jest.fn().mockReturnValueOnce(read.promise).mockResolvedValue(old);
    const observer = new QueryObserver(client, { queryKey: queryKeys.day(TODAY), queryFn: fn, retry: false });
    subscriptions.push(observer.subscribe(() => {}));
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    read.resolve(old);
    await tick();
    expect(client.getQueryData<Day>(queryKeys.day(TODAY))!.untracked).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // The week was put up to date for Monday alone. Its Tuesday is still old, and nothing else would say so.
  it("a week off screen that was out of date for another day stays marked to be read again, and is not read", async () => {
    const client = newClient();
    const on = server();
    const fn = jest.fn(async () => on.range(...WEEK));
    await client.prefetchQuery({ queryKey: queryKeys.dayRange(...WEEK), queryFn: fn });
    on.entries.push(foodEntry("Oats", 80, { date: YESTERDAY }));
    await client.invalidateQueries({ queryKey: queryKeys.dayRanges() });
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    await tick();
    expect(client.getQueryState(queryKeys.dayRange(...WEEK))!.isInvalidated).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("a list read still out when the mark lands never counts as fresh", async () => {
    const client = newClient();
    const on = server();
    const queryKey = queryKeys.suggestionList(TODAY, false, "");
    client.setQueryData(queryKey, { items: ["before"] });
    const read = deferred<unknown>();
    void client.fetchQuery({ queryKey, queryFn: () => read.promise }).catch(() => undefined);
    await tick();
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    read.resolve({ items: ["late"] });
    await tick();
    expect(client.getQueryState(queryKey)!.isInvalidated).toBe(true);
    expect(client.getQueryData(queryKey)).toEqual({ items: ["before"] });
  });

  it("lets go the id of an add whose answer was lost, once the answered day holds its entry", async () => {
    const client = newClient();
    const on = server();
    const key = pendingKey(TODAY, "food", "x", "eaten");
    const other = pendingKey(TODAY, "food", "y", "eaten");
    const [id, waiting] = [pendingIdFor(client, key), pendingIdFor(client, other)];
    on.entries.push(foodEntry("Oats", 80, { id, date: TODAY }));
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client));
    expect(pendingIdFor(client, key)).not.toBe(id);
    expect(pendingIdFor(client, other)).toBe(waiting);
  });

  it("after a time-zone change under the write, keeps the answer out and reads the day and the ranges again", async () => {
    const client = newClient();
    const on = server();
    const reads = onScreen(client, on);
    await tick();
    const sentIn = zoneEpoch(client);
    const answer = on.setUntracked([TODAY], true);
    await afterTimeZoneChange(client, written);
    await tick();
    const before = counts(reads);
    const put = jest.spyOn(client, "setQueryData");
    await afterDaysMarked(client, answer.days, sentIn);
    expect(put).not.toHaveBeenCalled();
    const after = counts(reads);
    expect(after.today).toBe(before.today + 1);
    expect(after.week).toBe(before.week + 1);
    expect(client.getQueryData(queryKeys.day(TODAY))).toEqual(on.day(TODAY));
  });

  it("reads again a day answered under an older today than the app's, and not one answered under it", async () => {
    const client = newClient();
    const on = server();
    const reads = onScreen(client, on);
    await tick();
    const before = counts(reads);
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client), TODAY);
    await tick();
    expect(reads.today).toHaveBeenCalledTimes(before.today);
    await afterDaysMarked(client, on.setUntracked([TODAY], true).days, zoneEpoch(client), "2026-11-17");
    await tick();
    expect(reads.today).toHaveBeenCalledTimes(before.today + 1);
  });
});
