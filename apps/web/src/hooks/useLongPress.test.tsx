import type { FC } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLongPress } from "./useLongPress";

const onLongPress = vi.fn();
const onClick = vi.fn();

/** The button keeps its presses to itself, as the ones of React Aria do */
const Area: FC = () => (
  <div {...useLongPress((target) => onLongPress(target.textContent))}>
    <button type="button" onClick={onClick} onPointerDown={(event) => event.stopPropagation()}>Soup</button>
  </div>
);

const soup = () => screen.getByRole("button");
const down = (at: object = {}) => fireEvent.pointerDown(soup(), { pointerType: "touch", isPrimary: true, clientX: 10, clientY: 10, ...at });
const hold = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("useLongPress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    render(<Area />);
  });
  afterEach(() => vi.useRealTimers());

  it("tells what is held, and swallows the click of the finger that is lifted", () => {
    down();
    hold(500);
    expect(onLongPress).toHaveBeenCalledExactlyOnceWith("Soup");
    fireEvent.pointerUp(soup(), { pointerType: "touch" });
    fireEvent.click(soup(), { detail: 1 });
    expect(onClick).not.toHaveBeenCalled();
    // The next tap is one again, and so is a click of the keyboard at any time
    down();
    fireEvent.pointerUp(soup(), { pointerType: "touch" });
    fireEvent.click(soup(), { detail: 1 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("lets a click of the keyboard or a screen reader through right after a long press", () => {
    down();
    hold(500);
    fireEvent.click(soup(), { detail: 0 });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("leaves a tap, a mouse and a second finger alone", () => {
    down();
    hold(300);
    fireEvent.pointerUp(soup(), { pointerType: "touch" });
    hold(500);
    down({ pointerType: "mouse" });
    hold(800);
    down();
    down({ isPrimary: false });
    hold(800);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("is no long press once the finger moves or the page scrolls, but may shake a little", () => {
    down();
    fireEvent.pointerMove(soup(), { pointerType: "touch", clientX: 10, clientY: 25 });
    hold(800);
    down();
    fireEvent.pointerCancel(soup(), { pointerType: "touch" });
    hold(800);
    expect(onLongPress).not.toHaveBeenCalled();
    down();
    fireEvent.pointerMove(soup(), { pointerType: "touch", clientX: 14, clientY: 13 });
    hold(500);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("takes the browser's menu for a held link as the long press, whichever comes first", () => {
    down();
    hold(400);
    expect(fireEvent.contextMenu(soup())).toBe(false);
    hold(400);
    expect(fireEvent.contextMenu(soup())).toBe(false);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it("keeps the menu of a right click and of the menu key", () => {
    expect(fireEvent.contextMenu(soup())).toBe(true);
    down({ pointerType: "mouse", button: 2 });
    expect(fireEvent.contextMenu(soup())).toBe(true);
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
