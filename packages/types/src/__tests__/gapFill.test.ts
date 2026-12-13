import { describe, expect, it } from "@jest/globals";
import {
  addDays,
  FillAlternativesBodySchema,
  fillOutcome,
  FillProposalSchema,
  FillProposeBodySchema,
  foodGapItem,
  gapItemAt,
  gapOf,
  itemName,
  MAX_ENTRY_BATCH,
  MAX_FILL_ITEMS,
  mealGapItem,
  PlanEntriesBodySchema,
  PlanEntrySchema,
  positionOf,
  proposeFill,
  rankCandidates,
  recipeGapItem,
  refKey,
  refOf,
  repeatedItemsOf,
  repeatsOf,
  scaled,
  SuggestionAddSchema,
  withoutLeftOut,
  type DayReading,
  type FillDay,
  type FillStart,
  type GapItem,
  type ItemUse,
  type ListLeftOut,
  type TargetRanges,
} from "../index.js";
import { fig, food, idOf, LIBRARY, LIBRARY_TARGETS, meal, recipe } from "./fixtures/gapLibrary.js";

// The fill: the gap's rule taken again and again, day by day in date order.
// The invariants run on the replica library and on a hundred generated
// libraries, since they must hold for any library. The assertions marked
// "fixture" hold for the replica library only. Dates are fixed strings: the
// rule reads no clock.

const MONDAY = "2026-12-07";
const WEEKDAYS = [0, 1, 2, 3, 4].map((n) => addDays(MONDAY, n));

const reading = (energyKcal: number, proteinG: number, targets: TargetRanges | null = LIBRARY_TARGETS): DayReading => ({
  figures: fig(energyKcal, proteinG),
  energy: targets ? positionOf(energyKcal, targets.energyKcal) : null,
  protein: targets ? positionOf(proteinG, targets.proteinG) : null,
  includesEstimate: false,
});
/** Breakfast and lunch already planned: 1030 kcal and 72 g, the worked example. */
const FIXED = reading(1030, 72);
const start = (date: string, before = FIXED, targets: TargetRanges | null = LIBRARY_TARGETS): FillStart => ({
  date,
  before,
  targets,
});

const keyOf = (item: GapItem) => refKey(refOf(item));
const helpsOn = (item: GapItem, planned: DayReading, targets: TargetRanges) =>
  (scaled(targets.proteinG.lower, 1) > scaled(planned.figures.proteinG, 1) && scaled(item.figures.proteinG, 1) > 0) ||
  (scaled(targets.energyKcal.lower, 1) > scaled(planned.figures.energyKcal, 1) &&
    scaled(item.figures.energyKcal, 1) > 0);

// --- A generated library, for the invariants -------------------------------

/** A small fixed-seed linear congruential generator, exact in BigInt, so every run sees the same hundred libraries. */
function generator(seed: number) {
  let s = BigInt(seed);
  return (max: number) => {
    s = (s * 1103515245n + 12345n) % 2n ** 31n;
    return Number(s % BigInt(max));
  };
}

function generated(seed: number): { candidates: GapItem[]; targets: TargetRanges; days: FillStart[]; uses: ItemUse[] } {
  const next = generator(seed);
  const lower = 1400 + next(1200);
  const targets: TargetRanges = {
    energyKcal: { lower, upper: lower + 100 + next(600) },
    proteinG: { lower: 60 + next(140), upper: 250 },
  };
  // Recipes, saved meals and foods by turns. The first meal takes the id of
  // recipe 3, so a ref that ignored the kind would mix the two up.
  const candidates: GapItem[] = [];
  const count = 3 + next(20);
  for (let n = 1; n <= count; n++) {
    if (n % 3 === 0) {
      const figures = fig(next(1200), next(900) / 10);
      candidates.push(recipeGapItem(recipe(n, `r${next(5)}`, figures, { lastServings: 1 + next(3) / 2 }))!);
    } else if (n % 3 === 1) {
      const figures = fig(next(1200), next(900) / 10);
      candidates.push(
        mealGapItem(meal(n, `m${next(5)}`, figures, { id: idOf(n === 1 ? 3 : n), lastCount: 1 + next(2) })),
      );
    } else {
      const per100g = fig(next(400), next(400) / 10);
      candidates.push(foodGapItem(food(n, `f${next(5)}`, per100g, { grams: 50 + next(300), portion: null }), null)!);
    }
  }
  // Some days start empty, some with entries, some past the upper bound, one without targets.
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const kcal = next(targets.energyKcal.upper + 400);
    const date = addDays(MONDAY, d);
    if (d === 6 && seed % 4 === 0) return start(date, reading(kcal, 20, null), null);
    return start(date, reading(kcal, next(220), targets), targets);
  });
  const uses = candidates.flatMap((c, i) =>
    i % 2 === 0 ? [{ ...refOf(c), date: addDays(MONDAY, next(40) - 20) }] : [],
  );
  return { candidates, targets, days, uses };
}

