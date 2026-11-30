import {
  fakeConnectionsServer,
  testConnection,
  type FakeConnectionsServer,
} from "@/__tests__/helpers/connectionsServer";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { openCreate, renderSection, rowOf, startConnectedAiTest } from "./connectedAiHarness";

jest.mock("@/contexts/AuthContext");
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));

// ---------------------------------------------------------------------------
// The section's two sheets, Connect an assistant and Activity, are siblings
// keyed by their open. Each keeps its last open after it closes, so if two
// opens could share a key React would mix the two sheets up: Activity then
// showed three times and none of them closed.
// ---------------------------------------------------------------------------

let server: FakeConnectionsServer;

beforeEach(() => {
  startConnectedAiTest();
  server = fakeConnectionsServer({
    connections: [testConnection({ name: "Claude", access: "read_write" })],
    availability: { connect: true, write: true },
  });
});

afterEach(() => {
  server.restore();
  jest.restoreAllMocks();
});

const openDialogs = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]')];

describe("Connect an assistant, then Activity", () => {
  it("shows one Activity sheet, and its Close closes it", async () => {
    renderSection();
    const create = await openCreate();
    fireEvent.click(within(create).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(openDialogs()).toHaveLength(0));

    const row = await waitFor(() => rowOf("Claude"));
    fireEvent.click(within(row).getByRole("button", { name: "Activity of Claude" }));
    const sheet = await screen.findByRole("dialog", { name: "Changes by Claude" });
    await act(async () => {});
    expect(openDialogs()).toEqual([sheet]);

    fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(openDialogs()).toHaveLength(0));
  });
});
