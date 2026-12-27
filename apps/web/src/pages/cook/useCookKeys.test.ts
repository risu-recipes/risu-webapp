import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getCookKeyAction, useCookKeys } from "./useCookKeys";

describe("getCookKeyAction", () => {
  it("maps arrows and escape", () => {
    expect(getCookKeyAction("ArrowRight", false)).toBe("next");
    expect(getCookKeyAction("ArrowLeft", false)).toBe("previous");
    expect(getCookKeyAction("Escape", false)).toBe("close");
  });

  it("ignores other keys", () => {
    expect(getCookKeyAction("Enter", false)).toBeNull();
    expect(getCookKeyAction("a", false)).toBeNull();
  });

  it("ignores everything while typing in a field", () => {
    expect(getCookKeyAction("ArrowRight", true)).toBeNull();
    expect(getCookKeyAction("Escape", true)).toBeNull();
  });
});

describe("useCookKeys", () => {
  const press = (key: string, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

  it("calls the latest handlers and skips keys typed in inputs", () => {
    const first = { onNext: vi.fn(), onPrevious: vi.fn(), onClose: vi.fn() };
    const second = { onNext: vi.fn(), onPrevious: vi.fn(), onClose: vi.fn() };
    const { rerender, unmount } = renderHook((handlers) => useCookKeys(handlers), {
      initialProps: first,
    });
    rerender(second);

    press("ArrowRight");
    press("ArrowLeft");
    press("Escape");
    expect(first.onNext).not.toHaveBeenCalled();
    expect(second.onNext).toHaveBeenCalledTimes(1);
    expect(second.onPrevious).toHaveBeenCalledTimes(1);
    expect(second.onClose).toHaveBeenCalledTimes(1);

    const input = document.createElement("input");
    document.body.appendChild(input);
    press("ArrowRight", input);
    expect(second.onNext).toHaveBeenCalledTimes(1);
    input.remove();

    unmount();
    press("ArrowRight");
    expect(second.onNext).toHaveBeenCalledTimes(1);
  });

  it.each(["altKey", "ctrlKey", "metaKey"])("leaves arrows with %s to the browser", (modifier) => {
    const handlers = { onNext: vi.fn(), onPrevious: vi.fn(), onClose: vi.fn() };
    const { unmount } = renderHook(() => useCookKeys(handlers));
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, [modifier]: true }));
    expect(handlers.onPrevious).not.toHaveBeenCalled();
    unmount();
  });

  it("leaves the keys to an open sheet while paused", () => {
    const handlers = { onNext: vi.fn(), onPrevious: vi.fn(), onClose: vi.fn(), isPaused: true };
    const { unmount } = renderHook(() => useCookKeys(handlers));
    press("ArrowRight");
    press("Escape");
    expect(handlers.onNext).not.toHaveBeenCalled();
    expect(handlers.onClose).not.toHaveBeenCalled();
    unmount();
  });
});
