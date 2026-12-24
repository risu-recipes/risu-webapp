import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettledSearch } from "./useSettledSearch";

const load = vi.fn<(key: string) => Promise<string>>();

const render = (key: string | null, more: { isUrgent?: boolean; refreshKey?: number } = {}) =>
  renderHook((props: { key: string | null; isUrgent?: boolean; refreshKey?: number }) => useSettledSearch(props.key, load, { isUrgent: props.isUrgent ?? false, refreshKey: props.refreshKey ?? 0 }), { initialProps: { key, ...more } });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("a search that runs with every tap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    load.mockReset().mockImplementation((key) => Promise.resolve(`results of ${key}`));
  });
  afterEach(() => vi.useRealTimers());

  it("asks once after quick taps, and keeps the last results until the new ones are there", async () => {
    const { result, rerender } = render("egg");
    await wait(0);
    expect(result.current).toMatchObject({ results: "results of egg", isCurrent: true });
    rerender({ key: "egg,feta" });
    await wait(100);
    rerender({ key: "egg,feta,spinach" });
    await wait(100);
    expect(result.current).toMatchObject({ results: "results of egg", isCurrent: false });
    await wait(100);
    expect(load.mock.calls.map(([key]) => key)).toEqual(["egg", "egg,feta,spinach"]);
    expect(result.current).toMatchObject({ results: "results of egg,feta,spinach", isCurrent: true });
  });

  it("never lets a slow older answer win", async () => {
    const answers: Record<string, (value: string) => void> = {};
    load.mockImplementation((key) => new Promise((resolve) => (answers[key] = resolve)));
    const { result, rerender } = render("egg");
    rerender({ key: "feta" });
    await wait(250);
    await act(async () => answers.feta("new"));
    await act(async () => answers.egg("old"));
    expect(result.current.results).toBe("new");
  });

  it("asks at once while the results are on screen", async () => {
    const { rerender } = render("mine", { isUrgent: true });
    rerender({ key: "everyone", isUrgent: true });
    await wait(0);
    expect(load).toHaveBeenLastCalledWith("everyone");
  });

  it("has nothing without a key, also right after the first one", async () => {
    const { result, rerender } = render("egg");
    await wait(0);
    rerender({ key: null });
    expect(result.current).toMatchObject({ results: undefined, isCurrent: false });
    load.mockReturnValue(new Promise(() => {}));
    rerender({ key: "feta" });
    await wait(300);
    expect(result.current.results).toBeUndefined();
  });

  it("loads the same search again when the refresh key changes, keeping the results meanwhile", async () => {
    const { result, rerender } = render("egg");
    await wait(0);
    load.mockResolvedValue("again");
    rerender({ key: "egg", refreshKey: 1 });
    expect(result.current.results).toBe("results of egg");
    await wait(0);
    expect(result.current.results).toBe("again");
  });

  it("tells a failure instead of old results, and tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { result, rerender } = render("egg");
    await wait(0);
    load.mockRejectedValueOnce(new Error("offline"));
    rerender({ key: "feta" });
    await wait(250);
    expect(result.current).toMatchObject({ results: undefined, isCurrent: false, error: new Error("offline") });
    act(() => result.current.retry());
    await wait(0);
    expect(result.current).toMatchObject({ results: "results of feta", isCurrent: true, error: undefined });
  });

  it("runs a failed search again when the device is back online, and no other", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockRejectedValueOnce(new Error("offline"));
    const { result } = render("egg");
    await wait(0);
    expect(result.current.error).toBeDefined();
    act(() => void window.dispatchEvent(new Event("online")));
    await wait(0);
    expect(result.current).toMatchObject({ results: "results of egg", isCurrent: true, error: undefined });
    act(() => void window.dispatchEvent(new Event("online")));
    await wait(0);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
