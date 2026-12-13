import { describe, expect, it } from "@jest/globals";
import {
  FillAlternativesSchema,
  FillProposalSchema,
  itemSource,
  leftOutSize,
  ListLeftOutBodySchema,
  MAX_LEFT_OUT_SOURCES,
  mealGapItem,
  normalLeftOut,
  NOTHING_LEFT_OUT,
  rankCandidates,
  refOf,
  sameLeftOut,
  SuggestionListSchema,
  withoutLeftOut,
  type DayReading,
  type GapItem,
  type ListLeftOut,
} from "../index.js";
import { fig, LIBRARY, LIBRARY_TARGETS, meal, MEALS } from "./fixtures/gapLibrary.js";

// What the person leaves out of the gap's list and the fill: kinds, and saved
// meals by source, compared exactly. The replica library's meals all come
// from "Wolt". One meal here is from "Calori" and one has no source.

const CALORI = mealGapItem(meal(6, "Calori box", fig(600, 40), { source: "Calori" }));
const NO_SOURCE = mealGapItem(meal(7, "Home leftovers", fig(500, 30), { source: null }));
const ITEMS: GapItem[] = [...LIBRARY, CALORI, NO_SOURCE];

const leftOut = (kinds: ListLeftOut["kinds"], sources: string[] = []): ListLeftOut => ({ kinds, sources });
const keys = (items: readonly { kind: string }[]) =>
  items.map((i) => `${refOf(i as GapItem).kind}:${refOf(i as GapItem).id}`);

describe("withoutLeftOut", () => {
  it("keeps every item, in order, when nothing is left out", () => {
    expect(withoutLeftOut(ITEMS, NOTHING_LEFT_OUT)).toEqual({ kept: ITEMS, leftOutCount: 0 });
  });

  it("takes out the meals of a left-out source only", () => {
    const { kept, leftOutCount } = withoutLeftOut(ITEMS, leftOut([], ["Calori"]));
    expect(leftOutCount).toBe(1);
    expect(kept).toEqual(ITEMS.filter((i) => i !== CALORI));
  });

  it("takes out every saved meal when the kind is left out, sourced or not", () => {
    const { kept, leftOutCount } = withoutLeftOut(ITEMS, leftOut(["saved_meal"]));
    expect(kept.some((i) => i.kind === "saved_meal")).toBe(false);
    expect(leftOutCount).toBe(MEALS.length + 2);
    expect(kept).toEqual(ITEMS.filter((i) => i.kind !== "saved_meal"));
  });

  it("takes out recipes and foods by their kind", () => {
    expect(withoutLeftOut(ITEMS, leftOut(["recipe", "food"])).kept.every((i) => i.kind === "saved_meal")).toBe(true);
  });

  it("never takes a food by its catalogue source: fineli, off and own are no meal source", () => {
    const foods = ITEMS.filter((i) => i.kind === "food");
    expect(foods.length).toBeGreaterThan(0);
    expect(foods.every((i) => i.kind === "food" && i.food.source === "fineli")).toBe(true);
    const { kept } = withoutLeftOut(ITEMS, leftOut([], ["fineli", "off", "own"]));
    expect(kept).toEqual(ITEMS);
    expect(foods.map(itemSource)).toEqual(foods.map(() => null));
  });

  it("keeps a meal with no source, and a meal from a source not left out", () => {
    const { kept } = withoutLeftOut(ITEMS, leftOut([], ["Calori", "Foodora"]));
    expect(kept).toContain(NO_SOURCE);
    expect(kept.filter((i) => itemSource(i) === "Wolt")).toHaveLength(MEALS.length);
  });

  it("compares a source exactly", () => {
    expect(withoutLeftOut(ITEMS, leftOut([], ["calori"])).leftOutCount).toBe(0);
    expect(withoutLeftOut(ITEMS, leftOut([], ["Calori "])).leftOutCount).toBe(0);
  });
});

