import { beforeEach, describe, expect, it } from "vitest";
import { clearDeviceData } from "./clearDeviceData";
import { rememberedListCount, rememberListCount } from "./rememberedListCount";
import { rememberedPlanMonth } from "./rememberedPlanMonth";

describe("the remembered list count", () => {
  beforeEach(() => sessionStorage.clear());

  it("is kept per history entry, and unknown for a new one", () => {
    rememberListCount("entry-1", 60);
    rememberListCount("entry-2", 90);
    rememberListCount("entry-1", 120);
    expect(rememberedListCount("entry-1")).toBe(120);
    expect(rememberedListCount("entry-2")).toBe(90);
    expect(rememberedListCount("entry-3")).toBeUndefined();
  });

  it("keeps only the latest entries, and starts over from storage it cannot read", () => {
    for (let entry = 0; entry < 35; entry++) rememberListCount(`entry-${entry}`, entry);
    expect(rememberedListCount("entry-4")).toBeUndefined();
    expect(rememberedListCount("entry-5")).toBe(5);
    sessionStorage.setItem("risu.listCount", "{not json");
    expect(rememberedListCount("entry-5")).toBeUndefined();
  });

  it("goes with the account at sign-out, as it names what was searched for", () => {
    rememberListCount("entry-1:{\"q\":\"birthday\"}", 60);
    rememberedPlanMonth.remember("entry-1", { picked: "2026-12-03" });
    clearDeviceData();
    expect(sessionStorage.length).toBe(0);
  });
});
