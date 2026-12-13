import { expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { getDay, getEntry } from "../../services/reads/days.js";
import {
  addEntry,
  copyEntries,
  removeEntry,
  restoreEntry,
  setEntriesStatus,
  updateEntry,
} from "../../services/writes/entries.js";

// When an entry was added, on a real Postgres. createdAt is the row's
// created_at, written once by the add. Every write below runs on a pinned
// clock, so each one would show if it wrote the time again.

const DAY = "2026-11-16";
/** 09:42:05.123 in Helsinki on DAY. */
const ADDED_AT = "2026-11-16T07:42:05.123Z";
const at = (iso: string) => new Date(iso);

await describeWithDb("entryCreatedAt", (suite) => {
  const d = daysApi(suite);
  const createdAtOf = async (id: string) =>
    (
      (await suite.client.query("SELECT created_at FROM entries WHERE id = $1", [id])).rows[0]?.created_at as Date
    )?.toISOString();

  async function addedAt(userId: string, foodId: string, iso: string, date = DAY) {
    const ctx = await d.contextAt(userId, at(iso));
    const body = {
      kind: "food" as const,
      id: randomUUID(),
      date,
      status: "eaten" as const,
      foodId,
      amount: { grams: 200 },
    };
    return (await addEntry(ctx, body)).value.entry!;
  }

  it("answers an added entry with the instant it was added, the row's own created_at", async () => {
    const user = await signUp(suite.client);
    const food = await d.fineliFood();
    const entry = await addedAt(user.id, food.id, ADDED_AT);
    expect(entry.createdAt).toBe(ADDED_AT);
    expect(await createdAtOf(entry.id)).toBe(ADDED_AT);
    const ctx = await d.contextAt(user.id, at("2026-11-16T20:00:00Z"));
    expect((await getDay(ctx, DAY)).entries[0]!.createdAt).toBe(ADDED_AT);
  });

  it("keeps it through an edit, a move and status changes", async () => {
    const user = await signUp(suite.client);
    const food = await d.fineliFood();
    const entry = await addedAt(user.id, food.id, ADDED_AT);

    const later = await d.contextAt(user.id, at("2026-11-16T12:00:00Z"));
    const edited = await updateEntry(later, entry.id, { amount: { grams: 250 }, date: "2026-11-15" });
    expect(edited.value.entry!.createdAt).toBe(ADDED_AT);

    const planned = await setEntriesStatus(
      await d.contextAt(user.id, at("2026-11-16T13:00:00Z")),
      [entry.id],
      "planned",
    );
    expect(planned.value.changedIds).toEqual([entry.id]);
    const eaten = await setEntriesStatus(await d.contextAt(user.id, at("2026-11-16T14:00:00Z")), [entry.id], "eaten");
    expect(eaten.value.days[0]!.entries[0]!.createdAt).toBe(ADDED_AT);

    expect(await createdAtOf(entry.id)).toBe(ADDED_AT);
  });

  it("keeps it through a remove and a restore", async () => {
    const user = await signUp(suite.client);
    const food = await d.fineliFood();
    const entry = await addedAt(user.id, food.id, ADDED_AT);

    await removeEntry(await d.contextAt(user.id, at("2026-11-16T15:00:00Z")), entry.id);
    const back = await restoreEntry(await d.contextAt(user.id, at("2026-11-16T15:05:00Z")), entry.id);
    expect(back.outcome).toBe("created");
    expect(back.value.entry!.createdAt).toBe(ADDED_AT);
    expect(await createdAtOf(entry.id)).toBe(ADDED_AT);
  });

  it("gives a copy the instant it was copied, and leaves its source's alone", async () => {
    const user = await signUp(suite.client);
    const food = await d.fineliFood();
    const source = await addedAt(user.id, food.id, ADDED_AT);
    const copiedAt = "2026-11-17T06:30:00.000Z";

    const copyId = randomUUID();
    const ctx = await d.contextAt(user.id, at(copiedAt));
    const copied = await copyEntries(ctx, { toDate: "2026-11-18", entries: [{ sourceId: source.id, id: copyId }] });
    expect(copied.value.entries[0]!.createdAt).toBe(copiedAt);
    expect((await getEntry(ctx, source.id))!.createdAt).toBe(ADDED_AT);
  });

  it("carries it on the day route, as the stored instant in UTC", async () => {
    const user = await signUp(suite.client);
    const food = await d.fineliFood();
    const entry = await d.added(user, d.foodBody(food.id, { grams: 100 }));
    const stored = await createdAtOf(entry.id);
    expect(stored).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    const res = await d.day(user, entry.date);
    expect(res.status).toBe(200);
    expect(res.body.entries[0].createdAt).toBe(stored);
    expect((entry as { createdAt?: string }).createdAt).toBe(stored);
  });
});
