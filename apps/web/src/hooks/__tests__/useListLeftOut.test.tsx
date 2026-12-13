import { fakeAuth, TEST_USER } from "@/__tests__/helpers/auth";
import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { getMe } from "@/lib/api/users";
import { queryKeys } from "@/lib/queryKeys";
import { meQuery } from "@/lib/queryOptions";
import type { Me } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useListLeftOut } from "../useListLeftOut";

// useListLeftOut's adopt, with no account in the cache: the account it writes is the session's user with the
// answer's choice, and a Settings section that reads the account later still asks the server for it.

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/users", () => ({ getMe: jest.fn() }));
jest.mock("@/lib/api/settings", () => ({ setListLeftOut: jest.fn() }));

beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated", { user: TEST_USER }));
  jest.mocked(getMe).mockReset();
});

describe("adopt with no account cached", () => {
  it("writes the session's user with the answer's choice, and a later read of the account still asks the server", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const wrapper = queryWrapper(client);
    const { result } = renderHook(() => useListLeftOut(), { wrapper });
    expect(client.getQueryData(queryKeys.me())).toBeUndefined();

    act(() => result.current.adopt({ kinds: [], sources: ["Calori"] }));
    expect(client.getQueryData<Me>(queryKeys.me())?.listLeftOut).toEqual({ kinds: [], sources: ["Calori"] });
    await waitFor(() => expect(result.current.leftOut).toEqual({ kinds: [], sources: ["Calori"] }));
    // The hook itself never reads the account.
    expect(getMe).not.toHaveBeenCalled();

    // A Settings section opens and reads the account. What the server holds replaces the seed.
    const answered: Me = { ...TEST_USER, groceryStore: "none", listLeftOut: { kinds: [], sources: ["Calori"] } };
    jest.mocked(getMe).mockResolvedValue(answered);
    const settings = renderHook(() => useQuery(meQuery()), { wrapper });
    await waitFor(() => expect(settings.result.current.data).toEqual(answered));
    expect(getMe).toHaveBeenCalledTimes(1);
  });

  it("leaves an account already read as fresh as it was", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const wrapper = queryWrapper(client);
    client.setQueryData<Me>(queryKeys.me(), { ...TEST_USER, listLeftOut: { kinds: [], sources: [] } });
    const { result } = renderHook(() => useListLeftOut(), { wrapper });

    act(() => result.current.adopt({ kinds: ["recipe"], sources: [] }));
    expect(client.getQueryData<Me>(queryKeys.me())?.listLeftOut).toEqual({ kinds: ["recipe"], sources: [] });
    const settings = renderHook(() => useQuery(meQuery()), { wrapper });
    expect(settings.result.current.data?.listLeftOut).toEqual({ kinds: ["recipe"], sources: [] });
    expect(getMe).not.toHaveBeenCalled();
  });
});