const CASES: { name: string; input: Parameters<typeof proposeFill>[0] }[] = [
  {
    name: "the replica library on five weekdays",
    input: { days: WEEKDAYS.map((d) => start(d)), candidates: LIBRARY, uses: [] },
  },
  ...Array.from({ length: 100 }, (_, seed) => {
    const { candidates, days, uses } = generated(seed + 1);
    return { name: `generated library ${seed + 1}`, input: { days, candidates, uses } };
  }),
];

/** A choice of what to leave out, from the seed: a kind or none, and some of the generated meals' sources. */
function choiceOf(seed: number): ListLeftOut {
  const next = generator(seed * 7919);
  const kinds = (["recipe", "saved_meal", "food"] as const).filter(() => next(4) === 0);
  return { kinds, sources: ["m0", "m1", "m2", "m3", "m4"].filter(() => next(3) === 0) };
}

/** The generated libraries again, each with its meals sourced by name and a choice applied as the service applies it. */
const LEFT_OUT_CASES = Array.from({ length: 100 }, (_, seed) => {
  const { candidates, days, uses } = generated(seed + 1);
  const sourced = candidates.map((c) =>
    c.kind === "saved_meal" ? { ...c, meal: { ...c.meal, source: c.meal.name } } : c,
  );
  const leftOut = choiceOf(seed + 1);
  const { kept } = withoutLeftOut(sourced, leftOut);
  return { name: `generated library ${seed + 1}, some left out`, leftOut, input: { days, candidates: kept, uses } };
});

// --- The invariants -------------------------------------------------------

