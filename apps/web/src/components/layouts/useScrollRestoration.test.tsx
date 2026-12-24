import { act, render } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSelectingState } from "@/utils/recipeUtils/selectingState";
import { useScrollRestoration } from "./useScrollRestoration";

let offset = 0;
const scrollTo = vi.fn((options: ScrollToOptions) => {
  offset = options.top ?? 0;
  window.dispatchEvent(new Event("scroll"));
});

/** The user scrolls the page */
const scrollBy = (top: number) => {
  offset = top;
  window.dispatchEvent(new Event("scroll"));
};

let go: ReturnType<typeof useNavigate>;

const Shell = () => {
  useScrollRestoration();
  go = useNavigate();
  return (
    <Routes>
      <Route path="/settings" element={<Link to="/settings/account">Account</Link>} />
      <Route path="/settings/account" element={<h1>Account</h1>} />
    </Routes>
  );
};

const renderAt = (url: string) => render(<MemoryRouter initialEntries={[url]}><Shell /></MemoryRouter>);

describe("useScrollRestoration", () => {
  beforeEach(() => {
    offset = 0;
    scrollTo.mockClear();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => offset });
  });
  afterEach(() => vi.useRealTimers());

  it("leaves the first page where the browser put it", () => {
    renderAt("/settings");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("starts a page opened from a scrolled one at the top", () => {
    const { getByText } = renderAt("/settings");
    scrollBy(640);
    act(() => getByText("Account").click());
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    expect(offset).toBe(0);
  });

  it("returns to where the page was on going back", () => {
    const { getByText } = renderAt("/settings");
    scrollBy(640);
    act(() => getByText("Account").click());
    scrollBy(30);
    act(() => void go(-1));
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 640 });
    expect(offset).toBe(640);
  });

  it("keeps the position when only the address is replaced", () => {
    renderAt("/settings");
    scrollBy(300);
    act(() => void go("/settings?q=1", { replace: true }));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(offset).toBe(300);
  });

  it("stays put when recipes start to be selected and when that ends", () => {
    renderAt("/settings");
    scrollBy(300);
    act(() => void go("/settings", { state: newSelectingState() }));
    scrollBy(900);
    act(() => void go(-1));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(offset).toBe(900);
  });

  it("returns to the place from before the address was replaced, without a scroll in between", () => {
    const { getByText } = renderAt("/settings");
    scrollBy(300);
    act(() => void go("/settings?q=1", { replace: true }));
    act(() => getByText("Account").click());
    act(() => void go(-1));
    expect(offset).toBe(300);
  });

  it("waits while the page it goes back to is still growing, then scrolls once", () => {
    vi.useFakeTimers();
    const height = vi.spyOn(document.documentElement, "scrollHeight", "get");
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 100 });
    const { getByText } = renderAt("/settings");
    scrollBy(640);
    act(() => getByText("Account").click());
    // The old page is not tall enough yet: the browser clamps the scroll
    height.mockReturnValue(500);
    scrollTo.mockImplementation((options) => {
      offset = Math.min(options.top ?? 0, 400);
    });
    act(() => void go(-1));
    expect(offset).toBe(400);
    scrollTo.mockClear();
    act(() => void vi.advanceTimersByTime(100));
    expect(scrollTo).not.toHaveBeenCalled();
    height.mockReturnValue(1200);
    scrollTo.mockImplementation((options) => {
      offset = options.top ?? 0;
    });
    act(() => void vi.advanceTimersByTime(100));
    expect(offset).toBe(640);
    // Done: whatever the person scrolls to afterwards stays
    scrollBy(900);
    act(() => void vi.advanceTimersByTime(500));
    expect(offset).toBe(900);
  });

  it("still gets there when the page replaces its address while it is growing", () => {
    vi.useFakeTimers();
    const height = vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(500);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 100 });
    const { getByText } = renderAt("/settings");
    scrollBy(640);
    act(() => getByText("Account").click());
    // The browser scrolls only as far as the page reaches so far
    scrollTo.mockImplementation((options) => {
      offset = Math.min(options.top ?? 0, height.getMockImplementation()!() - 100);
      window.dispatchEvent(new Event("scroll"));
    });
    act(() => void go(-1));
    act(() => void go("/settings?from=everyone", { replace: true }));
    expect(offset).toBe(400);
    height.mockReturnValue(1200);
    act(() => void vi.advanceTimersByTime(100));
    expect(offset).toBe(640);
  });

  it("stops waiting when the person scrolls on their own", () => {
    vi.useFakeTimers();
    const height = vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(500);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 100 });
    const { getByText } = renderAt("/settings");
    scrollBy(640);
    act(() => getByText("Account").click());
    act(() => void go(-1));
    window.dispatchEvent(new Event("wheel"));
    height.mockReturnValue(1200);
    scrollTo.mockClear();
    act(() => void vi.advanceTimersByTime(300));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
