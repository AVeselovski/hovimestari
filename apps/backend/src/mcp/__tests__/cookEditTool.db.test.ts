import { beforeAll, expect, it } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { randomUUID } from "node:crypto";
import { signUp } from "../../__tests__/support/apiUser.js";
import { cookEditFixture } from "../../__tests__/support/cookEditFixture.js";
import { recipeEntryBody } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { quietConsole } from "./harness.js";
import { recipeToolSuite, RECORDED, REPLAYED, UNCHANGED } from "./recipeToolSupport.js";
import { call, newRequestKey, written, type Writer } from "./writeSupport.js";

// ---------------------------------------------------------------------------
// update_cook on a real, migrated Postgres, through a real MCP client and a
// read-and-write key, on one frozen clock (recipeToolSupport.ts): today is
// 2026-11-19. It changes the batch of one entry through the service
// PUT /entries/:id/cook calls, and records one cook.changed row with what
// changed from the batch as it was and that entry alone. An entry whose batch
// feeds another gets a batch of its own. A retry with the same key replays
// and records nothing more. The same batch sent back records nothing.
// ---------------------------------------------------------------------------

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();

const TODAY = "2026-11-19";
const YESTERDAY = "2026-11-18";

await describeWithDb("mcp update_cook", (suite) => {
  const t = recipeToolSuite(suite);
  const { d, food, records, lastRecord, createRecipe } = t;
  /** Batches of other accounts, made on the screen's path. */
  const other = cookEditFixture(suite);
  let client: Client;
  let w: Writer;
  beforeAll(() => {
    client = t.client;
    w = t.w;
  });

  const BOTH = [
    { date: YESTERDAY, status: "eaten", servings: 1 },
    { date: TODAY, status: "planned", servings: 1 },
  ];

  /**
   * A batch of feta and salt serving 2, as get_cook reads it, one serving
   * eaten yesterday and one planned today, or `add`. `eaten` is the first
   * serving's entry id.
   */
  async function batch(add = BOTH) {
    const recipe = await createRecipe(`Pasta ${randomUUID().slice(0, 6)}`, {
      lines: [
        { counted: true, foodId: food.feta, amount: { grams: 100 } },
        { counted: false, name: "Salt" },
      ],
    });
    const [feta, salt] = recipe.lines;
    const logged = await written(client, "log_cook", {
      requestKey: newRequestKey(),
      recipeId: recipe.id,
      date: YESTERDAY,
      servings: 2,
      lines: [
        { counted: true, foodId: food.feta, amount: { grams: 100 }, fromLineId: feta!.id },
        { counted: false, name: "Salt", fromLineId: salt!.id },
      ],
      add,
    });
    const cook = await written(client, "get_cook", { cookId: logged.cook.id });
    return { recipe, cook, eaten: cook.entries[0].id as string };
  }

  /** The batch's lines as get_cook read them, in the form update_cook takes. */
  const linesOf = (cook: {
    lines: {
      id: string;
      counted: boolean;
      food: { id: string } | null;
      grams: number;
      name: string | null;
      fromLineId: string | null;
    }[];
  }) =>
    cook.lines.map((l) =>
      l.counted
        ? { id: l.id, counted: true, foodId: l.food!.id, amount: { grams: l.grams }, fromLineId: l.fromLineId }
        : { id: l.id, counted: false, name: l.name, fromLineId: l.fromLineId },
    );

  it("splits the entry off, records cook.changed once with what changed and that entry alone, and replays a retry", async () => {
    const { recipe, cook, eaten } = await batch();
    const [feta, salt] = linesOf(cook);
    const requestKey = newRequestKey();
    const args = {
      requestKey,
      entryId: eaten,
      date: YESTERDAY,
      servings: 3,
      lines: [
        { ...feta!, amount: { grams: 150 } },
        salt!,
        { counted: true, foodId: food.oil, amount: { grams: 15 }, fromLineId: null },
      ],
    };
    const before = (await records()).length;

    const answer = await written(client, "update_cook", args);

    expect(answer).toMatchObject({ outcome: "changed", note: RECORDED });
    expect(answer.cook.id).not.toBe(cook.id);
    expect(answer.cook.servings).toBe(3);
    expect(answer.days.map((day: { date: string }) => day.date)).toEqual([YESTERDAY]);
    expect(answer.cook.entries.map((e: { id: string }) => e.id)).toEqual([eaten]);
    expect(answer.cook.entries[0].basis).toEqual(answer.cook.basis);
    // The tool answers what the screen's read answers.
    const rest = await d
      .api()
      .get(d.v1(`/cooks/${answer.cook.id}`))
      .set(w.user.auth);
    expect(answer.cook).toEqual(rest.body);
    // The other serving keeps its batch, whole.
    const old = await written(client, "get_cook", { cookId: cook.id });
    expect(old).toEqual({ ...cook, entries: [cook.entries[1]] });

    expect((await records()).length).toBe(before + 1);
    const record = await lastRecord();
    expect(record).toMatchObject({ action: "cook.changed", requestKey, entityIds: [answer.cook.id, eaten] });
    expect(record?.summary).toEqual({
      entity: "cook_change",
      recipeName: recipe.name,
      date: YESTERDAY,
      // Every line has a new id, and the feta still reads as changed, not as removed and added.
      changes: [
        { field: "servings", from: 2, to: 3 },
        {
          field: "lines",
          added: [{ name: "Oliiviöljy", grams: 15 }],
          removed: [],
          changed: [{ name: "Fetajuusto", grams: { from: 100, to: 150 } }],
          reordered: false,
        },
      ],
      entries: [expect.objectContaining({ kind: "recipe", date: YESTERDAY, amount: { servings: 1, asMade: true } })],
    });

    const again = await written(client, "update_cook", args);
    expect(again).toMatchObject({ outcome: "replayed", note: REPLAYED, cook: { id: answer.cook.id, servings: 3 } });
    // A replay answers the data a first call answers: the entry's batch and its day.
    expect(again).not.toHaveProperty("entries");
    expect(again.days).toEqual(answer.days);
    expect((await records()).length).toBe(before + 1);

    // The same call under a new key finds the entry on its own batch, which holds what was sent.
    const repeat = await written(client, "update_cook", { ...args, requestKey: newRequestKey() });
    expect(repeat).toMatchObject({ outcome: "unchanged", note: UNCHANGED, cook: { id: answer.cook.id } });
    expect((await records()).length).toBe(before + 1);
  });

  it("changes the batch in place when it feeds this entry alone, each line keeping its id", async () => {
    const { cook, eaten } = await batch([BOTH[0]!]);
    const lines = linesOf(cook);

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      entryId: eaten,
      date: YESTERDAY,
      servings: 3,
      lines,
    });

    expect(answer).toMatchObject({ outcome: "changed", cook: { id: cook.id, servings: 3 } });
    expect(answer.cook.lines.map((l: { id: string }) => l.id)).toEqual(lines.map((l) => l.id));
    expect(await lastRecord()).toMatchObject({ action: "cook.changed", entityIds: [cook.id, eaten] });
  });

  it("records the day alone as a date change, and the same batch sent back records nothing", async () => {
    const { cook, eaten } = await batch();
    const before = (await records()).length;
    const same = { entryId: eaten, date: YESTERDAY, servings: 2, lines: linesOf(cook) };

    const unchanged = await written(client, "update_cook", { requestKey: newRequestKey(), ...same });
    expect(unchanged).toMatchObject({ outcome: "unchanged", note: UNCHANGED });
    expect((await records()).length).toBe(before);

    const moved = await written(client, "update_cook", { requestKey: newRequestKey(), ...same, date: "today" });
    expect(moved).toMatchObject({ outcome: "changed", cook: { date: TODAY, basis: cook.basis } });
    expect((await lastRecord())?.summary).toMatchObject({
      entity: "cook_change",
      date: TODAY,
      changes: [{ field: "date", from: YESTERDAY, to: TODAY }],
    });
  });

  it("keeps the stored fromLineId of a line sent by id without one, and records only what changed", async () => {
    const { cook, eaten } = await batch();
    const bare = linesOf(cook).map(({ fromLineId: _hint, ...line }) => line);

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      entryId: eaten,
      date: YESTERDAY,
      servings: 3,
      lines: bare,
    });

    expect(answer.outcome).toBe("changed");
    const after = await written(client, "get_cook", { cookId: answer.cook.id });
    expect(after.lines.map((l: { fromLineId: string | null }) => l.fromLineId)).toEqual(
      cook.lines.map((l: { fromLineId: string | null }) => l.fromLineId),
    );
    expect(after.diff).toEqual({ ...cook.diff, servings: { recipe: 2, cook: 3 } });
    expect((await lastRecord())?.summary).toMatchObject({ changes: [{ field: "servings", from: 2, to: 3 }] });
    expect((await lastRecord())?.summary.changes).toHaveLength(1);
  });

  it("keeps the recipe lines of a batch the entry was on before, its old line ids sent again without a fromLineId", async () => {
    const { cook, eaten } = await batch();
    const bare = linesOf(cook).map(({ fromLineId: _hint, ...line }) => line);
    const args = { entryId: eaten, date: YESTERDAY, lines: bare };
    const split = await written(client, "update_cook", { requestKey: newRequestKey(), ...args, servings: 3 });
    expect(split.cook.id).not.toBe(cook.id);

    const again = await written(client, "update_cook", { requestKey: newRequestKey(), ...args, servings: 4 });

    expect(again).toMatchObject({ outcome: "changed", cook: { id: split.cook.id } });
    expect(again.cook.diff).toEqual({ ...cook.diff, servings: { recipe: 2, cook: 4 } });
    expect(again.cook.diff).toMatchObject({ added: [], leftOut: [] });
  });

  it("records a line changed under an old id as changed, never as removed and added", async () => {
    const { cook, eaten } = await batch();
    const [feta, salt] = linesOf(cook).map(({ fromLineId: _hint, ...line }) => line);
    const args = { entryId: eaten, date: YESTERDAY, servings: 3 };
    await written(client, "update_cook", { requestKey: newRequestKey(), ...args, lines: [feta!, salt!] });

    const lines = [{ ...feta!, amount: { grams: 150 } }, salt!];
    await written(client, "update_cook", { requestKey: newRequestKey(), ...args, lines });

    expect((await lastRecord())?.summary.changes).toEqual([
      {
        field: "lines",
        added: [],
        removed: [],
        changed: [{ name: "Fetajuusto", grams: { from: 100, to: 150 } }],
        reordered: false,
      },
    ]);
  });

  it("gives each recipe line to one line: the one sent with it, then the one of the entry's own batch", async () => {
    const { cook, eaten } = await batch();
    const [feta, salt] = linesOf(cook);
    const { fromLineId: hint, ...bareFeta } = feta!;
    const newLine = { counted: true, foodId: food.feta, amount: { grams: 20 }, fromLineId: hint };
    const args = { entryId: eaten, date: YESTERDAY, servings: 2 };
    const hintsOf = (answer: { cook: { lines: { fromLineId: string | null }[] } }) =>
      answer.cook.lines.map((l) => l.fromLineId);

    // The new line is sent as the recipe's feta, so the line kept by its id gives way.
    const sent = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      ...args,
      lines: [bareFeta, newLine, salt!],
    });
    expect(hintsOf(sent)).toEqual([null, hint, salt!.fromLineId]);

    // The old batch's feta, and the one the entry's own batch holds, neither with a hint.
    const ownFeta = { ...bareFeta, id: sent.cook.lines[1].id, amount: { grams: 30 } };
    const kept = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      ...args,
      lines: [bareFeta, ownFeta, salt!],
    });
    expect(hintsOf(kept)).toEqual([null, hint, salt!.fromLineId]);
  });

  it("reads no recipe line off a line of another account's batch, or of another recipe's", async () => {
    const { cook, eaten } = await batch();
    const [feta] = linesOf(cook);
    const theirs = await other.batch(await signUp(suite.client));
    const elsewhere = await batch();
    // Salt, last on each batch, holds the id of its own recipe's line there.
    // A recipe is one account's, so `storedHints` keeps another account's line out by its recipe and by its user.
    for (const line of [theirs.cook.lines.at(-1), elsewhere.cook.lines.at(-1)]) {
      expect(line).toMatchObject({ name: "Salt", fromLineId: expect.any(String) });
      const answer = await written(client, "update_cook", {
        requestKey: newRequestKey(),
        entryId: eaten,
        date: YESTERDAY,
        servings: 2,
        lines: [feta!, { id: line.id, counted: false, name: `Salt ${line.id}` }],
      });
      expect(answer.outcome).toBe("changed");
      expect(answer.cook.lines[1].fromLineId).toBeNull();
    }
  });

  it("reads upper-case ids as the ids they are", async () => {
    const { cook, eaten } = await batch();
    const lines = linesOf(cook).map(({ fromLineId: _hint, ...line }) => ({ ...line, id: line.id.toUpperCase() }));
    const [feta, salt] = lines;

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      entryId: eaten.toUpperCase(),
      date: YESTERDAY,
      servings: 2,
      lines: [{ ...feta!, amount: { grams: 150 } }, salt!],
    });

    expect(answer.outcome).toBe("changed");
    expect(answer.cook.lines.map((l: { fromLineId: string }) => l.fromLineId)).toEqual(
      cook.lines.map((l: { fromLineId: string }) => l.fromLineId),
    );
    const record = await lastRecord();
    expect(record?.entityIds).toEqual([answer.cook.id, eaten]);
    expect(record?.summary).toMatchObject({
      changes: [{ field: "lines", added: [], removed: [], changed: [{ grams: { from: 100, to: 150 } }] }],
      entries: [{ date: YESTERDAY }],
    });
  });

  it("answers a repeat with the batch the entry is on now, and with the recorded one once the entry is gone", async () => {
    const { recipe, cook, eaten } = await batch();
    const first = { requestKey: newRequestKey(), entryId: eaten, date: YESTERDAY, servings: 3, lines: linesOf(cook) };
    const split = await written(client, "update_cook", first);
    // Another serving from the entry's own batch, so the next change splits again.
    const added = await d.add(w.user, {
      ...recipeEntryBody(recipe.id, TODAY),
      id: randomUUID(),
      cookId: split.cook.id,
    });
    expect(added.status).toBe(201);
    const second = await written(client, "update_cook", { ...first, requestKey: newRequestKey(), servings: 4 });
    expect(new Set([cook.id, split.cook.id, second.cook.id]).size).toBe(3);

    const again = await written(client, "update_cook", first);
    expect(again).toMatchObject({ outcome: "replayed", cook: { id: second.cook.id, servings: 4 } });
    expect(again.cook.entries.map((e: { id: string }) => e.id)).toEqual([eaten]);
    expect(again.days).toEqual(second.days);

    // Moved to another day, it answers its day now and the day it was on at the call.
    expect((await d.patch(w.user, eaten, { date: "2026-11-17" })).status).toBe(200);
    const onDay = await written(client, "update_cook", first);
    expect(onDay.cook.id).toBe(second.cook.id);
    expect(onDay.days.map((day: { date: string }) => day.date)).toEqual(["2026-11-17", YESTERDAY]);

    await d.remove(w.user, eaten);
    const gone = await written(client, "update_cook", first);
    expect(gone).toMatchObject({ outcome: "replayed", cook: { id: split.cook.id, servings: 3 } });
    expect(gone.days.map((day: { date: string }) => day.date)).toEqual([YESTERDAY]);
  });

  it("clears a fromLineId sent as null, stored with another change and not recorded as a line change", async () => {
    const { cook, eaten } = await batch();
    const [feta, salt] = linesOf(cook);

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      entryId: eaten,
      date: YESTERDAY,
      servings: 3,
      lines: [{ ...feta!, fromLineId: null }, salt!],
    });

    expect(answer.outcome).toBe("changed");
    const after = await written(client, "get_cook", { cookId: answer.cook.id });
    expect(after.lines.map((l: { fromLineId: string | null }) => l.fromLineId)).toEqual([null, salt!.fromLineId]);
    expect((await lastRecord())?.summary.changes).toEqual([{ field: "servings", from: 2, to: 3 }]);
  });

  it("takes an identical line sent without an id as the same line, makes an id for a new one, and refuses an unknown entry and the old cookId with nothing recorded", async () => {
    const { cook, eaten } = await batch();
    const [feta, salt] = linesOf(cook);
    const { id: saltId, ...fresh } = salt!;
    const args = { entryId: eaten, date: YESTERDAY, servings: 2 };
    const same = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      ...args,
      lines: [feta!, fresh],
    });
    expect(same).toMatchObject({ outcome: "unchanged", cook: { id: cook.id } });

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      ...args,
      lines: [feta!, { ...fresh, name: "Sea salt" }],
    });
    expect(answer.outcome).toBe("changed");
    expect(answer.cook.lines[1].id).not.toBe(saltId);

    const before = (await records()).length;
    const refused = await call(client, "update_cook", {
      requestKey: newRequestKey(),
      entryId: randomUUID(),
      date: YESTERDAY,
      servings: 2,
      lines: [feta!],
    });
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused)).toContain("entry_not_found");
    // A client holding the tool's old shape names a batch and no entry: the input schema refuses it.
    const oldShape = await call(client, "update_cook", {
      requestKey: newRequestKey(),
      cookId: cook.id,
      date: YESTERDAY,
      servings: 4,
      lines: [feta!],
    });
    expect(oldShape.isError).toBe(true);
    expect((await written(client, "get_cook", { cookId: cook.id })).servings).toBe(2);
    expect((await records()).length).toBe(before);
  });
});
