import type { LiveHandlers } from "../hooks/useLiveEvents";
import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reportSessionRejected } from "../api/client";
import { LiveProvider, useLive } from "./liveContext";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  useLiveEvents: vi.fn(),
  handlers: undefined as LiveHandlers | undefined,
  getUnreadCount: vi.fn(),
}));

vi.mock("../api/notifications", () => ({ getUnreadCount: mocks.getUnreadCount }));

vi.mock("./authContext", () => ({ useAuth: () => ({ userLoggedIn: true, refresh: mocks.refresh }) }));
vi.mock("../hooks/useLiveEvents", () => ({
  useLiveEvents: (handlers: LiveHandlers, options: unknown) => {
    mocks.handlers = handlers;
    mocks.useLiveEvents(options);
  },
}));

const Probe = () => <p>{useLive().membership}</p>;

const Counters = () => {
  const { recipes, shoppingListVersion } = useLive();
  return <p>{`${recipes}/${shoppingListVersion}`}</p>;
};

const Unread = () => <p>{String(useLive().unreadNotifications)}</p>;

const send = (resource: string) => {
  act(() => mocks.handlers?.changed?.({ id: "1", topic: "t", type: "changed", payload: { resource } }));
};

describe("liveProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [] } });
    render(
      <LiveProvider>
        <Counters />
      </LiveProvider>
    );
    expect(screen.getByText("0/0")).toBeTruthy();
    act(() => hello());
    expect(screen.getByText("1/1")).toBeTruthy();

    act(() => mocks.handlers?.changed?.({ id: "2", topic: "user:u1", type: "changed", payload: { resource: "shoppingList", version: 4 } }));
    expect(screen.getByText("1/5")).toBeTruthy();

    act(() => hello());
    expect(screen.getByText("2/6")).toBeTruthy();

    // A newer list announced after the reconnect still counts
    act(() => mocks.handlers?.changed?.({ id: "3", topic: "user:u1", type: "changed", payload: { resource: "shoppingList", version: 5 } }));
    expect(screen.getByText("2/7")).toBeTruthy();
  });

  it("raises the membership only after a reconnect and keeps the connection", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [] } });
    render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    act(() => hello());
    expect(screen.getByText("0")).toBeTruthy();
    act(() => hello());
    expect(screen.getByText("1")).toBeTruthy();
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, connection: 0 }));
  });

  it("forgets the unread count after a reconnect, so it is loaded again", () => {
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [] } });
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
    const hello = () => mocks.handlers?.hello?.({ id: "1", topic: "user:u1", type: "hello", payload: { topics: [] } });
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
