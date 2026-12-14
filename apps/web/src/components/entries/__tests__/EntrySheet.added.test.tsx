import { TEST_USER, fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import {
  TODAY,
  dayOf,
  estimateEntry,
  fakeEntryActions,
  foodEntry,
  mealEntry,
  recipeEntry,
} from "@/components/day/__tests__/support";
import { sectionStart } from "@/components/ui/styles";
import { useOptionalAuth } from "@/contexts/AuthContext";
import { TodayContext, type TodayState } from "@/hooks/useToday";
import { queryKeys } from "@/lib/queryKeys";
import type { Entry } from "@hovimestari/types";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { EntrySheet } from "../EntrySheet";

// ---------------------------------------------------------------------------
// The line under the entry sheet's date that says when the entry was added,
// on the account's clock. The app's today is Monday 16 November 2026, the
// clock runs from noon that day in UTC, and dates format as a British phone.
// The entries were added at 22:30 UTC on the 16th: already Tuesday morning in
// Tokyo and still Monday afternoon in Los Angeles, so a line read in UTC or
// in the machine's own zone cannot pass both.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext", () => ({
  ...jest.requireActual("@/contexts/AuthContext"),
  useOptionalAuth: jest.fn(() => null),
}));

const ADDED_AT = `${TODAY}T22:30:00.000Z`;
const FIGURES = { energyKcal: 243.3, proteinG: 14.5, carbsG: 12.1, fatG: 15.2 };
const TODAY_STATE: TodayState = { today: TODAY, holding: false, confirm: "fresh", unconfirmed: false, retry: () => {} };

beforeEach(() => {
  clockFrom(`${TODAY}T12:00:00Z`);
  setTestLocale("en-GB");
});
afterEach(() => jest.restoreAllMocks());

/** `entry` as a day answers it. */
function answered(entry: Entry): Entry {
  return dayOf([entry]).entries[0];
}

const KINDS: [string, () => Entry][] = [
  ["a food", () => answered(foodEntry("Rahka", 250, { createdAt: ADDED_AT }))],
  ["a saved meal", () => answered(mealEntry("Rahka", 1, FIGURES, { createdAt: ADDED_AT }))],
  ["a recipe", () => answered(recipeEntry("Rahka", 1.5, FIGURES, { createdAt: ADDED_AT }))],
  [
    "a serving from a batch",
    () =>
      answered(
        recipeEntry("Rahka", 1, FIGURES, {
          createdAt: ADDED_AT,
          cook: { id: "c0ffee00-0000-4000-8000-000000000001", date: "2026-11-14", servings: 4, differs: false },
        }),
      ),
  ],
  ["an estimate", () => answered(estimateEntry("Rahka", FIGURES, { createdAt: ADDED_AT }))],
];

/** The sheet over `entry`, with the account answered in `timeZone` when one is given. */
function renderSheet(entry: Entry, timeZone?: string) {
  const client = registerTestQueryClient(createTestQueryClient());
  if (timeZone) client.setQueryData(queryKeys.me(), { ...TEST_USER, timeZone });
  return render(
    <TodayContext.Provider value={TODAY_STATE}>
      <EntrySheet
        open
        returnFocusTo={null}
        onClose={jest.fn()}
        entry={entry}
        actions={fakeEntryActions()}
        focusAfterRemove={() => null}
      />
    </TodayContext.Provider>,
    { wrapper: queryWrapper(client) },
  );
}

const dialog = () => screen.getByRole("dialog", { name: "Rahka" });
const addedLine = () => dialog().querySelector<HTMLElement>("[data-entry-added]");
const dateField = () => within(dialog()).getByLabelText("Date") as HTMLInputElement;
/** The date field's own line, its room always kept, for a hint or a refusal. */
const dateLine = () => document.getElementById(`${dateField().id}-line`)!;

