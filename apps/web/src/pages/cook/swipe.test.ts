import { describe, expect, it } from "vitest";
import { getSwipeAction, SWIPE_OFFSET, SWIPE_VELOCITY } from "./swipe";

const can = { canGoNext: true, canGoPrevious: true };

describe("getSwipeAction", () => {
  it("ignores short and slow drags", () => {
    expect(getSwipeAction({ offset: -SWIPE_OFFSET, velocity: 0, ...can })).toBeNull();
    expect(getSwipeAction({ offset: 10, velocity: SWIPE_VELOCITY, ...can })).toBeNull();
  });

  it("goes next on a long drag to the left", () => {
    expect(getSwipeAction({ offset: -SWIPE_OFFSET - 1, velocity: 0, ...can })).toBe("next");
  });

  it("goes previous on a long drag to the right", () => {
    expect(getSwipeAction({ offset: SWIPE_OFFSET + 1, velocity: 0, ...can })).toBe("previous");
  });

  it("counts a fast flick even over a short distance", () => {
    expect(getSwipeAction({ offset: -20, velocity: -SWIPE_VELOCITY - 1, ...can })).toBe("next");
    expect(getSwipeAction({ offset: 20, velocity: SWIPE_VELOCITY + 1, ...can })).toBe("previous");
  });

  it("does nothing at the ends", () => {
    expect(
      getSwipeAction({ offset: -200, velocity: 0, canGoNext: false, canGoPrevious: true })
    ).toBeNull();
    expect(
      getSwipeAction({ offset: 200, velocity: 0, canGoNext: true, canGoPrevious: false })
    ).toBeNull();
  });
});
