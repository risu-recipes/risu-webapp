import type { PublicInstance } from "@risu/shared/instance";
import type { LiveResource } from "@risu/shared/live";
import type { LiveHandlers } from "../hooks/useLiveEvents";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reportSessionRejected } from "../api/client";
import { testInstance } from "../test/instanceFixtures";
import { forgetServerVersion, isAppOutdated } from "../utils/serverVersion";
import { LiveProvider, useLive } from "./liveContext";

const mocks = vi.hoisted(() => ({
  auth: { userLoggedIn: true, isLoading: false },
  refresh: vi.fn(),
  useLiveEvents: vi.fn(),
  handlers: undefined as LiveHandlers | undefined,
  getUnreadCount: vi.fn(),
  instance: null as PublicInstance | null,
}));

vi.mock("../api/notifications", () => ({ getUnreadCount: mocks.getUnreadCount }));

vi.mock("../hooks/useInstance", () => ({ useInstance: () => ({ instance: mocks.instance }) }));
vi.mock("./authContext", () => ({ useAuth: () => ({ ...mocks.auth, refresh: mocks.refresh }) }));
vi.mock("../hooks/useLiveEvents", () => ({
  useLiveEvents: (handlers: LiveHandlers, options: unknown) => {
    mocks.handlers = handlers;
    mocks.useLiveEvents(options);
  },
}));

const Probe = () => <p>{useLive().membership}</p>;

const Counters = () => {
  const { recipes, shoppingListResyncs, shoppingListVersion } = useLive();
  return <p>{`${recipes}/${shoppingListResyncs}/${shoppingListVersion}`}</p>;
};

const Unread = () => <p>{String(useLive().unreadNotifications)}</p>;

const send = (resource: LiveResource) => {
  act(() => mocks.handlers?.changed?.({ id: "1", topic: "t", type: "changed", payload: { resource } }));
};

describe("liveProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { userLoggedIn: true, isLoading: false };
    mocks.instance = null;
    mocks.getUnreadCount.mockReturnValue(new Promise(() => {}));
  });

  it("loads the user again and reconnects when the viewer joined or left a household", () => {
    const { container } = render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 0 }));
    // A refused stream may be an ended session, which the auth context checks
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ onGiveUp: reportSessionRejected }));
    send("householdMembership");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe("1");
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 1 }));
  });

  it("connects while the session is still being read, and stops when it turns out to be a visitor", () => {
    mocks.auth = { userLoggedIn: false, isLoading: true };
    const { rerender } = render(<LiveProvider><Probe /></LiveProvider>);
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));
    expect(mocks.getUnreadCount).not.toHaveBeenCalled();
    mocks.auth = { userLoggedIn: false, isLoading: false };
    rerender(<LiveProvider><Probe /></LiveProvider>);
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("stops as soon as the instance says it is a demo, and does not wait to learn that it is none", () => {
    const { rerender } = render(<LiveProvider><Probe /></LiveProvider>);
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));
    mocks.instance = testInstance();
    rerender(<LiveProvider><Probe /></LiveProvider>);
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true }));
    mocks.instance = testInstance({ demo: { email: "demo@example.com", password: "demo-password" } });
    rerender(<LiveProvider><Probe /></LiveProvider>);
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("does not reload the user or reconnect when the household was only edited", () => {
    render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    send("household");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 0 }));
  });

  it("does not reconnect for other changes", () => {
    render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    send("householdInvites");
    send("recipe");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 0 }));
  });

  it("loads everything again when a connection starts, so changes sent before it listened are not lost", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt: null } });
    render(
      <LiveProvider>
        <Counters />
      </LiveProvider>
    );
    expect(screen.getByText("0/0/0")).toBeTruthy();
    act(() => hello());
    expect(screen.getByText("1/1/0")).toBeTruthy();

    act(() => mocks.handlers?.changed?.({ id: "2", topic: "user:u1", type: "changed", payload: { resource: "shoppingList", version: 4 } }));
    expect(screen.getByText("1/1/4")).toBeTruthy();

    act(() => hello());
    expect(screen.getByText("2/2/0")).toBeTruthy();
  });

  it("keeps the membership and the connection after a reconnect", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt: null } });
    render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    act(() => hello());
    expect(screen.getByText("0")).toBeTruthy();
    act(() => hello());
    expect(screen.getByText("0")).toBeTruthy();
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 0 }));
  });

  it("reads the account again after a reconnect only", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt: null } });
    render(<LiveProvider><Probe /></LiveProvider>);
    act(() => hello());
    expect(mocks.refresh).not.toHaveBeenCalled();
    act(() => hello());
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("notices when the server was updated while the connection was down", () => {
    const hello = (version: string) => act(() => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version, restoredAt: null } }));
    forgetServerVersion();
    render(<LiveProvider><Probe /></LiveProvider>);
    hello("1");
    hello("1");
    expect(isAppOutdated()).toBe(false);
    hello("2");
    expect(isAppOutdated()).toBe(true);
  });

  it("loads the app again when a backup was restored while the connection was down, whatever is signed in now", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const hello = (restoredAt: string | null) => act(() => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt } }));
    render(<LiveProvider><Probe /></LiveProvider>);
    hello("2026-12-01T10:00:00.000Z");
    hello("2026-12-01T10:00:00.000Z");
    expect(reload).not.toHaveBeenCalled();
    hello("2026-12-24T10:00:00.000Z");
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("forgets the unread count after a reconnect, so it is loaded again", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt: null } });
    render(
      <LiveProvider>
        <Unread />
      </LiveProvider>
    );
    act(() => hello());
    act(() => mocks.handlers?.changed?.({ id: "2", topic: "user:u1", type: "changed", payload: { resource: "notifications", unread: 2 } }));
    expect(screen.getByText("2")).toBeTruthy();
    act(() => hello());
    expect(screen.getByText("null")).toBeTruthy();
  });

  it("loads the unread count once for every badge, takes later counts from the events, and loads it again after a reconnect", async () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [], version: "1", restoredAt: null } });
    mocks.getUnreadCount.mockResolvedValue(3);
    render(
      <LiveProvider>
        <Unread />
        <Unread />
      </LiveProvider>
    );
    expect(await screen.findAllByText("3")).toHaveLength(2);
    act(() => hello());
    act(() => mocks.handlers?.changed?.({ id: "2", topic: "user:u1", type: "changed", payload: { resource: "notifications", unread: 4 } }));
    expect(screen.getAllByText("4")).toHaveLength(2);
    expect(mocks.getUnreadCount).toHaveBeenCalledTimes(1);
    mocks.getUnreadCount.mockResolvedValue(6);
    act(() => hello());
    await waitFor(() => expect(screen.getAllByText("6")).toHaveLength(2));
    expect(mocks.getUnreadCount).toHaveBeenCalledTimes(2);
  });
});
