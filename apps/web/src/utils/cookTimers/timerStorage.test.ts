import { newTimer } from "./cookTimer";
import { clearCookTimers, getCookTimers, setCookTimers } from "./timerStorage";

describe("timer storage", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the timers of each session apart", () => {
    const timer = newTimer("t1", "s1", 1000, 60);
    setCookTimers("r1", [timer]);
    expect(getCookTimers("r1")).toEqual([timer]);
    expect(getCookTimers("r2")).toEqual([]);
  });

  it("forgets a session without timers, and everything on clear", () => {
    setCookTimers("r1", [newTimer("t1", "s1", 1000, 60)]);
    setCookTimers("r2", [newTimer("t2", "s1", 1000, 60)]);
    setCookTimers("r1", []);
    expect(JSON.parse(localStorage.getItem("risu.cookTimers") ?? "{}")).not.toHaveProperty("r1");
    clearCookTimers();
    expect(localStorage.getItem("risu.cookTimers")).toBeNull();
  });

  it("skips what it cannot read", () => {
    localStorage.setItem("risu.cookTimers", "not json");
    expect(getCookTimers("r1")).toEqual([]);
    localStorage.setItem("risu.cookTimers", JSON.stringify({ r1: [{ id: "x" }, null], r2: "x" }));
    expect(getCookTimers("r1")).toEqual([]);
    expect(getCookTimers("r2")).toEqual([]);
  });
});
