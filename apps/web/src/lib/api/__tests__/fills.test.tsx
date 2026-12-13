import { setTestLocale } from "@/__tests__/helpers/locale";
import { meal } from "@/components/day/__tests__/gapHarness";
import { FillProposal as FillProposalView } from "@/components/day/FillProposal";
import { proposalOf } from "@/components/day/fillState";
import { api } from "@/lib/api";
import {
  mealGapItem,
  proposeFill as ruleOf,
  summarizeDay,
  type FillProposal,
  type TargetRanges,
} from "@hovimestari/types";
import { render } from "@testing-library/react";
import type { AxiosAdapter } from "axios";
import { proposeFill } from "../fills";

// The web and the server deploy minutes apart. A web build that notes a saved
// meal or a food on two days can meet a server that answers no
// `repeatedItems`. The sheet works its notes out from the rows it shows, so
// such an answer, read through the real API function over the real axios
// instance with a fake transport, still notes the meal on both days.

const TODAY = "2026-11-16";
const TOMORROW = "2026-11-17";
const targets: TargetRanges = { energyKcal: { lower: 1900, upper: 2200 }, proteinG: { lower: 140, upper: 180 } };

/** The proposal the rule gives two empty days from one small meal, as a server without repeatedItems answers it. */
function oldAnswer(): Omit<FillProposal, "repeatedItems"> {
  const egg = mealGapItem(meal("Egg salad", 300, 20));
  const before = (date: string) => summarizeDay(date, TODAY, [], targets).withPlan;
  const rule = ruleOf({
    days: [TODAY, TOMORROW].map((date) => ({ date, before: before(date), targets })),
    candidates: [egg],
    uses: [],
  });
  return { days: rule.days, repeats: rule.repeats, leftOut: { kinds: [], sources: [] } };
}

const original = api.defaults.adapter;
// Dates as a British phone writes them.
beforeEach(() => setTestLocale("en-GB"));
afterEach(() => {
  api.defaults.adapter = original;
});

describe("a proposal from a server without repeatedItems", () => {
  it("is read as it came, and the sheet notes the saved meal on both days", async () => {
    const body = oldAnswer();
    expect(body.days.map((d) => d.items.length)).toEqual([1, 1]);
    expect(body.repeats).toEqual([]);
    const adapter: AxiosAdapter = async (config) => ({
      data: body,
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    api.defaults.adapter = adapter;

    const answer = await proposeFill({ dates: [TODAY, TOMORROW], shownBefore: [] });
    expect(answer).not.toHaveProperty("repeatedItems");

    const { container } = render(
      <FillProposalView
        proposal={proposalOf(answer)}
        today={TODAY}
        inert={false}
        proposing={false}
        held={false}
        onBack={() => {}}
        onSwap={() => {}}
        onRemove={() => {}}
      />,
    );
    const notes = [...container.querySelectorAll("[data-fill-repeat]")].map((n) => n.textContent);
    expect(notes).toEqual(["Also proposed for Tue 17 Nov.", "Also proposed for Mon 16 Nov."]);
  });
});