describe("proposeFill: invariants for any library", () => {
  const filled = [...CASES, ...LEFT_OUT_CASES].map(({ name, input }) => ({
    name,
    input,
    proposal: proposeFill(input),
  }));
  const allDays = filled.flatMap(({ proposal }) => proposal.days);

  it("runs on days that get items and on days that get none, so the checks below bite", () => {
    expect(allDays.filter((d) => d.items.length > 0).length).toBeGreaterThan(100);
    expect(allDays.filter((d) => d.items.length === 0).length).toBeGreaterThan(20);
    expect(allDays.filter((d) => d.items.length > 0 && !d.closes).length).toBeGreaterThan(5);
    const kinds = (kind: GapItem["kind"]) => allDays.filter((d) => d.items.some((i) => i.kind === kind)).length;
    expect([kinds("recipe"), kinds("saved_meal"), kinds("food")].every((n) => n > 20)).toBe(true);
    // The meal and the recipe that share an id, proposed on one day as two items.
    const shared = allDays.filter((d) => d.items.filter((i) => refOf(i).id === idOf(3)).length === 2);
    expect(shared.length).toBeGreaterThan(0);
  });

  it("never proposes an item the person left out, by kind or by a meal's source", () => {
    let proposedWithChoice = 0;
    for (const { leftOut, input } of LEFT_OUT_CASES) {
      const items = proposeFill(input).days.flatMap((d) => d.items);
      proposedWithChoice += items.length;
      // Written out here rather than through withoutLeftOut, so the check does not lean on what it checks.
      const out = items.filter(
        (i) =>
          (leftOut.kinds as string[]).includes(i.kind) ||
          (i.kind === "saved_meal" && i.meal.source !== null && leftOut.sources.includes(i.meal.source)),
      );
      expect(out).toEqual([]);
    }
    expect(proposedWithChoice).toBeGreaterThan(100);
    expect(LEFT_OUT_CASES.filter((c) => c.leftOut.kinds.length > 0).length).toBeGreaterThan(20);
    expect(LEFT_OUT_CASES.filter((c) => c.leftOut.sources.length > 0).length).toBeGreaterThan(20);
  });

  it("never takes a day's planned kcal past the upper bound", () => {
    for (const day of allDays) {
      if (day.items.length === 0) continue;
      expect(scaled(day.after.figures.energyKcal, 1)).toBeLessThanOrEqual(scaled(day.targets!.energyKcal.upper, 1));
    }
  });

  it("proposes at most six items a day, each once", () => {
    for (const day of allDays) {
      expect(day.items.length).toBeLessThanOrEqual(MAX_FILL_ITEMS);
      expect(new Set(day.items.map(keyOf)).size).toBe(day.items.length);
    }
  });

  it("only adds: every day keeps its date, its starting reading and its targets, and after is before plus the items", () => {
    for (const { input, proposal } of filled) {
      const starts = [...input.days].sort((a, b) => a.date.localeCompare(b.date));
      expect(proposal.days.map((d) => [d.date, d.before, d.targets])).toEqual(
        starts.map((s) => [s.date, s.before, s.targets]),
      );
    }
    for (const day of allDays) {
      for (const key of ["energyKcal", "proteinG", "carbsG", "fatG"] as const) {
        const added = day.items.reduce((sum, item) => sum + scaled(item.figures[key], 1), 0);
        expect(scaled(day.after.figures[key], 1)).toBe(scaled(day.before.figures[key], 1) + added);
      }
    }
  });

  it("never adds an item that covers nothing of a need still open when it is added", () => {
    for (const day of allDays) {
      let planned = day.before;
      for (const item of day.items) {
        expect(helpsOn(item, planned, day.targets!)).toBe(true);
        planned = fillOutcome(planned, day.targets, [item]).after;
      }
    }
  });

  it("stops at the floor and the lower bound: the reading before the last item was still open", () => {
    for (const day of allDays) {
      if (day.items.length === 0) continue;
      const beforeLast = fillOutcome(day.before, day.targets, day.items.slice(0, -1));
      expect(beforeLast.closes).toBe(false);
    }
  });

  it("gives no items to a day without targets, a day already at the floor and the lower bound, or a day past the upper bound", () => {
    const untouched = allDays.filter(
      (d) =>
        d.targets === null ||
        d.gap!.closed ||
        scaled(d.before.figures.energyKcal, 1) > scaled(d.targets.energyKcal.upper, 1),
    );
    expect(untouched.length).toBeGreaterThan(10);
    for (const day of untouched) expect(day.items).toEqual([]);
  });

  it("keeps what it reached on a day left open: closes is false, and nothing left fits and helps", () => {
    const open = allDays.filter((d) => d.targets !== null && !d.closes);
    expect(open.length).toBeGreaterThan(10);
    for (const day of open) expect(day.afterGap?.closed ?? false).toBe(false);
    for (const { input, proposal } of filled) {
      for (const day of proposal.days) {
        if (day.targets === null || day.closes || day.items.length === MAX_FILL_ITEMS) continue;
        const { suggestions } = rankCandidates({
          date: day.date,
          planned: day.after,
          targets: day.targets,
          candidates: input.candidates,
          uses: [],
          exclude: day.items.map(refOf),
          includeOver: false,
          limit: 1000,
        });
        expect(suggestions.filter((s) => helpsOn(s, day.after, day.targets!))).toEqual([]);
      }
    }
  });

  it("lists in repeats every recipe proposed on two days or more, with those dates", () => {
    for (const { proposal } of filled) {
      const dates = new Map<string, string[]>();
      for (const day of proposal.days) {
        for (const item of day.items) {
          if (item.kind === "recipe") dates.set(item.recipe.id, [...(dates.get(item.recipe.id) ?? []), day.date]);
        }
      }
      const expected = [...dates].filter(([, d]) => d.length > 1).map(([id, d]) => [id, d]);
      expect(proposal.repeats.map((r) => [r.recipeId, r.dates]).sort()).toEqual(expected.sort());
    }
    expect(filled.some(({ proposal }) => proposal.repeats.length > 0)).toBe(true);
  });

  it("lists in repeatedItems every item of every kind proposed on two days or more, and repeats its recipes in its order", () => {
    for (const { proposal } of filled) {
      const dates = new Map<string, string[]>();
      for (const day of proposal.days) {
        for (const i of day.items) dates.set(keyOf(i), [...(dates.get(keyOf(i)) ?? []), day.date]);
      }
      const expected = [...dates].filter(([, d]) => d.length > 1);
      expect(proposal.repeatedItems.map((r) => [`${r.kind}:${r.id}`, r.dates]).sort()).toEqual(expected.sort());
      expect(proposal.repeats).toEqual(
        proposal.repeatedItems
          .filter((r) => r.kind === "recipe")
          .map((r) => ({ recipeId: r.id, name: r.name, dates: r.dates })),
      );
    }
    for (const kind of ["saved_meal", "food"] as const) {
      expect(filled.some(({ proposal }) => proposal.repeatedItems.some((r) => r.kind === kind))).toBe(true);
    }
  });

  it("answers each day's after and its gap as fillOutcome gives them from the day's before and targets", () => {
    for (const day of allDays) {
      expect(fillOutcome(day.before, day.targets, day.items)).toEqual({
        after: day.after,
        afterGap: day.afterGap,
        closes: day.closes,
      });
      expect(day.gap).toEqual(gapOf("future", day.targets, day.before));
    }
  });

  it("answers a proposal the API schema reads", () => {
    for (const { proposal } of filled) expect(() => FillProposalSchema.parse(proposal)).not.toThrow();
  });

  it("answers items whose add fields, with a date and an id, are a plan POST /entries/plan takes", () => {
    let n = 0;
    for (const { proposal } of filled) {
      const entries = proposal.days.flatMap((day) =>
        day.items.map((i) => ({ date: day.date, ...i.add, id: idOf(++n) })),
      );
      for (let at = 0; at < entries.length; at += MAX_ENTRY_BATCH) {
        const body = { entries: entries.slice(at, at + MAX_ENTRY_BATCH) };
        expect(PlanEntriesBodySchema.parse(body)).toEqual(body);
      }
    }
    expect(n).toBeGreaterThan(100);
  });
});

