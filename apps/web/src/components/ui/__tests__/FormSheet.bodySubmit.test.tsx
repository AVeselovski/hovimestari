import { FormSheet } from "@/components/ui/FormSheet";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ReactElement } from "react";

// A submit button in the form sheet's body with `data-submit-mode`: it
// submits the form in that mode, through the guard every submit takes, and
// the sheet's own submit button stays at rest while it runs.

function Sheet({ onSubmit, body }: { onSubmit: (mode?: string) => Promise<void> | void; body?: () => ReactElement }) {
  const [submitting, setSubmitting] = useState(false);
  return (
    <FormSheet
      open
      onClose={jest.fn()}
      title="Fill days"
      returnFocusTo={null}
      dirty
      submitting={submitting}
      onSubmit={async (mode) => {
        setSubmitting(true);
        try {
          await onSubmit(mode);
        } finally {
          setSubmitting(false);
        }
      }}
      formError={null}
      idle="Add to plan"
      busy="Adding…"
    >
      {body ??
        (() => (
          <button type="submit" data-submit-mode="different">
            <span>Different proposal</span>
          </button>
        ))}
    </FormSheet>
  );
}

describe("FormSheet, a submit button in its body", () => {
  it("submits in its own mode, and the sheet's submit button in none", async () => {
    const onSubmit = jest.fn();
    render(<Sheet onSubmit={onSubmit} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Different proposal" })));
    expect(onSubmit).toHaveBeenLastCalledWith("different");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add to plan" })));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[1]).toEqual([undefined]);
  });

  it("goes through the in-flight guard, and leaves the sheet's submit button at rest while it runs", async () => {
    let settle: () => void = () => {};
    const onSubmit = jest.fn(() => new Promise<void>((resolve) => (settle = resolve)));
    render(<Sheet onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Different proposal" }));
    fireEvent.click(screen.getByRole("button", { name: "Different proposal" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to plan" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Adding…" })).not.toBeInTheDocument();
    await act(async () => settle());
    fireEvent.click(screen.getByRole("button", { name: "Add to plan" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[1]).toEqual([undefined]);
  });

  it("takes the mode from a press on the button's label", async () => {
    const onSubmit = jest.fn();
    render(<Sheet onSubmit={onSubmit} />);
    const label = screen.getByText("Different proposal");
    expect(label.tagName).toBe("SPAN");
    await act(async () => fireEvent.click(label));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenLastCalledWith("different");
  });

  it("leaves no mode behind from a press whose click was cancelled", async () => {
    const onSubmit = jest.fn();
    render(
      <Sheet
        onSubmit={onSubmit}
        body={() => (
          <button type="submit" data-submit-mode="different" onClick={(e) => e.preventDefault()}>
            Different proposal
          </button>
        )}
      />,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Different proposal" })));
    expect(onSubmit).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add to plan" })));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]).toEqual([undefined]);
  });

  it("leaves no mode behind from a press whose click was cancelled and stopped", async () => {
    const onSubmit = jest.fn();
    render(
      <Sheet
        onSubmit={onSubmit}
        body={() => (
          <button
            type="submit"
            data-submit-mode="different"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            Different proposal
          </button>
        )}
      />,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Different proposal" })));
    expect(onSubmit).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Add to plan" })));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]).toEqual([undefined]);
  });
});
