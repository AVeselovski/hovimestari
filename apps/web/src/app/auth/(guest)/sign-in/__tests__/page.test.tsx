import { useAuth } from "@/contexts/AuthContext";
import { ProvidersProvider } from "@/contexts/ProvidersContext";
import { AuthRequestError } from "@/lib/errors";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { fakeAuth, testPassword } from "../../../../../__tests__/helpers/auth";
import SignInPage from "../page";

jest.mock("@/contexts/AuthContext");
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useSearchParams: () => mockParams }));

const signIn = jest.fn();
beforeEach(() => {
  mockParams = new URLSearchParams();
  signIn.mockReset();
  sessionStorage.clear();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("unauthenticated", { signIn }));
});

// `passwordReset` left out stands for a server that does not send the switch.
function renderPage({ google = false, passwordReset }: { google?: boolean; passwordReset?: boolean } = {}): void {
  render(<SignInPage />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProvidersProvider google={google} passwordReset={passwordReset}>
        {children}
      </ProvidersProvider>
    ),
  });
}

function fill(email: string, password: string): void {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("SignInPage", () => {
  it("shows the title, the fields and the links", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Email")).toHaveAttribute("name", "email");
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("name", "password");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Email")).toHaveAttribute("inputmode", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/auth/forgot-password",
    );
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/auth/sign-up");
  });

  it("shows field lines from the catalog and sends nothing for an empty form", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("keeps a line of room under every field, and room above the button for a refusal from md only", () => {
    renderPage();
    for (const label of ["Email", "Password"]) {
      const line = document.getElementById(screen.getByLabelText(label).id + "-line");
      expect(line).toHaveClass("min-h-5");
    }
    const alert = screen.getByRole("alert");
    expect(alert).toBeEmptyDOMElement();
    const tokens = alert.className.split(/\s+/);
    // Two lines of room from md, where the page would move the button under the pointer.
    expect(tokens).toContain("md:min-h-10");
    // None on a phone: no unprefixed or phone-width height, and no margin of its own,
    // so the empty line costs only the form's two stack gaps.
    expect(tokens.filter((c) => /^(max-md:)?(min-h|h)-/.test(c))).toEqual([]);
    expect(tokens.filter((c) => /^(max-md:)?m[tby]?-/.test(c))).toEqual([]);
    // Still in the layout, so the live region announces what it comes to say.
    expect(tokens).not.toContain("empty:hidden");
    expect(alert.parentElement!.className.split(/\s+/)).toEqual(expect.arrayContaining(["flex", "flex-col", "gap-2"]));
  });

  it("moves focus to the first invalid field on an invalid submit", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(screen.getByLabelText("Password")).toHaveFocus());
  });

  it("moves focus back to the form after a refusal, and announces it", async () => {
    signIn.mockRejectedValue(new AuthRequestError(401, "invalid_credentials"));
    renderPage();
    fill("ada@example.com", testPassword());
    // The alert line is on the page before its text: wait for the text itself.
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password."));
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("signs in with the normalised email", async () => {
    signIn.mockResolvedValue(undefined);
    const password = testPassword();
    renderPage();
    fill("  Ada@Example.com ", password);
    await waitFor(() => expect(signIn).toHaveBeenCalledWith({ email: "ada@example.com", password }));
  });

  it("shows the catalog's line for the server's code, never its message", async () => {
    signIn.mockRejectedValue(new AuthRequestError(401, "invalid_credentials"));
    renderPage();
    fill("ada@example.com", testPassword());
    // The alert line is on the page before its text: wait for the text itself.
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password."));
  });

  it("says the server cannot be reached when the request never got there", async () => {
    signIn.mockRejectedValue(new TypeError("Failed to fetch"));
    renderPage();
    fill("ada@example.com", testPassword());
    // The alert line is on the page before its text: wait for the text itself.
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Hovimestari cannot be reached right now."),
    );
  });

  it.each([
    ["reset=1", "Password updated. Sign in with your new password."],
    ["deleted=1", "Your account and everything in it are deleted."],
    ["error=google_failed", "Signing in with Google did not work."],
    ["error=google_email_taken", "Sign in with your password instead."],
    ["error=google_email_unverified", "Google has not verified this email address."],
    ["error=google_sign_up_closed", "This Google account's address cannot sign up here."],
    ["error=something_else", "Something went wrong. Try again."],
  ])("shows the line for ?%s", (query, text) => {
    mockParams = new URLSearchParams(query);
    renderPage();
    expect(screen.getByText(text, { exact: false })).toBeInTheDocument();
  });

  it("announces a Google sign-up the server refused, above the Google button and the form", () => {
    mockParams = new URLSearchParams("error=google_sign_up_closed");
    renderPage({ google: true });
    const alert = screen.getByText("This Google account's address cannot sign up here.");
    expect(alert).toHaveAttribute("role", "alert");
    const google = screen.getByRole("link", { name: "Continue with Google" });
    expect(alert.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      alert.compareDocumentPosition(screen.getByLabelText("Email")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("offers Google only when the deployment has it", () => {
    renderPage({ google: false });
    expect(screen.queryByRole("link", { name: "Continue with Google" })).not.toBeInTheDocument();
  });

  it("starts Google at the route handler and keeps ?redirect= for after the round trip", () => {
    mockParams = new URLSearchParams("redirect=/settings");
    renderPage({ google: true });
    const link = screen.getByRole("link", { name: "Continue with Google" });
    expect(link).toHaveAttribute("href", "/api/auth/google/start");
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(sessionStorage.getItem("postLoginRedirect")).toBe("/settings");
  });

  it("keeps no unsafe redirect for Google", () => {
    mockParams = new URLSearchParams("redirect=//evil.example");
    renderPage({ google: true });
    const link = screen.getByRole("link", { name: "Continue with Google" });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(sessionStorage.getItem("postLoginRedirect")).toBeNull();
  });

  it("offers the reset link only when the server can send reset mail", () => {
    renderPage({ passwordReset: false });
    expect(screen.queryByRole("link", { name: "Forgot your password?" })).not.toBeInTheDocument();
    // Everything else under the form stays.
    expect(screen.getByRole("link", { name: "Create an account" })).toBeInTheDocument();
  });

  it("offers the reset link when the server has reset on", () => {
    renderPage({ passwordReset: true });
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/auth/forgot-password",
    );
  });

  it("offers the reset link when the server does not say, as an older server always had it", () => {
    renderPage({ passwordReset: undefined });
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toBeInTheDocument();
  });
});
