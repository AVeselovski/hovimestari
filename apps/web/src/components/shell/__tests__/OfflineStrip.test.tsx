import { AuthPage } from "@/components/auth/AuthPage";
import { toastRoot, toastViewport, zSheet } from "@/components/ui/styles";
import { useAuth } from "@/contexts/AuthContext";
import { act, render, screen } from "@testing-library/react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { AppShell } from "../AppShell";

// The offline strip is laid over the bottom of the page, where toasts show,
// so nothing on the page moves when it shows or goes. jsdom has no layout,
// so these tests hold the classes that place it out of flow and on the
// toasts' own line, and the layers that put a toast over it and a sheet over
// both. docs/app/shell.md#offline holds what the browser sweep measured.

jest.mock("@/contexts/AuthContext");
jest.mock("next/navigation", () => ({ usePathname: () => "/groceries" }));

function setOnline(online: boolean): void {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });
}

function goOffline(): void {
  act(() => {
    setOnline(false);
    window.dispatchEvent(new Event("offline"));
  });
}

const tokens = (className: string): string[] => className.split(/\s+/).filter(Boolean);
/** The classes that place a box, without its looks or layer. */
const placement = (className: string): string[] =>
  tokens(className).filter((c) => /^(md:)?(fixed|absolute|inset-x-0|h-0|bottom-|left-|right-|mx-auto|max-w-)/.test(c));
const layer = (className: string): number => {
  const z = tokens(className).find((c) => /^z-\d+$/.test(c));
  if (!z) throw new Error(`no z-index in ${className}`);
  return Number(z.slice(2));
};

const strip = (): HTMLElement => screen.getByRole("status");
const stripLine = (): HTMLElement => strip().parentElement!;

beforeEach(() => {
  setOnline(true);
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
});

describe("the offline strip in the app", () => {
  it("is laid over the page, out of the shell's flow, so the page under the header starts in the same place either way", () => {
    render(<AppShell>{null}</AppShell>);
    const main = screen.getByRole("main");
    const before = main.previousElementSibling;
    goOffline();
    expect(stripLine().className).toMatch(/(^|\s)fixed(\s|$)/);
    expect(tokens(strip().className)).toContain("absolute");
    // Whatever sat right before <main> still does: the strip adds no box to the column.
    const inFlow = [...main.parentElement!.children].filter((el) => !tokens(el.className).includes("fixed"));
    expect(inFlow[inFlow.indexOf(main) - 1]).toBe(before);
    // It is mounted beside the toast region, outside the shell's frame altogether.
    const frame = main.closest(".h-dvh")!;
    expect(frame.contains(stripLine())).toBe(false);
    expect(stripLine().parentElement).toBe(frame.parentElement);
  });

  it("hangs from the toasts' own line, in the toasts' own box, so the two share one position rule", () => {
    render(<AppShell>{null}</AppShell>);
    goOffline();
    expect(placement(stripLine().className).sort()).toEqual(placement(toastViewport).sort());
    expect(placement(strip().className).sort()).toEqual(placement(toastRoot).sort());
    // Clear of the tab bar's height and the home indicator on a phone, from the page's gutter at every width.
    expect(tokens(stripLine().className)).toContain(
      "bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom)+var(--spacing-hang))]",
    );
    expect(tokens(strip().className)).toEqual(
      expect.arrayContaining(["left-(--page-pad-left)", "right-(--page-pad-right)", "max-w-page"]),
    );
  });

  it("sits under a toast and under every sheet, so a toast covers it and it never covers a sheet's buttons", () => {
    render(<AppShell>{null}</AppShell>);
    goOffline();
    expect(layer(stripLine().className)).toBeLessThan(layer(toastViewport));
    expect(layer(stripLine().className)).toBeLessThan(layer(zSheet));
  });

  it("is a solid surface with a rule, and no shadow, so it reads over whatever scrolls under it", () => {
    render(<AppShell>{null}</AppShell>);
    goOffline();
    const classes = tokens(strip().className);
    expect(classes).toEqual(expect.arrayContaining(["bg-surface", "border", "border-rule", "text-ink"]));
    expect(classes.some((c) => /shadow|gradient|backdrop|blur|\/\d+$/.test(c))).toBe(false);
  });

  it("is one status, kept through later renders, so it is read out once as the connection drops", () => {
    const view = render(<AppShell>{null}</AppShell>);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    goOffline();
    const first = strip();
    expect(first).toHaveTextContent("You are offline.");
    // Another offline event and a new page under the shell leave the same node and words.
    goOffline();
    view.rerender(<AppShell>{<p>Another page</p>}</AppShell>);
    expect(screen.getAllByRole("status")).toEqual([first]);
    expect(first).toHaveTextContent("You are offline.");
  });
});

describe("the offline strip on a guest page", () => {
  it("is laid over the bottom of the guest column, and the column keeps room at its end so the strip covers nothing there", () => {
    render(
      <AuthPage title="Sign in">
        <button type="button">Sign in</button>
      </AuthPage>,
    );
    const main = screen.getByRole("main");
    expect(tokens(main.className)).toContain("pb-[calc(var(--safe-bottom)+var(--spacing-guest-end))]");
    goOffline();
    expect(strip()).toHaveTextContent("You are offline.");
    expect(stripLine().className).toMatch(/(^|\s)fixed(\s|$)/);
    expect(tokens(stripLine().className)).toContain("bottom-[calc(var(--safe-bottom)+var(--spacing-hang))]");
    // After the column, not above it: nothing in the column moves down.
    expect(main.nextElementSibling).toBe(stripLine());
    expect(main.previousElementSibling).toBeNull();
  });

  it("says so while the server cannot be reached, too", () => {
    jest.mocked(useAuth).mockReturnValue(fakeAuth("offline"));
    render(<AuthPage title="Not signed in">{null}</AuthPage>);
    expect(strip()).toHaveTextContent("You are offline.");
  });
});
