/** @jest-environment node */
import { readProviders } from "@/lib/providers";

// `connection()` only marks the read as request-time work, which needs a Next request around it.
jest.mock("next/server", () => ({ connection: jest.fn(async () => undefined) }));

const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>();

function answer(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
}

beforeEach(() => {
  process.env.BACKEND_URL = "http://backend.test";
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe("readProviders", () => {
  it("asks the backend's providers route", async () => {
    fetchMock.mockReturnValue(answer({ google: true, passwordReset: true }));
    await readProviders();
    expect(fetchMock).toHaveBeenCalledWith("http://backend.test/api/v1/auth/providers", expect.anything());
  });

  it.each([
    [
      { google: true, passwordReset: false },
      { google: true, passwordReset: false },
    ],
    [
      { google: false, passwordReset: true },
      { google: false, passwordReset: true },
    ],
    // An older server sends no reset switch, and always had reset on.
    [{ google: true }, { google: true, passwordReset: true }],
  ])("reads %j as %j", async (body, offered) => {
    fetchMock.mockReturnValue(answer(body));
    await expect(readProviders()).resolves.toEqual(offered);
  });

  it("keeps reset on but offers no Google when the backend cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(readProviders()).resolves.toEqual({ google: false, passwordReset: true });
  });

  it("keeps reset on but offers no Google when the backend answers something else", async () => {
    fetchMock.mockReturnValue(answer({ code: "internal" }, 500));
    await expect(readProviders()).resolves.toEqual({ google: false, passwordReset: true });
    fetchMock.mockReturnValue(answer({ passwordReset: false }));
    await expect(readProviders()).resolves.toEqual({ google: false, passwordReset: true });
  });
});