describe("rankCandidates with items left out", () => {
  const planned: DayReading = { figures: fig(1030, 72), energy: null, protein: null, includesEstimate: false };
  const rank = (candidates: readonly GapItem[]) =>
    rankCandidates({
      date: "2026-12-03",
      planned,
      targets: LIBRARY_TARGETS,
      candidates,
      uses: [],
      includeOver: true,
      limit: 50,
    }).suggestions;

  it("orders what is kept as the whole list orders it, with the left-out items removed", () => {
    for (const choice of [leftOut([], ["Calori"]), leftOut(["saved_meal"]), leftOut(["recipe"], ["Wolt"])]) {
      const removed = new Set(keys(ITEMS.filter((i) => !withoutLeftOut([i], choice).kept.length)));
      expect(removed.size).toBeGreaterThan(0);
      const whole = keys(rank(ITEMS)).filter((k) => !removed.has(k));
      expect(keys(rank(withoutLeftOut(ITEMS, choice).kept))).toEqual(whole);
    }
  });
});

describe("the stored choice", () => {
  it("normalises a body: kinds in their order once, sources once in Finnish order", () => {
    const body = ListLeftOutBodySchema.parse({
      kinds: ["food", "saved_meal", "food"],
      sources: ["  Wolt ", "Ärrä", "Calori", "Wolt", "Öljy", "Zeta"],
    });
    expect(normalLeftOut(body)).toEqual({
      kinds: ["saved_meal", "food"],
      sources: ["Calori", "Wolt", "Zeta", "Ärrä", "Öljy"],
    });
  });

  it("refuses an unknown kind, a blank or too long source, too many sources and any other field", () => {
    const ok = { kinds: [], sources: [] };
    expect(ListLeftOutBodySchema.safeParse(ok).success).toBe(true);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, kinds: ["estimate"] }).success).toBe(false);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, sources: ["  "] }).success).toBe(false);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, sources: ["x".repeat(41)] }).success).toBe(false);
    const many = Array.from({ length: MAX_LEFT_OUT_SOURCES + 1 }, (_, n) => `s${n}`);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, sources: many }).success).toBe(false);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, sources: many.slice(1) }).success).toBe(true);
    expect(ListLeftOutBodySchema.safeParse({ ...ok, tags: [] }).success).toBe(false);
    expect(ListLeftOutBodySchema.safeParse({ kinds: [] }).success).toBe(false);
  });

  it("drops a repeated kind or source before it checks the limits, so a repeat never counts against one", () => {
    const kinds = ListLeftOutBodySchema.safeParse({ kinds: ["recipe", "recipe", "recipe", "recipe"], sources: [] });
    expect(kinds.success && kinds.data.kinds).toEqual(["recipe"]);
    const distinct = Array.from({ length: MAX_LEFT_OUT_SOURCES }, (_, n) => `s${n}`);
    // A repeat that only matches once trimmed is the same source.
    const sources = ListLeftOutBodySchema.safeParse({ kinds: [], sources: [...distinct, " s0 ", "s1"] });
    expect(sources.success && sources.data.sources).toEqual(distinct);
    expect(ListLeftOutBodySchema.safeParse({ kinds: [], sources: [...distinct, "s50"] }).success).toBe(false);
  });

  it("counts and compares choices", () => {
    expect(leftOutSize(leftOut(["recipe"], ["Calori", "Wolt"]))).toBe(3);
    expect(sameLeftOut(leftOut(["recipe"], ["Calori"]), leftOut(["recipe"], ["Calori"]))).toBe(true);
    expect(sameLeftOut(leftOut(["recipe"], []), leftOut([], ["recipe"]))).toBe(false);
    // A source that holds a line break is still one source.
    expect(sameLeftOut(leftOut([], ["a\nb"]), leftOut([], ["a", "b"]))).toBe(false);
  });
});

describe("answers from a server that does not send what is left out", () => {
  it("read as nothing left out, and leftOutCount 0", () => {
    const list = SuggestionListSchema.parse({ date: "2026-12-03", gap: null, suggestions: [], overCount: 0 });
    expect(list).toMatchObject({ leftOut: NOTHING_LEFT_OUT, leftOutCount: 0 });
    expect(FillProposalSchema.parse({ days: [], repeats: [] }).leftOut).toEqual(NOTHING_LEFT_OUT);
    expect(FillAlternativesSchema.parse({ alternatives: [] }).leftOut).toEqual(NOTHING_LEFT_OUT);
  });
});
