import { render } from "@testing-library/react";
import { useEffect, useRef, type ReactElement } from "react";
import { useFocusOnceClosed } from "../useFocusOnceClosed";

// The harness stands in for a view: a sheet that is open or closed, a control
// that may or may not be on the page yet, and a moment at which the sheet arms
// the hook with that control. `armKey` changing arms it once more.
interface HarnessProps {
  isOpen: boolean;
  showTarget: boolean;
  armKey: number;
  renderKey?: number;
}

function Harness({ isOpen, showTarget, armKey }: HarnessProps): ReactElement {
  const target = useRef<HTMLButtonElement>(null);
  const arm = useFocusOnceClosed(isOpen);
  // The hook's own effect runs first in a render, so an arm here counts from
  // the next render on, as a sheet's submit handler arms between renders.
  useEffect(() => {
    if (armKey > 0) arm(target);
  }, [arm, armKey]);
  return (
    <div>
      <button type="button">Elsewhere</button>
      {showTarget ? (
        <button type="button" ref={target}>
          Choose days
        </button>
      ) : null}
    </div>
  );
}

function targetButton(container: HTMLElement): HTMLElement | null {
  return Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Choose days") ?? null;
}

function blurAll(): void {
  (document.activeElement as HTMLElement | null)?.blur();
}

describe("useFocusOnceClosed", () => {
  it("moves focus to the target once the sheet has closed and the target is on the page", () => {
    const { container, rerender } = render(<Harness isOpen showTarget={false} armKey={1} />);
    expect(document.activeElement).toBe(document.body);

    // The sheet closes, and the control appears in the same render.
    rerender(<Harness isOpen={false} showTarget armKey={1} />);
    expect(document.activeElement).toBe(targetButton(container));
  });

  it("does not move focus while the sheet is open, even with the target on the page", () => {
    const { container, rerender } = render(<Harness isOpen showTarget armKey={1} />);
    expect(document.activeElement).toBe(document.body);
    rerender(<Harness isOpen showTarget armKey={1} renderKey={2} />);
    expect(document.activeElement).not.toBe(targetButton(container));

    rerender(<Harness isOpen={false} showTarget armKey={1} />);
    expect(document.activeElement).toBe(targetButton(container));
  });

  it("waits, closed, until the target is on the page", () => {
    const { container, rerender } = render(<Harness isOpen showTarget={false} armKey={1} />);
    rerender(<Harness isOpen={false} showTarget={false} armKey={1} />);
    expect(document.activeElement).toBe(document.body);

    rerender(<Harness isOpen={false} showTarget armKey={1} />);
    expect(document.activeElement).toBe(targetButton(container));
  });

  it("moves focus once and not again on later renders", () => {
    const { container, rerender } = render(<Harness isOpen showTarget={false} armKey={1} />);
    rerender(<Harness isOpen={false} showTarget armKey={1} />);
    const target = targetButton(container);
    expect(document.activeElement).toBe(target);

    // The person moves on. Later renders, and the sheet opening and closing
    // again without a new arm, leave focus where the person put it.
    blurAll();
    expect(document.activeElement).toBe(document.body);
    rerender(<Harness isOpen={false} showTarget armKey={1} renderKey={2} />);
    rerender(<Harness isOpen showTarget armKey={1} />);
    rerender(<Harness isOpen={false} showTarget armKey={1} />);
    expect(document.activeElement).toBe(document.body);
  });

  it("does nothing when it was never armed", () => {
    const { rerender } = render(<Harness isOpen showTarget armKey={0} />);
    rerender(<Harness isOpen={false} showTarget armKey={0} />);
    expect(document.activeElement).toBe(document.body);
  });

  it("moves focus nowhere after unmount", () => {
    const outside = document.createElement("button");
    outside.textContent = "Outside";
    document.body.appendChild(outside);
    try {
      const { unmount } = render(<Harness isOpen showTarget={false} armKey={1} />);
      outside.focus();
      unmount();
      expect(document.activeElement).toBe(outside);
    } finally {
      outside.remove();
    }
  });
});
