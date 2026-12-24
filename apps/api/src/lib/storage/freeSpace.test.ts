import { tmpdir } from "node:os";
import { describe, expect, it } from "bun:test";
import { hasRoomFor, spaceOf } from "./freeSpace";

const mb = 1024 * 1024;

describe("hasRoomFor", () => {
  it("keeps 200 MB free on a large volume", () => {
    const space = { free: 1000 * mb, size: 100_000 * mb };
    expect(hasRoomFor(800 * mb, space)).toBe(true);
    expect(hasRoomFor(801 * mb, space)).toBe(false);
  });

  it("keeps 5% free on a small one", () => {
    const space = { free: 300 * mb, size: 1000 * mb };
    expect(hasRoomFor(250 * mb, space)).toBe(true);
    expect(hasRoomFor(251 * mb, space)).toBe(false);
  });
});

it("goes on when the volume does not tell its size", () => {
  expect(hasRoomFor(500 * mb, { free: 0, size: 0 })).toBe(true);
});

it("reads the space of a real folder", () => {
  const { free, size } = spaceOf(tmpdir());
  expect(free).toBeGreaterThan(0);
  expect(size).toBeGreaterThanOrEqual(free);
});
