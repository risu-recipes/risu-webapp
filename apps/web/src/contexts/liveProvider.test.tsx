import type { LiveHandlers } from "../hooks/useLiveEvents";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LiveProvider, useLive } from "./liveContext";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  useLiveEvents: vi.fn(),
  handlers: undefined as LiveHandlers | undefined,
}));

vi.mock("./authContext", () => ({ useAuth: () => ({ userLoggedIn: true, refresh: mocks.refresh }) }));
vi.mock("../hooks/useLiveEvents", () => ({
  useLiveEvents: (handlers: LiveHandlers, options: unknown) => {
    mocks.handlers = handlers;
    mocks.useLiveEvents(options);
  },
}));

const Probe = () => <p>{useLive().household}</p>;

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
  });

  it("loads the user again and reconnects when the household changed", () => {
    const { container } = render(
      <LiveProvider>
        <Probe />
      </LiveProvider>
    );
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith({ enabled: true, connection: 0 });
    send("household");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe("1");
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith({ enabled: true, connection: 1 });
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
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith({ enabled: true, connection: 0 });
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

  it("raises the household only after a reconnect and keeps the connection", () => {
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
    expect(mocks.useLiveEvents).toHaveBeenLastCalledWith({ enabled: true, connection: 0 });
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
});
