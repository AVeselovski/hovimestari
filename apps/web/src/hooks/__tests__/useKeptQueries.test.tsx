import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { useKeptQueries } from "../useKeptQueries";

// A kept query stays in the cache while a host keeps it, and its answers
// render nothing in the host. The cache's collection is done at once here:
// it removes every query with no observer, which is what it removes once its
// idle time is out (test clients never collect on their own).

const KEY: QueryKey = ["kept", "list"];
let renders = 0;

function Host({ keys }: { keys: readonly QueryKey[] }): ReactElement {
  renders += 1;
  useKeptQueries(keys);
  return <p>Host</p>;
}

const collect = (client: QueryClient) =>
  act(() => client.removeQueries({ predicate: (query) => query.getObserversCount() === 0 }));

describe("useKeptQueries", () => {
  it("keeps a query through the cache's collection while kept, and lets it go once not", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    client.setQueryData(KEY, ["a row"]);
    const view = render(<Host keys={[KEY]} />, { wrapper: queryWrapper(client) });
    collect(client);
    expect(client.getQueryData(KEY)).toEqual(["a row"]);

    view.rerender(<Host keys={[]} />);
    collect(client);
    expect(client.getQueryData(KEY)).toBeUndefined();
  });

  it("renders nothing in the host when a kept query's answer lands", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    render(<Host keys={[KEY]} />, { wrapper: queryWrapper(client) });
    const before = renders;
    await act(async () => {
      client.setQueryData(KEY, ["a row"]);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(renders).toBe(before);
  });
});
