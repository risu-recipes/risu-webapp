import { describe, expect, it } from "vitest";
import { follow } from "./spring";

describe("follow", () => {
  /** The pose after every 16 ms frame */
  function track(rate: number, damping: number) {
    const pose = { rot: 0 };
    const velocity = { rot: 0 };
    return Array.from({ length: 60 }, () => {
      follow(pose, velocity, { rot: 5 }, { rate, damping }, 16);
      return pose.rot;
    });
  }

  it("darts to the target within a quarter of a second without overshooting", () => {
    const rots = track(24, 1);
    expect(rots[15]).toBeGreaterThan(4.7);
    expect(Math.max(...rots)).toBeLessThanOrEqual(5.01);
  });

  it("swings past the target when loosely damped, then settles", () => {
    const rots = track(32, 0.45);
    expect(Math.max(...rots)).toBeGreaterThan(5.5);
    expect(rots.at(-1)).toBeCloseTo(5, 1);
  });

  it("stays stable in the longest frame", () => {
    const pose = { rot: 0 };
    const velocity = { rot: 0 };
    for (let frame = 0; frame < 40; frame++) follow(pose, velocity, { rot: 5 }, { rate: 32, damping: 0.45 }, 50);
    expect(pose.rot).toBeCloseTo(5, 1);
  });
});