// --- The rule at work, on small libraries worked out by hand ---------------

const item = (n: number, name: string, kcal: number, protein: number): GapItem =>
  recipeGapItem(recipe(n, name, fig(kcal, protein)))!;

describe("proposeFill: the steps", () => {
  it("takes the top of the list, then ranks again with it added", () => {
    // 78 g and 870 kcal to go, 1170 kcal of room.
    const candidates = [item(1, "a", 600, 60), item(2, "b", 300, 20), item(3, "c", 500, 30)];
    // a is band 3 for protein (60 of 78). With a added: 18 g to go, so b (20 g) and c (30 g) are both band 4,
    // and c covers more of the 270 kcal left: calorie band 4 against b's 4. Name decides: b.
    const [day] = proposeFill({ days: [start(MONDAY)], candidates, uses: [] }).days;
    expect(day.items.map((i) => (i.kind === "recipe" ? i.recipe.name : ""))).toEqual(["a", "b"]);
    expect(day.after.figures).toEqual(fig(1930, 152));
    expect(day.closes).toBe(true);
  });

  it("skips an item that fits but covers nothing open, and takes the next that helps", () => {
    // Protein is met, 270 kcal to the lower bound: an item of 0 kcal and some protein covers nothing open.
    const before = reading(1630, 160);
    const candidates = [item(1, "protein water", 0, 20), item(2, "bread", 280, 8)];
    const [day] = proposeFill({ days: [start(MONDAY, before)], candidates, uses: [] }).days;
    expect(day.items.map(refOf)).toEqual([{ kind: "recipe", id: idOf(2) }]);
  });

  it("stops at six items", () => {
    const candidates = Array.from({ length: 10 }, (_, i) => item(i + 1, `bite ${i}`, 10, 1));
    const [day] = proposeFill({ days: [start(MONDAY)], candidates, uses: [] }).days;
    expect(day.items).toHaveLength(MAX_FILL_ITEMS);
    expect(day.closes).toBe(false);
  });

  it("counts an item added on one day as used for the next, so the next day prefers another", () => {
    // Either one alone takes the day to the floor and the lower bound exactly.
    const candidates = [item(1, "a", 870, 78), item(2, "b", 870, 78)];
    const { days } = proposeFill({ days: [start(addDays(MONDAY, 1)), start(MONDAY)], candidates, uses: [] });
    expect(days.map((d) => d.date)).toEqual([MONDAY, addDays(MONDAY, 1)]);
    expect(days.map((d) => d.items.map(refOf)[0].id)).toEqual([idOf(1), idOf(2)]);
    expect(days.map((d) => d.closes)).toEqual([true, true]);
  });

  it("counts what was shown before as used on its date", () => {
    const candidates = [item(1, "a", 700, 78), item(2, "b", 700, 78)];
    const shownBefore = [{ kind: "recipe" as const, id: idOf(1), date: MONDAY }];
    const [day] = proposeFill({ days: [start(MONDAY)], candidates, uses: [], shownBefore }).days;
    expect(day.items.map(refOf)[0].id).toBe(idOf(2));
  });

  it("answers no items for a day without targets, with gap and afterGap null", () => {
    const [day] = proposeFill({
      days: [start(MONDAY, reading(500, 10, null), null)],
      candidates: LIBRARY,
      uses: [],
    }).days;
    expect(day).toMatchObject({ items: [], gap: null, afterGap: null, closes: false });
    expect(day.after).toEqual(day.before);
  });

  it("answers the items without their ranking against the day", () => {
    const [day] = proposeFill({ days: [start(MONDAY)], candidates: LIBRARY, uses: [] }).days;
    for (const i of day.items) {
      expect(Object.keys(i)).not.toEqual(expect.arrayContaining(["after"]));
      expect(i).not.toHaveProperty("fits");
      expect(i).not.toHaveProperty("nearestUse");
    }
  });
});

