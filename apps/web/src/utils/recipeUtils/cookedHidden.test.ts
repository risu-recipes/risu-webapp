import { beforeEach, describe, expect, it } from "vitest";
import { hideCookedButton, isCookedButtonHidden, localDay, showCookedButton } from "./cookedHidden";

describe("cookedHidden", () => {
  beforeEach(() => localStorage.clear());

  it("names the local day, not the UTC day", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDay(new Date(2026, 11, 19, 0, 1))).toBe("2026-12-19");
  });

  it("hides the button for the rest of the day, per recipe", () => {
    hideCookedButton("r1", new Date(2026, 11, 19, 8));
    expect(isCookedButtonHidden("r1", new Date(2026, 11, 19, 23, 59))).toBe(true);
    expect(isCookedButtonHidden("r2", new Date(2026, 11, 19, 9))).toBe(false);
  });

  it("shows the button again the next day", () => {
    hideCookedButton("r1", new Date(2026, 11, 19, 23, 59));
    expect(isCookedButtonHidden("r1", new Date(2026, 11, 20, 0, 1))).toBe(false);
  });

  it("shows the button again after Undo", () => {
    hideCookedButton("r1");
    hideCookedButton("r2");
    showCookedButton("r1");
    expect(isCookedButtonHidden("r1")).toBe(false);
    expect(isCookedButtonHidden("r2")).toBe(true);
  });

  it("drops entries of earlier days", () => {
    hideCookedButton("old", new Date(2026, 11, 1));
    hideCookedButton("r1", new Date(2026, 11, 19));
    expect(JSON.parse(localStorage.getItem("RecipeCookedToday") ?? "{}")).toEqual({ r1: "2026-12-19" });
  });

  it("survives broken storage", () => {
    localStorage.setItem("RecipeCookedToday", "{nope");
    expect(isCookedButtonHidden("r1")).toBe(false);
    hideCookedButton("r1");
    expect(isCookedButtonHidden("r1")).toBe(true);
  });
});
