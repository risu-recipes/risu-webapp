import { describe, expect, it } from "bun:test";
import { createGiveWay } from "./giveWay";

describe("createGiveWay", () => {
  it("lets a waiting timer run once the work took its time", async () => {
    let ran = false;
    setTimeout(() => (ran = true), 0);
    const giveWay = createGiveWay(5);
    Bun.sleepSync(10);
    await giveWay();
    expect(ran).toBe(true);
  });

  it("does not wait before that", async () => {
    let ran = false;
    const timer = setTimeout(() => (ran = true), 0);
    const giveWay = createGiveWay(60_000);
    for (let item = 0; item < 100; item++) {
      await giveWay();
    }
    expect(ran).toBe(false);
    clearTimeout(timer);
  });
});
