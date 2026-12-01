import { useAuth } from "@/contexts/AuthContext";
import { ProvidersProvider } from "@/contexts/ProvidersContext";
import { requestPasswordReset } from "@/lib/api/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import type { ReactNode } from "react";
import messages from "../../../../../../messages/en.json";
import { fakeAuth } from "../../../../../__tests__/helpers/auth";
import ForgotPasswordPage from "../page";

jest.mock("@/lib/api/auth", () => ({ requestPasswordReset: jest.fn() }));
const request = jest.mocked(requestPasswordReset);

const ANSWER = "If an account exists with that email address, you will receive a password reset link shortly.";
const UNAVAILABLE = "Password reset by email is not available here.";

// `passwordReset` left out stands for a server that does not send the switch.
function renderWith(passwordReset: boolean | undefined): void {
  render(<ForgotPasswordPage />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <ProvidersProvider google={false} passwordReset={passwordReset}>
        {children}
      </ProvidersProvider>
    ),
  });
}

function submit(email: string): void {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
}

jest.mock("@/contexts/AuthContext");
beforeEach(() => jest.mocked(useAuth).mockReturnValue(fakeAuth("unauthenticated")));
beforeEach(() => request.mockReset());

describe("ForgotPasswordPage", () => {
  it("checks the address before sending", async () => {
    render(<ForgotPasswordPage />);
    submit("not an address");
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it("gives the same answer whatever the address", async () => {
    request.mockResolvedValue(undefined);
    render(<ForgotPasswordPage />);
    submit("Ada@Example.com");
    expect(await screen.findByRole("status")).toHaveTextContent(ANSWER);
    expect(request).toHaveBeenCalledWith({ email: "ada@example.com" });
  });

  it("gives the same answer when the request is rate limited", async () => {
    request.mockRejectedValue(
      new AxiosError("limited", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 429,
        data: { code: "reset_rate_limited" },
      } as AxiosResponse),
    );
    render(<ForgotPasswordPage />);
    submit("ada@example.com");
    expect(await screen.findByRole("status")).toHaveTextContent(ANSWER);
  });

  it("says so when the server cannot be reached, and keeps the form", async () => {
    request.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    render(<ForgotPasswordPage />);
    submit("ada@example.com");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("cannot be reached"));
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("says reset is not available, with no form, when the server cannot send reset mail", () => {
    renderWith(false);
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send reset link" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/auth/sign-in");
  });

  it.each([
    ["has reset on", true],
    ["does not say, as an older server always had reset on", undefined],
  ])("shows the form when the server %s", (_, passwordReset) => {
    renderWith(passwordReset);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send reset link" })).toBeInTheDocument();
    expect(screen.queryByText(UNAVAILABLE)).not.toBeInTheDocument();
  });

  it("shows the catalog's line, by code, when the server turns the request away for having no reset", async () => {
    // The line is the server's code's own, so the test reads it from the catalog rather than repeating it.
    const line = (messages.errors as Record<string, string | undefined>)["password_reset_unavailable"];
    expect(line).toEqual(expect.stringMatching(/\S/));
    request.mockRejectedValue(
      new AxiosError("unavailable", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 404,
        data: { code: "password_reset_unavailable" },
      } as AxiosResponse),
    );
    renderWith(true);
    submit("ada@example.com");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(line!));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
