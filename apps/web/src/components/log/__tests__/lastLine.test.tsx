import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { FoodRow } from "@/components/foods/FoodRow";
import { fineliFood } from "@/components/foods/__tests__/support";
import type { LastAmount } from "@hovimestari/types";
import { render, renderHook } from "@testing-library/react";
import { useAmountLabels } from "../amountLabel";
import { useLastLine } from "../lastLine";

// ---------------------------------------------------------------------------
// A food's "Last" line in Recent and Favourites. Its words are the amount
// "+" names, and the dot before the grams travels with them: where the row
// is narrow, "· 110 g" moves down whole, as a changed batch's
// "· batch with changes" does. jsdom lays nothing out, so the test pins the
// structure that decides where the line may break.
// ---------------------------------------------------------------------------

const PORTION: LastAmount = {
  grams: 110,
  portion: { id: "00000000-0000-4000-9000-0000000000a1", unit: null, name: "Medium piece", count: 2 },
};
const GRAMS: LastAmount = { grams: 200, portion: null };
const nbsp = (text: string | null | undefined): string => (text ?? "").replace(/ /g, " ");
const tokens = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

function Row({ last }: { last: LastAmount }) {
  const lastLine = useLastLine();
  return (
    <ul>
      <FoodRow food={fineliFood("Banaani")} meta={lastLine(last)} onOpen={jest.fn()} />
    </ul>
  );
}

function renderRow(last: LastAmount) {
  const client = registerTestQueryClient(createTestQueryClient());
  const view = render(<Row last={last} />, { wrapper: queryWrapper(client) });
  const text = view.container.querySelector<HTMLElement>("[data-kind-line] > :last-child")!;
  return { ...view, text };
}

function amountOf(last: LastAmount): string {
  const client = registerTestQueryClient(createTestQueryClient());
  return renderHook(() => useAmountLabels(), { wrapper: queryWrapper(client) }).result.current.food(last);
}

describe("A food's Last line", () => {
  it("keeps the dot with the grams after it, so a narrow row moves '· 110 g' down whole", () => {
    const { text } = renderRow(PORTION);
    // The words "+" names, as the screen shows them.
    expect(nbsp(text.textContent)).toBe(`Last ${nbsp(amountOf(PORTION))}`);
    expect(nbsp(text.textContent)).toBe("Last 2 × Medium piece · 110 g");
    const tail = text.querySelector<HTMLElement>("[data-last-tail]")!;
    expect(nbsp(tail.textContent)).toBe("· 110 g");
    expect(tokens(tail)).toContain("whitespace-nowrap");
    // A breaking space stands right before the dot, so the line breaks there and nowhere inside the tail.
    expect(tail.previousSibling?.textContent).toMatch(/ $/);
    // Nothing up to the row forbids the line to wrap.
    for (let el: HTMLElement | null = text; el && el.tagName !== "LI"; el = el.parentElement) {
      expect(tokens(el)).not.toContain("truncate");
      expect(tokens(el)).not.toContain("whitespace-nowrap");
    }
  });

  it("reads a last amount in grams alone as one plain line", () => {
    const { text } = renderRow(GRAMS);
    expect(nbsp(text.textContent)).toBe("Last 200 g");
    expect(text.querySelector("[data-last-tail]")).toBeNull();
  });

  it("reads a portion that is gone as its grams, as '+' sends them", () => {
    const { text } = renderRow({ grams: 150, portion: { id: null, unit: null, name: "Pot", count: 1 } });
    expect(nbsp(text.textContent)).toBe("Last 150 g");
  });
});
