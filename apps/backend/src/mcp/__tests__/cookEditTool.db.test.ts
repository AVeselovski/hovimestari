import { beforeAll, expect, it } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { randomUUID } from "node:crypto";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { quietConsole } from "./harness.js";
import { recipeToolSuite, RECORDED, REPLAYED, UNCHANGED } from "./recipeToolSupport.js";
import { call, newRequestKey, written, type Writer } from "./writeSupport.js";

// ---------------------------------------------------------------------------
// update_cook on a real, migrated Postgres, through a real MCP client and a
// read-and-write key, on one frozen clock (recipeToolSupport.ts): today is
// 2026-11-19. It changes a batch through the service PUT /cooks/:id calls,
// and records one cook.changed row with what changed from the batch as it
// was and every entry from it. A retry with the same key replays and records
// nothing more. The same batch sent back records nothing.
// ---------------------------------------------------------------------------

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();

const TODAY = "2026-11-19";
const YESTERDAY = "2026-11-18";

await describeWithDb("mcp update_cook", (suite) => {
  const t = recipeToolSuite(suite);
  const { d, food, records, lastRecord, createRecipe } = t;
  let client: Client;
  let w: Writer;
  beforeAll(() => {
    client = t.client;
    w = t.w;
  });

  /** A batch of feta and salt serving 2, one serving eaten yesterday and one planned today, as get_cook reads it. */
  async function batch() {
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
      add: [
        { date: YESTERDAY, status: "eaten", servings: 1 },
        { date: TODAY, status: "planned", servings: 1 },
      ],
    });
    return { recipe, cook: await written(client, "get_cook", { cookId: logged.cook.id }) };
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

  it("changes the batch, records cook.changed once with what changed and every entry, and replays a retry", async () => {
    const { recipe, cook } = await batch();
    const [feta, salt] = linesOf(cook);
    const requestKey = newRequestKey();
    const args = {
      requestKey,
      cookId: cook.id,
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
    expect(answer.cook.servings).toBe(3);
    expect(answer.cook.lines.slice(0, 2).map((l: { id: string }) => l.id)).toEqual([feta!.id, salt!.id]);
    expect(answer.days.map((day: { date: string }) => day.date)).toEqual([YESTERDAY, TODAY]);
    for (const entry of answer.cook.entries) expect(entry.basis).toEqual(answer.cook.basis);
    // The tool answers what the screen's read answers.
    const rest = await d
      .api()
      .get(d.v1(`/cooks/${cook.id}`))
      .set(w.user.auth);
    expect(answer.cook).toEqual(rest.body);

    expect((await records()).length).toBe(before + 1);
    expect(await lastRecord()).toMatchObject({
      action: "cook.changed",
      requestKey,
      entityIds: [cook.id, ...cook.entries.map((e: { id: string }) => e.id)],
      summary: {
        entity: "cook_change",
        recipeName: recipe.name,
        date: YESTERDAY,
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
        entries: [
          { kind: "recipe", date: YESTERDAY, status: "eaten", amount: { servings: 1, asMade: true } },
          { kind: "recipe", date: TODAY, status: "planned", amount: { servings: 1, asMade: true } },
        ],
      },
    });

    const again = await written(client, "update_cook", args);
    expect(again).toMatchObject({ outcome: "replayed", note: REPLAYED, cook: { id: cook.id, servings: 3 } });
    // A replay answers the data a first call answers: the batch and the days of its entries.
    expect(again).not.toHaveProperty("entries");
    expect(again.days.map((day: { date: string }) => day.date)).toEqual([YESTERDAY, TODAY]);
    expect((await records()).length).toBe(before + 1);
  });

  it("records the day alone as a date change, and the same batch sent back records nothing", async () => {
    const { cook } = await batch();
    const before = (await records()).length;
    const same = { cookId: cook.id, date: YESTERDAY, servings: 2, lines: linesOf(cook) };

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
    const { cook } = await batch();
    const bare = linesOf(cook).map(({ fromLineId: _hint, ...line }) => line);

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      cookId: cook.id,
      date: YESTERDAY,
      servings: 3,
      lines: bare,
    });

    expect(answer.outcome).toBe("changed");
    const after = await written(client, "get_cook", { cookId: cook.id });
    expect(after.lines.map((l: { fromLineId: string | null }) => l.fromLineId)).toEqual(
      cook.lines.map((l: { fromLineId: string | null }) => l.fromLineId),
    );
    expect(after.diff).toEqual({ ...cook.diff, servings: { recipe: 2, cook: 3 } });
    expect((await lastRecord())?.summary).toMatchObject({ changes: [{ field: "servings", from: 2, to: 3 }] });
    expect((await lastRecord())?.summary.changes).toHaveLength(1);
  });

  it("clears a fromLineId sent as null, stored with another change and not recorded as a line change", async () => {
    const { cook } = await batch();
    const [feta, salt] = linesOf(cook);

    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      cookId: cook.id,
      date: YESTERDAY,
      servings: 3,
      lines: [{ ...feta!, fromLineId: null }, salt!],
    });

    expect(answer.outcome).toBe("changed");
    const after = await written(client, "get_cook", { cookId: cook.id });
    expect(after.lines.map((l: { fromLineId: string | null }) => l.fromLineId)).toEqual([null, salt!.fromLineId]);
    expect((await lastRecord())?.summary.changes).toEqual([{ field: "servings", from: 2, to: 3 }]);
  });

  it("makes an id for a line sent without one, and refuses an unknown batch with nothing recorded", async () => {
    const { cook } = await batch();
    const [feta, salt] = linesOf(cook);
    const { id: saltId, ...fresh } = salt!;
    const answer = await written(client, "update_cook", {
      requestKey: newRequestKey(),
      cookId: cook.id,
      date: YESTERDAY,
      servings: 2,
      lines: [feta!, fresh],
    });
    expect(answer.outcome).toBe("changed");
    expect(answer.cook.lines[1].id).not.toBe(saltId);

    const before = (await records()).length;
    const refused = await call(client, "update_cook", {
      requestKey: newRequestKey(),
      cookId: randomUUID(),
      date: YESTERDAY,
      servings: 2,
      lines: [feta!],
    });
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused)).toContain("cook_not_found");
    expect((await records()).length).toBe(before);
  });
});
