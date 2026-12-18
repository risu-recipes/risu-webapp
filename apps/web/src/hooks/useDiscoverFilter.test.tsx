import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDiscoverFilter } from "./useDiscoverFilter";

const renderFilter = (url: string) =>
  renderHook(() => ({ state: useDiscoverFilter(), location: useLocation() }), {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>,
  });

describe("useDiscoverFilter", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts from the URL", () => {
    const { result } = renderFilter("/discover?q=soup&language=de");
    expect(result.current.state.searchText).toBe("soup");
    expect(result.current.state.filter).toMatchObject({ search: "soup", language: "de" });
  });

  it("puts the search in the URL only once typing pauses", () => {
    const { result } = renderFilter("/discover?category=c1");
    act(() => result.current.state.setSearchText("curry"));
    expect(result.current.location.search).toBe("?category=c1");
    act(() => void vi.advanceTimersByTime(400));
    expect(result.current.location.search).toBe("?q=curry&category=c1");
    expect(result.current.state.filter.search).toBe("curry");
  });

  it("takes a cleared search at once, without a detour over the old text", () => {
    const { result } = renderFilter("/discover?q=soup&category=c1");
    act(() => {
      result.current.state.setSearchText("");
      result.current.state.update({ search: "" });
    });
    expect(result.current.state.filter.search).toBe("");
    expect(result.current.location.search).toBe("?category=c1");
    act(() => result.current.state.setSearchText("s"));
    expect(result.current.location.search).toBe("?category=c1");
    act(() => void vi.advanceTimersByTime(400));
    expect(result.current.location.search).toBe("?q=s&category=c1");
  });

  it("keeps the search when another part of the filter changes", () => {
    const { result } = renderFilter("/discover?q=soup");
    act(() => result.current.state.update({ language: "en", sort: "rating" }));
    expect(new URLSearchParams(result.current.location.search).toString()).toBe("q=soup&language=en&sort=rating");
  });

  it("keeps text typed while an earlier search is being written to the URL", () => {
    const { result } = renderFilter("/discover");
    act(() => result.current.state.setSearchText("ku"));
    act(() => void vi.advanceTimersByTime(300));
    act(() => result.current.state.setSearchText("kurbis"));
    expect(result.current.state.searchText).toBe("kurbis");
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current.state.searchText).toBe("kurbis");
    expect(result.current.location.search).toBe("?q=kurbis");
  });

  it("keeps text typed right after the page opened, whatever settles later", () => {
    const { result } = renderFilter("/discover");
    act(() => result.current.state.setSearchText("kurbis"));
    act(() => void vi.advanceTimersByTime(150));
    act(() => result.current.state.update({ category: "c1" }));
    expect(result.current.state.searchText).toBe("kurbis");
    act(() => void vi.advanceTimersByTime(600));
    expect(result.current.state.searchText).toBe("kurbis");
    expect(new URLSearchParams(result.current.location.search).get("q")).toBe("kurbis");
  });
});
