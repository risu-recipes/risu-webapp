import { toast } from "@heroui/react";
import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { undoToast } from "@/utils/undoToast";
import { Toasts } from "./toasts";

const show = (add: () => void) => {
  render(<Toasts />);
  act(add);
};
const toastOf = (text: string) => screen.getByText(text).closest<HTMLElement>("[data-slot=toast]")!;
const isOpen = (text: string) => screen.queryByText(text)?.closest("[data-slot=toast]:not([data-exiting])") != null;
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

let clock = 0;
/** One event of a finger; a real one carries its time, which decides whether it was a flick */
const finger = (type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel", target: Element, x = 0, y = 0, pointerType = "touch") => {
  const event = createEvent[type](target, { pointerId: 1, isPrimary: true, pointerType, button: 0, clientX: x, clientY: y });
  Object.defineProperty(event, "timeStamp", { value: clock });
  fireEvent(target, event);
};
/** Drags slowly, in steps of 10 px and 100 ms */
const drag = (target: Element, { x = 0, y = 0 }) => {
  finger("pointerDown", target);
  const steps = Math.max(Math.abs(x), Math.abs(y)) / 10;
  for (let step = 1; step <= steps; step++) {
    clock += 100;
    finger("pointerMove", target, (x * step) / steps, (y * step) / steps);
  }
};

describe("toasts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom has neither
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  });

  afterEach(() => {
    act(() => toast.clear());
    advance(1000);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the message, its description, the button and the close button", () => {
    const onPress = vi.fn();
    show(() => void toast.success("Mail sent", { description: "Look into your inbox", actionProps: { "aria-label": "Open", "children": "x", onPress } }));
    expect(screen.getByRole("alertdialog", { name: "Mail sent" })).toBeTruthy();
    expect(screen.getByText("Look into your inbox")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(onPress).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(isOpen("Mail sent")).toBe(false);
  });

  it.each([["right", { x: 100 }], ["left", { x: -100 }], ["up", { y: -40 }]])("closes when it is swiped %s, without undoing", (_, by) => {
    const onUndo = vi.fn();
    show(() => void undoToast("Removed", onUndo));
    drag(toastOf("Removed"), by);
    expect(isOpen("Removed")).toBe(true);
    finger("pointerUp", toastOf("Removed"));
    expect(isOpen("Removed")).toBe(false);
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("tells whoever showed it that it closed", () => {
    const onClose = vi.fn();
    show(() => void toast("Saved", { onClose }));
    drag(toastOf("Saved"), { x: 100 });
    finger("pointerUp", toastOf("Saved"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("follows the finger and goes back to its place after a short pull", () => {
    show(() => void toast("Saved"));
    drag(toastOf("Saved"), { x: 40 });
    expect(toastOf("Saved").style.getPropertyValue("--swipe-x")).toBe("40px");
    finger("pointerUp", toastOf("Saved"));
    expect(isOpen("Saved")).toBe(true);
    expect(toastOf("Saved").style.getPropertyValue("--swipe-x")).toBe("");
  });

  it("goes back to its place when the browser takes the finger away", () => {
    show(() => void toast("Saved"));
    drag(toastOf("Saved"), { x: 100 });
    finger("pointerCancel", toastOf("Saved"));
    expect(isOpen("Saved")).toBe(true);
    expect(toastOf("Saved").style.getPropertyValue("--swipe-x")).toBe("");
  });

  it("still undoes on a tap", () => {
    const onUndo = vi.fn();
    show(() => void undoToast("Removed", onUndo));
    const button = screen.getByRole("button", { name: "Undo" });
    finger("pointerDown", button);
    finger("pointerUp", button);
    fireEvent.click(button);
    expect(onUndo).toHaveBeenCalledOnce();
    expect(isOpen("Removed")).toBe(false);
  });

  it("closes without undoing when the swipe starts on the button, which gets no more events", () => {
    const onUndo = vi.fn();
    show(() => void undoToast("Removed", onUndo));
    drag(screen.getByRole("button", { name: "Undo" }), { x: -100 });
    expect(HTMLElement.prototype.setPointerCapture).toHaveBeenCalledWith(1);
    finger("pointerUp", toastOf("Removed"));
    advance(1000);
    expect(isOpen("Removed")).toBe(false);
    expect(onUndo).not.toHaveBeenCalled();
  });

  it("does not follow a mouse", () => {
    show(() => void toast("Saved"));
    finger("pointerDown", toastOf("Saved"), 0, 0, "mouse");
    finger("pointerMove", toastOf("Saved"), 100, 0, "mouse");
    finger("pointerUp", toastOf("Saved"), 100, 0, "mouse");
    expect(isOpen("Saved")).toBe(true);
  });

  it("stops the time of every toast while one is held", () => {
    show(() => {
      toast("First");
      toast("Second");
    });
    advance(3000);
    drag(toastOf("Second"), { x: 40 });
    advance(20_000);
    expect([isOpen("First"), isOpen("Second")]).toEqual([true, true]);
    finger("pointerUp", toastOf("Second"));
    advance(900);
    expect([isOpen("First"), isOpen("Second")]).toEqual([true, true]);
    advance(200);
    expect([isOpen("First"), isOpen("Second")]).toEqual([false, false]);
  });

  it("lets the time go on when the held toast is closed by the app", () => {
    show(() => {
      toast("First");
      toast("Second", { timeout: 0 });
    });
    drag(toastOf("Second"), { x: 40 });
    act(() => toast.close(toast.getQueue().visibleToasts[0]!.key));
    advance(1000);
    expect(screen.queryByText("Second")).toBeNull();
    advance(4000);
    expect(isOpen("First")).toBe(false);
  });
});
