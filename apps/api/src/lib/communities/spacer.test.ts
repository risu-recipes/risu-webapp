import { afterEach, describe, expect, it, jest } from "bun:test";
import { createSpacer } from "./spacer";

afterEach(() => {
  jest.useRealTimers();
});

describe("spacing out what others ask for", () => {
  it("runs at once, then the calls of the next minute as one", () => {
    jest.useFakeTimers();
    const ran: string[] = [];
    const spacer = createSpacer(60_000, (key) => ran.push(key));
    spacer.call("mia");
    spacer.call("mia");
    spacer.call("mia");
    spacer.call("paul");
    expect(ran).toEqual(["mia", "paul"]);
    jest.advanceTimersByTime(60_000);
    expect(ran).toEqual(["mia", "paul", "mia"]);
    jest.advanceTimersByTime(120_000);
    expect(ran).toHaveLength(3);
  });

  it("counts what ran for another reason, and does nothing after the stop", () => {
    jest.useFakeTimers();
    const ran: string[] = [];
    const spacer = createSpacer(60_000, (key) => ran.push(key));
    spacer.ran("mia");
    spacer.call("mia");
    expect(ran).toEqual([]);
    spacer.stop();
    jest.advanceTimersByTime(120_000);
    expect(ran).toEqual([]);
  });
});