describe("EntrySheet, when an entry was added", () => {
  it.each(KINDS)("says when %s was added, under the date, in the account's time zone", (_kind, make) => {
    renderSheet(make(), "Asia/Tokyo");
    const line = addedLine()!;
    expect(line).toHaveTextContent(/^Added Tue 17 Nov at 07:30$/);
    // Under the date: a block of its own after the date's block, which ends in the field and the line the field
    // keeps for its hint or refusal.
    const dateBlock = line.previousElementSibling!;
    expect(dateBlock.lastElementChild).toBe(dateLine());
    expect(dateLine().previousElementSibling).toBe(dateField());
    // Set apart from that line as a block that starts a section is, so it never reads as part of a hint there.
    const classes = line.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(sectionStart.split(/\s+/)));
    // Muted and centred, in the sheet's small type.
    expect(classes).toEqual(expect.arrayContaining(["text-center", "text-sm", "text-ink-muted"]));
  });

  it("follows the account's zone, not the device's or UTC", () => {
    const entry = KINDS[2][1]();
    const tokyo = renderSheet(entry, "Asia/Tokyo");
    expect(addedLine()).toHaveTextContent(/^Added Tue 17 Nov at 07:30$/);
    tokyo.unmount();
    renderSheet(entry, "America/Los_Angeles");
    expect(addedLine()).toHaveTextContent(/^Added Mon 16 Nov at 14:30$/);
  });

  it("reads the signed-in user's zone while the account is not in the cache", () => {
    jest
      .mocked(useOptionalAuth)
      .mockReturnValue(fakeAuth("authenticated", { user: { ...TEST_USER, timeZone: "America/Los_Angeles" } }));
    renderSheet(KINDS[0][1]());
    expect(addedLine()).toHaveTextContent(/^Added Mon 16 Nov at 14:30$/);
  });

  it("writes the time the way the device's language does", () => {
    setTestLocale("en-US");
    renderSheet(KINDS[0][1](), "America/Los_Angeles");
    expect(addedLine()!.textContent!.replace(/\s/g, " ")).toBe("Added Mon, Nov 16 at 2:30 PM");
  });

  it("names the year of an entry added in another year", () => {
    renderSheet(answered(foodEntry("Rahka", 250, { createdAt: "2025-12-31T23:30:00.000Z" })), "America/Los_Angeles");
    expect(addedLine()).toHaveTextContent(/^Added Wed 31 Dec 2025 at 15:30$/);
  });

  it.each([
    ["no time at all, as a server one deploy behind answers", undefined],
    ["a time that is not an instant", "yesterday"],
  ])("shows no line and keeps no room for %s", (_case, createdAt) => {
    // The raw entry as an older server answers it, unparsed, as the web reads it.
    const raw = { ...KINDS[2][1]() } as Partial<Entry>;
    if (createdAt === undefined) delete raw.createdAt;
    else raw.createdAt = createdAt;
    renderSheet(raw as Entry, "Asia/Tokyo");
    expect(addedLine()).toBeNull();
    expect(dialog()).not.toHaveTextContent(/Added/);
    // The date's block ends in its own line, as it did before the line existed.
    expect(dateLine().nextElementSibling).toBeNull();
  });

  it("stays the same line, in the same place, as the date changes and is refused", () => {
    renderSheet(KINDS[2][1](), "Asia/Tokyo");
    const line = addedLine()!;
    const block = line.parentElement!;
    const before = [...block.children];

    // A future date brings the date's hint, in the line kept for it.
    fireEvent.change(dateField(), { target: { value: "2026-11-20" } });
    expect(dateLine()).toHaveTextContent("Future days hold planned entries.");
    // An emptied date is refused on Save, in the same line.
    fireEvent.change(dateField(), { target: { value: "" } });
    fireEvent.click(within(dialog()).getByRole("button", { name: "Save" }));
    expect(dateField()).toHaveAttribute("aria-invalid", "true");

    // Nothing joined or left the block, so nothing above the line grew: the line is where it was, saying what it said.
    expect([...block.children]).toEqual(before);
    expect(addedLine()).toBe(line);
    expect(line).toHaveTextContent(/^Added Tue 17 Nov at 07:30$/);
  });
});