describe("proposeFill on the replica library (fixture assertions)", () => {
  // Five weekdays after a breakfast and lunch of 1030 kcal and 72 g. These
  // pin what the rule gives this library, not a property of every library.
  const first = proposeFill({ days: WEEKDAYS.map((d) => start(d)), candidates: LIBRARY, uses: [] });
  const shownBefore = first.days.flatMap((d) => d.items.map((i) => ({ ...refOf(i), date: d.date })));
  const second = proposeFill({ days: WEEKDAYS.map((d) => start(d)), candidates: LIBRARY, uses: [], shownBefore });
  // Each day's items by name, whether it closes, and its figures after.
  const named = (days: FillDay[]) =>
    days.map((d) => [d.items.map(itemName), d.closes, d.after.figures.energyKcal, d.after.figures.proteinG]);

  it("proposes a different pair on each weekday, and closes four of the five", () => {
    expect(named(first.days)).toEqual([
      // Monday stays open at 2085 kcal and 147.5 g, 2.5 g under the floor. Seven
      // items tie on protein quarters and on recency, and Burrito plate (890 kcal)
      // is the only one in calorie quarter 4, so it goes first. Chicken fillet
      // follows, and nothing fits in the 115 kcal left. The library can close
      // the day (Chicken curry, Chicken fillet and Rahka come to about 1963 kcal
      // and 180.8 g), but the rule does not find that set.
      [["Burrito plate", "Chicken fillet"], false, 2085, 147.5],
      [["Salmon pasta", "Protein salad"], true, 2150, 162],
      [["Beef stew", "Turkey chili"], true, 2050, 155],
      [["Chicken bowl", "Salmon soup"], true, 2190, 152],
      [["Chicken curry", "Tofu stir fry"], true, 2120, 150],
    ]);
  });

  it("proposes something different on every day of a second proposal, which closes three of the five and leaves open Wednesday, which the first closed", () => {
    // The second proposal also puts the saved meal Burrito plate with the food
    // Chicken fillet on Wednesday and Friday. repeatedItems names both, and
    // repeats, which names recipes only, neither.
    const [wednesday, friday] = [WEEKDAYS[2], WEEKDAYS[4]];
    expect(second.repeatedItems).toEqual([
      { kind: "saved_meal", id: expect.any(String), name: "Burrito plate", dates: [wednesday, friday] },
      { kind: "food", id: expect.any(String), name: "Chicken fillet", dates: [wednesday, friday] },
    ]);
    expect(second.repeats).toEqual([]);
    expect(named(second.days)).toEqual([
      [["Chicken curry", "Tofu stir fry"], true, 2120, 150],
      [["Chicken bowl", "Salmon soup"], true, 2190, 152],
      [["Burrito plate", "Chicken fillet"], false, 2085, 147.5],
      [["Salmon pasta", "Protein salad"], true, 2150, 162],
      [["Burrito plate", "Chicken fillet"], false, 2085, 147.5],
    ]);
    const pairs = (days: FillDay[]) => days.map((d) => d.items.map(keyOf).sort().join(" + "));
    pairs(second.days).forEach((pair, i) => expect(pair).not.toBe(pairs(first.days)[i]));
  });
});

