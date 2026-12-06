import { GroceriesTab } from "@/components/groceries/GroceriesTab";
import { TickOutboxProvider } from "@/components/groceries/TickOutboxProvider";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { act, render, screen } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// The Groceries tab as its suites render it, with the real outbox and
// toasts, and helpers to read its rows. Each suite mocks
// `@/lib/api/groceries` and `@/contexts/AuthContext` itself.
// ---------------------------------------------------------------------------

/** The tab, with `beside` in the same tree and query client, such as a settings section that changes it. */
export function renderTab(beside?: ReactNode): void {
  render(
    <ToastProvider>
      <TickOutboxProvider>
        <GroceriesTab />
        {beside}
      </TickOutboxProvider>
      <ToastRegion />
    </ToastProvider>,
  );
}

export const row = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}(,|$)`) });
export const rows = () => screen.queryAllByRole("checkbox");
export const waitingLine = () => document.querySelector<HTMLElement>("[data-waiting-line]")!;
/** What every row shows: its name, whether it is ticked, its two lines of text and whether a tick waits. */
export const rowStates = () =>
  [...document.querySelectorAll<HTMLElement>("[data-grocery-line]")].map((li) => {
    const body = li.querySelector<HTMLElement>("[data-row-main]")!;
    return {
      key: li.dataset.groceryLine,
      checked: body.getAttribute("aria-checked"),
      name: li.querySelector("[data-line-name]")!.textContent,
      amount: li.querySelector("[data-line-amount]")!.textContent!.replaceAll(" ", " "),
      waiting: li.querySelector("[data-waiting-ring]") !== null,
    };
  });
export const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));

export function refusal(status: number, code: string): AxiosError {
  const response = { status, data: { code }, headers: {}, statusText: "", config: {} } as AxiosResponse;
  return new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, response);
}
