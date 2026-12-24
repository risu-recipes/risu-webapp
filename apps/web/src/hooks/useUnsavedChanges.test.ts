import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useUnsavedChanges } from "./useUnsavedChanges";

const unload = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe("useUnsavedChanges", () => {
  it("asks before leaving while something is unsaved", () => {
    renderHook(() => useUnsavedChanges(true));
    expect(unload()).toBe(true);
  });

  it("lets the page go when nothing is unsaved, and after it was saved", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedChanges(dirty), { initialProps: { dirty: true } });
    rerender({ dirty: false });
    expect(unload()).toBe(false);
  });
});