describe("fillOutcome and repeatsOf", () => {
  it("recomputes a day after a removal from its before and targets", () => {
    const a = item(1, "a", 600, 60);
    const b = item(2, "b", 300, 20);
    expect(fillOutcome(FIXED, LIBRARY_TARGETS, [a, b])).toMatchObject({
      after: { figures: fig(1930, 152), energy: { position: "within", distance: 270 } },
      afterGap: { proteinToFloorG: 0, energyToLowerKcal: 0, energyToUpperKcal: 270, closed: true },
      closes: true,
    });
    expect(fillOutcome(FIXED, LIBRARY_TARGETS, [a])).toMatchObject({
      after: { figures: fig(1630, 132) },
      afterGap: { proteinToFloorG: 18, energyToLowerKcal: 270 },
      closes: false,
    });
  });

  it("keeps the estimate mark of the reading it starts from", () => {
    const estimated = { ...FIXED, includesEstimate: true };
    const outcome = fillOutcome(estimated, LIBRARY_TARGETS, [item(1, "a", 100, 10)]);
    expect(outcome.after.includesEstimate).toBe(true);
    expect(outcome.afterGap?.includesEstimate).toBe(true);
  });

  it("lists recipes on two days or more, by first date and then name, and never a meal or a food", () => {
    const curry = item(1, "Curry", 600, 40);
    const chili = item(2, "Chili", 500, 40);
    const once = item(3, "Once", 400, 30);
    const bowl = { ...LIBRARY.find((i) => i.kind === "saved_meal")! };
    const days: Pick<FillDay, "date" | "items">[] = [
      { date: addDays(MONDAY, 2), items: [curry, bowl] },
      { date: MONDAY, items: [chili, curry, bowl] },
      { date: addDays(MONDAY, 1), items: [chili, once] },
    ];
    expect(repeatsOf(days)).toEqual([
      { recipeId: idOf(2), name: "Chili", dates: [MONDAY, addDays(MONDAY, 1)] },
      { recipeId: idOf(1), name: "Curry", dates: [MONDAY, addDays(MONDAY, 2)] },
    ]);
  });

  it("lists items of every kind on two days or more in repeatedItemsOf, by first date, then name, then kind and id", () => {
    const curry = item(1, "Curry", 600, 40);
    const bowl = LIBRARY.find((i) => i.kind === "saved_meal")!;
    const egg = LIBRARY.find((i) => i.kind === "food")!;
    const days: Pick<FillDay, "date" | "items">[] = [
      { date: addDays(MONDAY, 2), items: [curry, bowl, egg] },
      { date: MONDAY, items: [egg, curry] },
      { date: addDays(MONDAY, 1), items: [bowl, bowl] },
    ];
    const byName = [
      { kind: "recipe", id: idOf(1), name: "Curry", dates: [MONDAY, addDays(MONDAY, 2)] },
      { ...refOf(egg), name: itemName(egg), dates: [MONDAY, addDays(MONDAY, 2)] },
    ].sort((a, b) => a.name.localeCompare(b.name, "fi"));
    expect(repeatedItemsOf(days)).toEqual([
      ...byName,
      { ...refOf(bowl), name: itemName(bowl), dates: [addDays(MONDAY, 1), addDays(MONDAY, 2)] },
    ]);
  });

  it("reads a proposal from a server without repeatedItems as none", () => {
    const old = { days: [], repeats: [{ recipeId: idOf(1), name: "Curry", dates: [MONDAY, addDays(MONDAY, 1)] }] };
    const parsed = FillProposalSchema.parse(old);
    expect(parsed.repeatedItems).toEqual([]);
    expect(parsed.repeats).toEqual(old.repeats);
  });
});

