import type { FC } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIST_CHUNK, useProgressiveList } from "./useProgressiveList";

type Callback = (entries: { isIntersecting: boolean }[]) => void;

/** The observers that are watching now: the hook makes a new one whenever it renders more */
let observers: { callback: Callback; disconnect: () => void; live: boolean }[] = [];

class FakeObserver {
  entry: (typeof observers)[number];
  constructor(callback: Callback) {
    this.entry = { callback, disconnect: () => {}, live: true };
    observers.push(this.entry);
  }

  observe() {}
  disconnect() {
    this.entry.live = false;
  }
}

/** The end of the list comes near the screen */
const reachEnd = () => act(() => observers.filter((observer) => observer.live).forEach((observer) => observer.callback([{ isIntersecting: true }])));

let go: ReturnType<typeof useNavigate>;

const List: FC<{ total: number; resetKey: string }> = ({ total, resetKey }) => {
  const list = useProgressiveList(total, resetKey);
  go = useNavigate();
  return (
    <>
      <p data-testid="count">{list.count}</p>
      <p data-testid="more">{String(list.hasMore)}</p>
      <div ref={list.sentinelRef} />
    </>
  );
};

const renderList = (total: number, resetKey = "a") =>
  render(<MemoryRouter><List total={total} resetKey={resetKey} /></MemoryRouter>);
const count = () => Number(screen.getByTestId("count").textContent);

describe("useProgressiveList", () => {
  beforeEach(() => {
    observers = [];
    sessionStorage.clear();
    vi.stubGlobal("IntersectionObserver", FakeObserver);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the first chunk, and one more each time the end comes near", () => {
    renderList(100);
    expect(count()).toBe(LIST_CHUNK);
    reachEnd();
    expect(count()).toBe(LIST_CHUNK * 2);
    reachEnd();
    expect(count()).toBe(LIST_CHUNK * 3);
  });

  it("stops at the end of the list and no longer watches", () => {
    renderList(40);
    reachEnd();
    expect(count()).toBe(40);
    expect(screen.getByTestId("more").textContent).toBe("false");
    expect(observers.some((observer) => observer.live)).toBe(false);
  });

  it("watches nothing when the list is one chunk", () => {
    renderList(LIST_CHUNK);
    expect(observers.some((observer) => observer.live)).toBe(false);
  });

  it("does not add anything while the end is far away", () => {
    renderList(100);
    act(() => observers.filter((observer) => observer.live).forEach((observer) => observer.callback([{ isIntersecting: false }])));
    expect(count()).toBe(LIST_CHUNK);
  });

  it("starts over at the first chunk when the filter, sort or search change", () => {
    const { rerender } = renderList(100);
    reachEnd();
    expect(count()).toBe(LIST_CHUNK * 2);
    rerender(<MemoryRouter><List total={100} resetKey="b" /></MemoryRouter>);
    expect(count()).toBe(LIST_CHUNK);
  });

  it("renders the same count again on coming back to the same history entry", () => {
    const first = renderList(100);
    reachEnd();
    reachEnd();
    expect(count()).toBe(LIST_CHUNK * 3);
    first.unmount();
    // The same entry (a new MemoryRouter has the key "default" again)
    renderList(100);
    expect(count()).toBe(LIST_CHUNK * 3);
  });

  it("does not take the count of another history entry", () => {
    renderList(100);
    reachEnd();
    expect(count()).toBe(LIST_CHUNK * 2);
    act(() => void go("/elsewhere"));
    cleanup();
    render(<MemoryRouter initialEntries={[{ pathname: "/", key: "other" }]}><List total={100} resetKey="a" /></MemoryRouter>);
    expect(count()).toBe(LIST_CHUNK);
  });

  it("renders everything where there is no IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    renderList(100);
    expect(count()).toBe(100);
    expect(screen.getByTestId("more").textContent).toBe("false");
  });
});
