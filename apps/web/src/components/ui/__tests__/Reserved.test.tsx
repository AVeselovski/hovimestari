import { Reserved } from "@/components/ui/Reserved";
import { render } from "@testing-library/react";

// Reserved lays each form invisibly in the line's cell. Forms may be strings
// or elements, and an element needs no key of its own.

describe("Reserved", () => {
  it("lays every element form, keyed or not, without a key clash", () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <Reserved longest={[<b>one</b>, <b>two</b>, "three", "three"]} className="">
          <span>shown</span>
        </Reserved>,
      );
      const forms = [...container.querySelectorAll("[data-reserved] > .invisible")].map((f) => f.textContent);
      expect(forms).toEqual(["one", "two", "three"]);
      expect(error.mock.calls.flat().join(" ")).not.toMatch(/same key/);
    } finally {
      error.mockRestore();
    }
  });
});
