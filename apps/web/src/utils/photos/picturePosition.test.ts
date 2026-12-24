import { describe, expect, it } from "vitest";
import { isSamePosition, movedPosition, nudgedPosition, objectPosition, roundedPosition } from "./picturePosition";

const centre = { x: 50, y: 50 };
const frame = { width: 400, height: 200 };
const preview = { width: 64, height: 64 };

describe("movedPosition", () => {
  it("follows the finger: dragging down shows more of the top", () => {
    // 400 x 500 in the frame, so 300 px are cut off
    const sizes = { picture: { width: 800, height: 1000 }, frame, preview };
    expect(movedPosition(centre, { x: 0, y: 30 }, sizes)).toEqual({ x: 50, y: 40 });
    expect(movedPosition(centre, { x: 0, y: -30 }, sizes)).toEqual({ x: 50, y: 60 });
  });

  it("stops at the edges of the picture", () => {
    const sizes = { picture: { width: 800, height: 1000 }, frame, preview };
    expect(movedPosition(centre, { x: 0, y: 999 }, sizes)).toEqual({ x: 50, y: 0 });
    expect(movedPosition(centre, { x: 0, y: -999 }, sizes)).toEqual({ x: 50, y: 100 });
  });

  it("moves what lists show sideways when the frame shows the whole width", () => {
    // As high as the frame it is 300 x 200, of which a square cuts off 100 px at the sides
    const sizes = { picture: { width: 900, height: 600 }, frame, preview };
    expect(movedPosition(centre, { x: -20, y: 0 }, sizes)).toEqual({ x: 70, y: 50 });
  });

  it("hardly moves up when a wide photo is dragged to the side with a little drift", () => {
    // 350 x 197 in the frame: 21 px are cut off at the top and bottom, a square cuts off 137 px at the sides
    const sizes = { picture: { width: 1600, height: 900 }, frame: { width: 350, height: 176 }, preview };
    const moved = roundedPosition(movedPosition(centre, { x: 60, y: 10 }, sizes));
    expect(moved).toEqual({ x: 6, y: 33 });
  });

  it("does not move where nothing is cut off anywhere", () => {
    const square = { width: 200, height: 200 };
    expect(movedPosition(centre, { x: 50, y: 50 }, { picture: square, frame: square, preview })).toEqual(centre);
  });
});

describe("nudgedPosition", () => {
  it("moves the picture by a step in the direction of the arrow, up to its edge", () => {
    expect(nudgedPosition(centre, "ArrowDown")).toEqual({ x: 50, y: 45 });
    expect(nudgedPosition(centre, "ArrowUp")).toEqual({ x: 50, y: 55 });
    expect(nudgedPosition(centre, "ArrowLeft")).toEqual({ x: 55, y: 50 });
    expect(nudgedPosition({ x: 2, y: 50 }, "ArrowRight")).toEqual({ x: 0, y: 50 });
  });

  it("leaves other keys alone", () => {
    expect(nudgedPosition(centre, "Tab")).toBeUndefined();
  });
});

describe("positions", () => {
  it("are saved in whole percent and used as CSS", () => {
    expect(roundedPosition({ x: 12.4, y: 99.6 })).toEqual({ x: 12, y: 100 });
    expect(objectPosition({ x: 12, y: 100 })).toEqual({ objectPosition: "12% 100%" });
  });

  it("are the same when both parts are", () => {
    expect(isSamePosition(centre, { x: 50, y: 50 })).toBe(true);
    expect(isSamePosition(centre, { x: 50, y: 51 })).toBe(false);
  });
});
