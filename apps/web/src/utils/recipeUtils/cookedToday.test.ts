import { beforeEach, describe, expect, it } from "vitest";
import { clearCookedToday, forgetLogged, rememberLogged, wasLoggedRecently, wasLoggedToday } from "./cookedToday";

describe("cookedToday", () => {
  beforeEach(() => localStorage.clear());

  it("remembers it for the rest of the day, per recipe", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 8));
    expect(wasLoggedToday("r1", new Date(2026, 11, 19, 23, 59))).toBe(true);
    expect(wasLoggedToday("r2", new Date(2026, 11, 19, 9))).toBe(false);
  });

  it("forgets it the next day", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 23, 59));
    expect(wasLoggedToday("r1", new Date(2026, 11, 20, 0, 1))).toBe(false);
  });

  it("forgets it after Undo", () => {
    rememberLogged("r1", "e-r1");
    rememberLogged("r2", "e-r2");
    forgetLogged("r1", "e-r1");
    expect(wasLoggedToday("r1")).toBe(false);
    expect(wasLoggedToday("r2")).toBe(true);
  });

  it("drops entries of earlier days", () => {
    rememberLogged("old", "e-old", new Date(2026, 11, 1));
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19));
    expect(JSON.parse(localStorage.getItem("risu.cookedToday") ?? "{}")).toEqual({ r1: { eventId: "e-r1", at: new Date(2026, 11, 19).toISOString() } });
  });

  it("knows for an hour that the recipe was just cooked, until Undo", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 18));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 59))).toBe(true);
    expect(wasLoggedRecently("r2", new Date(2026, 11, 19, 18, 59))).toBe(false);
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 19))).toBe(false);
    forgetLogged("r1", "e-r1");
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 1))).toBe(false);
  });

  it("keeps the hour over midnight, also when another recipe is cooked", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 23, 50));
    rememberLogged("r2", "e-r2", new Date(2026, 11, 20, 0, 10));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 20, 0, 20))).toBe(true);
    expect(wasLoggedToday("r1", new Date(2026, 11, 20, 0, 20))).toBe(false);
  });

  it("keeps the last one when another entry is taken back", () => {
    rememberLogged("r1", "e2", new Date(2026, 11, 19, 18));
    forgetLogged("r1", "e1");
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 30))).toBe(true);
  });

  it("does not call a time ahead of now recent (the clock was wrong when it was marked)", () => {
    rememberLogged("r1", "e1", new Date(2026, 11, 19, 20));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18))).toBe(false);
  });

  it("survives broken storage", () => {
    localStorage.setItem("risu.cookedToday", "{nope");
    expect(wasLoggedToday("r1")).toBe(false);
    rememberLogged("r1", "e-r1");
    expect(wasLoggedToday("r1")).toBe(true);
  });

  it("forgets every recipe at once", () => {
    rememberLogged("r1", "e-r1");
    clearCookedToday();
    expect(wasLoggedToday("r1")).toBe(false);
  });
});
