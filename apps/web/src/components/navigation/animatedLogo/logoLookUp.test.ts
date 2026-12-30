import type { LogoPose } from "./logoLookUp";
import { describe, expect, it } from "vitest";
import { createLogoBend, createLogoLookUp } from "./logoLookUp";

const up: LogoPose = { head: 10, ears: 12 };

function pointAfter(x: number, y: number, pose: LogoPose) {
  const [newX, newY] = createLogoBend(`M${x},${y}`)(pose).slice(1).split(",").map(Number);
  return { x: newX!, y: newY! };
}

describe("createLogoBend", () => {
  it("leaves the lower edge of the neck where it is", () => {
    expect(pointAfter(399, 788, up)).toEqual({ x: 399, y: 788 });
    expect(pointAfter(481, 806, up)).toEqual({ x: 481, y: 806 });
    expect(pointAfter(768.5, 626.4, up).x).toBeCloseTo(768.5, 0);
    expect(pointAfter(768.5, 626.4, up).y).toBeCloseTo(626.4, 0);
  });

  it("lifts the nose and lays the tips of both ears back", () => {
    expect(pointAfter(255, 512, up).y).toBeLessThan(512 - 40);
    expect(pointAfter(558.6, 218.1, up).x).toBeGreaterThan(558.6 + 80);
    expect(pointAfter(651.2, 222.2, up).x).toBeGreaterThan(651.2 + 80);
  });

  it("leans the ears without the face", () => {
    const leaned: LogoPose = { head: 0, ears: 12 };
    expect(pointAfter(452, 476, leaned)).toEqual({ x: 452, y: 476 });
    expect(pointAfter(651.2, 222.2, leaned).x).toBeGreaterThan(651.2 + 30);
  });
});

describe("createLogoLookUp", () => {
  const frames = (lookUp: ReturnType<typeof createLogoLookUp>, count: number, looksUp: boolean) =>
    Array.from({ length: count }, () => lookUp.advance(16, looksUp));

  it("looks up within a quarter of a second and settles there", () => {
    const poses = frames(createLogoLookUp(), 90, true);
    expect(poses[15]!.head).toBeGreaterThan(9);
    expect(poses.at(-1)).toBeUndefined();
  });

  it("turns around halfway without a jump and settles back down", () => {
    const lookUp = createLogoLookUp();
    const before = frames(lookUp, 5, true).at(-1)!;
    const after = frames(lookUp, 90, false);
    expect(before.head).toBeGreaterThan(2);
    expect(before.head).toBeLessThan(8);
    const heads = [before, ...after].flatMap((pose) => pose ? [pose.head] : []);
    const steps = heads.slice(1).map((head, index) => Math.abs(head - heads[index]!));
    expect(Math.max(...steps)).toBeLessThan(2);
    expect(after.at(-1)).toBeUndefined();
  });
});
