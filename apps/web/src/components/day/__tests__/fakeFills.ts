import { planEntries } from "@/lib/api/entries";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import {
  addRef,
  FillAlternativesBodySchema,
  fillOutcome,
  FillProposeBodySchema,
  gapItemAt,
  MAX_FILL_ALTERNATIVES,
  PlanEntriesBodySchema,
  proposeFill as proposeFillRule,
  rankCandidates,
  refOf,
  withoutLeftOut,
  type Entry,
  type FillAlternatives,
  type FillAlternativesBody,
  type FillProposal,
  type FillProposeBody,
  type GapItemRef,
  type PlanEntriesBody,
} from "@hovimestari/types";
import type { FakeDays } from "./fakeDays";
import { candidatesOf, listedOf, usesOf, useWindow } from "./fakeLibrary";
import { refused } from "./support";

// ---------------------------------------------------------------------------
// The fill's routes against a `FakeDays`, as the server answers them
// (apps/backend/src/services/reads/gap.ts, writes/entryPlans.ts), through the
// functions the server answers with: `proposeFill`, `rankCandidates` and
// `fillOutcome`. A body the route refuses answers 400. Uses are counted in
// the server's window around the dates asked about (fakeLibrary.ts). The
// propose and the alternatives rank only what the account's choice
// (`server.leftOut`) keeps, and answer that choice. The alternatives rebuild
// the items a day keeps from the whole library, as the server does, so an
// item left out after it was proposed still counts on its day.
// ---------------------------------------------------------------------------

const same = (a: GapItemRef, b: GapItemRef): boolean => a.kind === b.kind && a.id.toLowerCase() === b.id.toLowerCase();

/** `POST /fills/propose`. */
export function fakePropose(server: FakeDays, body: FillProposeBody): FillProposal {
  const parsed = FillProposeBodySchema.safeParse(body);
  if (!parsed.success) throw refused(400, "invalid_request");
  if (parsed.data.dates.some((d) => d < server.today)) throw refused(400, "fill_date_past");
  const days = [...parsed.data.dates].sort().map((date) => {
    const day = server.day(date);
    return { date, before: day.withPlan, targets: day.targets, untracked: day.untracked };
  });
  const proposal = proposeFillRule({
    days,
    candidates: listedOf(server).kept,
    uses: usesOf(server, useWindow(parsed.data.dates)),
    shownBefore: parsed.data.shownBefore,
  });
  return { ...proposal, leftOut: server.leftOut };
}

/** `POST /fills/alternatives`. */
export function fakeAlternatives(server: FakeDays, body: FillAlternativesBody): FillAlternatives {
  if (!FillAlternativesBodySchema.safeParse(body).success) throw refused(400, "invalid_request");
  const { date, proposal, replace } = body;
  if (date < server.today) throw refused(400, "fill_date_past");
  const day = server.day(date);
  // No gap: a day without targets, or an untracked one.
  if (day.targets === null || day.gap === null) return { alternatives: [], leftOut: server.leftOut };
  const candidates = candidatesOf(server);
  const onDay = proposal.filter((p) => p.date === date);
  const kept = onDay.flatMap(({ add }) => {
    if (same(addRef(add), replace)) return [];
    const candidate = candidates.find((c) => same(refOf(c), addRef(add)));
    const item = candidate ? gapItemAt(candidate, add) : null;
    if (item === null) throw refused(404, "fill_item_not_found");
    return [item];
  });
  const { suggestions } = rankCandidates({
    date,
    planned: fillOutcome(day.withPlan, day.targets, kept).after,
    targets: day.targets,
    candidates: withoutLeftOut(candidates, server.leftOut).kept,
    uses: [...usesOf(server, useWindow([date])), ...proposal.map((p) => ({ ...addRef(p.add), date: p.date }))],
    exclude: onDay.map((p) => addRef(p.add)),
    includeOver: false,
    limit: MAX_FILL_ALTERNATIVES,
  });
  return { alternatives: suggestions, leftOut: server.leftOut };
}

/**
 * `POST /entries/plan`: each entry planned on its date, in request order. An
 * id already held or removed is skipped, so a late retry never brings back
 * what Undo took. All or nothing, as the server: a missing item or portion
 * answers 404 before anything is added, and so does a portion of another food.
 */
export function fakePlan(server: FakeDays, body: PlanEntriesBody) {
  if (!PlanEntriesBodySchema.safeParse(body).success) throw refused(400, "invalid_request");
  const todo = body.entries.filter((e) => !server.entries.some((x) => x.id === e.id) && !server.removed.has(e.id));
  for (const e of todo) {
    if (e.kind === "recipe" && !server.recipes.has(e.recipeId)) throw refused(404, "recipe_not_found");
    if (e.kind === "saved_meal" && !server.meals.has(e.savedMealId)) throw refused(404, "saved_meal_not_found");
    if (e.kind === "food" && !server.foods.has(e.foodId)) throw refused(404, "food_not_found");
    if (e.kind === "food" && "portionId" in e.amount && !portionOnFood(server, e.foodId, e.amount.portionId)) {
      throw refused(404, "portion_not_found");
    }
  }
  for (const e of todo) server.add({ ...e, status: "planned" });
  const ids = body.entries.map((e) => e.id);
  const entries: Entry[] = server.entries.filter((e) => ids.includes(e.id)).map((e) => ({ ...e }));
  const dates = [...new Set(body.entries.map((e) => e.date))].sort();
  return {
    entries,
    days: dates.map((d) => server.day(d)),
    outcome: todo.length > 0 ? ("created" as const) : ("replayed" as const),
  };
}

/**
 * The portion is one the server knows, on that food. The fake keeps a food's
 * portion as its favourite's last amount, the one `candidatesOf` proposes.
 */
function portionOnFood(server: FakeDays, foodId: string, portionId: string): boolean {
  return (
    server.portionGrams.has(portionId) &&
    server.favourites.some((f) => f.id === foodId && f.lastAmount?.portion?.id === portionId)
  );
}

/** Points the mocked fill routes at `server`. The suite mocks `@/lib/api/fills` and `planEntries`. */
export function serveFills(server: FakeDays): void {
  jest.mocked(proposeFill).mockImplementation(async (body) => fakePropose(server, body));
  jest.mocked(getFillAlternatives).mockImplementation(async (body) => fakeAlternatives(server, body));
  jest.mocked(planEntries).mockImplementation(async (body) => fakePlan(server, body));
}