describe("gapItemAt", () => {
  const curry = recipeGapItem(recipe(1, "Curry", fig(600, 40)))!;
  const bowl = LIBRARY.find((i) => i.kind === "saved_meal")!;
  const egg = LIBRARY.find((i) => i.kind === "food" && i.amount.portion !== null)!;
  const rahka = LIBRARY.find((i) => i.kind === "food" && i.amount.portion === null)!;

  it("computes an item's figures at another count, servings or weight", () => {
    expect(gapItemAt(curry, { kind: "recipe", recipeId: idOf(1), servings: 1.5 })?.figures).toEqual(fig(900, 60));
    expect(
      gapItemAt(bowl, { ...(bowl.add as { savedMealId: string }), kind: "saved_meal", count: 2 })?.figures,
    ).toEqual(fig(1280, 96, 120, 40));
    const at = gapItemAt(rahka, { kind: "food", foodId: refOf(rahka).id, amount: { grams: 100 } });
    expect(at?.figures).toEqual(fig(59, 10.5, 3.6, 0.2));
  });

  it("answers the item itself at its own portion count, and null at another portion or count, or for another item", () => {
    expect(gapItemAt(egg, egg.add)).toBe(egg);
    const add = egg.add as { kind: "food"; foodId: string; amount: { portionId: string; count: number } };
    expect(gapItemAt(egg, { ...add, amount: { ...add.amount, count: 3 } })).toBeNull();
    expect(gapItemAt(egg, { ...add, amount: { portionId: idOf(999), count: 2 } })).toBeNull();
    expect(gapItemAt(curry, { kind: "recipe", recipeId: idOf(2), servings: 1 })).toBeNull();
    expect(gapItemAt(curry, { kind: "saved_meal", savedMealId: idOf(1), count: 1 })).toBeNull();
  });
});

describe("the fill's request schemas", () => {
  it("take 1 to 14 distinct dates within 42 days, and the items shown before", () => {
    const ok = FillProposeBodySchema.parse({ dates: [MONDAY] });
    expect(ok).toEqual({ dates: [MONDAY], shownBefore: [] });
    const fourteen = Array.from({ length: 14 }, (_, i) => addDays(MONDAY, i * 3));
    expect(FillProposeBodySchema.safeParse({ dates: fourteen }).success).toBe(true);
    const refused = [
      { dates: [] },
      { dates: [...fourteen, addDays(MONDAY, 1)] },
      { dates: [MONDAY, MONDAY] },
      { dates: [MONDAY, addDays(MONDAY, 42)] },
      { dates: [MONDAY], shownBefore: [{ kind: "estimate", id: idOf(1), date: MONDAY }] },
    ];
    for (const body of refused) expect(FillProposeBodySchema.safeParse(body).success).toBe(false);
    expect(FillProposeBodySchema.safeParse({ dates: [addDays(MONDAY, 41), MONDAY] }).success).toBe(true);
  });

  it("take an item to replace only when it is in the proposal on that date", () => {
    const add = { kind: "recipe" as const, recipeId: idOf(1), servings: 1 };
    const body = { date: MONDAY, proposal: [{ date: MONDAY, add }], replace: { kind: "recipe", id: idOf(1) } };
    expect(FillAlternativesBodySchema.safeParse(body).success).toBe(true);
    expect(FillAlternativesBodySchema.safeParse({ ...body, date: addDays(MONDAY, 1) }).success).toBe(false);
    expect(FillAlternativesBodySchema.safeParse({ ...body, replace: { kind: "food", id: idOf(1) } }).success).toBe(
      false,
    );
  });

  it("plan every kind of add a proposal gives", () => {
    expect(PlanEntrySchema.options).toHaveLength(SuggestionAddSchema.options.length);
  });
});
