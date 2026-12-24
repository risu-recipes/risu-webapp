import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchDelayMs, useUrlSearchText } from "./useUrlSearchText";

describe("useUrlSearchText", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts with the text of the URL and writes nothing", () => {
    const write = vi.fn();
    const { result } = renderHook(() => useUrlSearchText("soup", write));
    expect(result.current.searchText).toBe("soup");
    act(() => void vi.advanceTimersByTime(1000));
    expect(write).not.toHaveBeenCalled();
  });

  it("shows typed text at once and writes it when typing pauses", () => {
    const write = vi.fn();
    const { result } = renderHook(() => useUrlSearchText("", write));
    act(() => result.current.setSearchText("cur"));
    expect(result.current.searchText).toBe("cur");
    act(() => void vi.advanceTimersByTime(searchDelayMs - 1));
    expect(write).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(write).toHaveBeenCalledExactlyOnceWith("cur");
  });

  it("writes only the last text while typing continues", () => {
    const write = vi.fn();
    const { result } = renderHook(() => useUrlSearchText("", write));
    act(() => result.current.setSearchText("c"));
    act(() => void vi.advanceTimersByTime(200));
    act(() => result.current.setSearchText("cu"));
    act(() => void vi.advanceTimersByTime(200));
    expect(write).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(100));
    expect(write).toHaveBeenCalledExactlyOnceWith("cu");
  });

  it("writes a cleared field at once", () => {
    const write = vi.fn();
    const { result } = renderHook(() => useUrlSearchText("soup", write));
    act(() => result.current.setSearchText(""));
    expect(write).toHaveBeenCalledExactlyOnceWith("");
  });

  it("replaces the typed text when the URL changes by itself, and writes nothing for it", () => {
    const write = vi.fn();
    const { result, rerender } = renderHook(({ url }) => useUrlSearchText(url, write), { initialProps: { url: "cake" } });
    act(() => result.current.setSearchText("typing"));
    rerender({ url: "soup" });
    expect(result.current.searchText).toBe("soup");
    act(() => void vi.advanceTimersByTime(1000));
    expect(write).not.toHaveBeenCalled();
  });

  it("keeps a letter typed while the text before it is on its way to the URL", () => {
    const write = vi.fn();
    const { result, rerender } = renderHook(({ url }) => useUrlSearchText(url, write), { initialProps: { url: "" } });
    act(() => result.current.setSearchText("to"));
    act(() => void vi.advanceTimersByTime(searchDelayMs));
    act(() => {
      result.current.setSearchText("tom");
      rerender({ url: "to" });
    });
    expect(result.current.searchText).toBe("tom");
    act(() => void vi.advanceTimersByTime(searchDelayMs));
    expect(write).toHaveBeenLastCalledWith("tom");
    // Going back to a text that was typed before is a change of the URL like any other
    rerender({ url: "tom" });
    rerender({ url: "to" });
    expect(result.current.searchText).toBe("to");
  });

  it("keeps a letter typed right after clearing, before the URL is empty", () => {
    const { result, rerender } = renderHook(({ urlText }) => useUrlSearchText(urlText, vi.fn()), { initialProps: { urlText: "soup" } });
    act(() => result.current.setSearchText(""));
    act(() => {
      result.current.setSearchText("c");
      rerender({ urlText: "" });
    });
    expect(result.current.searchText).toBe("c");
  });

  it("keeps a typed space that the URL leaves out", () => {
    const { result, rerender } = renderHook(({ url }) => useUrlSearchText(url, vi.fn()), { initialProps: { url: "" } });
    act(() => result.current.setSearchText("tomato "));
    act(() => void vi.advanceTimersByTime(searchDelayMs));
    rerender({ url: "tomato" });
    expect(result.current.searchText).toBe("tomato ");
  });

  it("calls the latest write function", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ write }) => useUrlSearchText("", write), { initialProps: { write: first } });
    act(() => result.current.setSearchText("a"));
    rerender({ write: second });
    act(() => void vi.advanceTimersByTime(searchDelayMs));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("a");
  });
});
