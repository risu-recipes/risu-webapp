import { describe, expect, it } from "vitest";
import { swipeAxis, swipeDirection, swipeOffset, swipeProgress, swipeSpeed } from "./swipe";

describe("swipeAxis", () => {
  it("is none while it may still be a tap", () => {
    expect(swipeAxis({ x: 6, y: -7 })).toBeNull();
  });

  it("is the way the finger went more", () => {
    expect(swipeAxis({ x: -12, y: 5 })).toBe("x");
    expect(swipeAxis({ x: 5, y: -12 })).toBe("y");
  });
});

describe("swipeOffset", () => {
  it("follows the finger to the sides and up, only along its way", () => {
    expect(swipeOffset("x", { x: -50, y: 9 })).toEqual({ x: -50, y: 0 });
    expect(swipeOffset("y", { x: 9, y: -30 })).toEqual({ x: 0, y: -30 });
  });

  it("gives way a little when pulled down", () => {
    expect(swipeOffset("y", { x: 0, y: 40 })).toEqual({ x: 0, y: 5 });
    expect(swipeOffset("y", { x: 0, y: 500 })).toEqual({ x: 0, y: 8 });
  });
});

describe("swipeProgress", () => {
  it("goes from 0 to 1 at the distance that closes, and is 0 downwards", () => {
    expect(swipeProgress("x", { x: -40, y: 0 })).toBe(0.5);
    expect(swipeProgress("y", { x: 0, y: -100 })).toBe(1);
    expect(swipeProgress("y", { x: 0, y: 100 })).toBe(0);
  });
});

describe("swipeSpeed", () => {
  it("counts the last moments only", () => {
    const points = [{ x: 0, y: 0, time: 0 }, { x: 10, y: 0, time: 900 }, { x: 60, y: 0, time: 950 }];
    expect(swipeSpeed("x", points, 950)).toBe(1);
  });

  it("is 0 after a rest and for a single point", () => {
    expect(swipeSpeed("x", [{ x: 0, y: 0, time: 0 }, { x: 60, y: 0, time: 50 }], 500)).toBe(0);
    expect(swipeSpeed("x", [{ x: 0, y: 0, time: 0 }], 0)).toBe(0);
  });
});

describe("swipeDirection", () => {
  it("closes far enough to a side or up, however slowly", () => {
    expect(swipeDirection("x", { x: 80, y: 0 }, 0)).toBe("right");
    expect(swipeDirection("x", { x: -80, y: 0 }, 0)).toBe("left");
    expect(swipeDirection("y", { x: 0, y: -24 }, 0)).toBe("up");
  });

  it("closes on a quick flick over a short way", () => {
    expect(swipeDirection("x", { x: -20, y: 0 }, -0.6)).toBe("left");
    expect(swipeDirection("y", { x: 0, y: -12 }, -0.6)).toBe("up");
  });

  it("goes back after a short and slow pull", () => {
    expect(swipeDirection("x", { x: 60, y: 0 }, 0.2)).toBeNull();
    expect(swipeDirection("y", { x: 0, y: -15 }, -0.2)).toBeNull();
  });

  it("goes back when it is pushed back in the end", () => {
    expect(swipeDirection("x", { x: 120, y: 0 }, -0.6)).toBeNull();
  });

  it("never closes downwards", () => {
    expect(swipeDirection("y", { x: 0, y: 300 }, 3)).toBeNull();
  });
});
