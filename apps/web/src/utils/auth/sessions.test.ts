import type { SessionInfo } from "../../api/auth";
import { describe, expect, it } from "vitest";
import { describeUserAgent, deviceText, isActiveNow, sessionViews } from "./sessions";

const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const EDGE_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0";

describe("describeUserAgent", () => {
  it("recognises common browsers and systems", () => {
    expect(describeUserAgent(FIREFOX_LINUX)).toEqual({ browser: "Firefox", os: "Linux" });
    expect(describeUserAgent(CHROME_ANDROID)).toEqual({ browser: "Chrome", os: "Android" });
    expect(describeUserAgent(SAFARI_IPHONE)).toEqual({ browser: "Safari", os: "iOS" });
    expect(describeUserAgent(EDGE_WINDOWS)).toEqual({ browser: "Edge", os: "Windows" });
  });

  it("knows nothing without a user agent", () => {
    expect(describeUserAgent(null)).toEqual({ browser: null, os: null });
    expect(describeUserAgent("curl/8.0")).toEqual({ browser: null, os: null });
  });
});

describe("deviceText", () => {
  it("falls back to the parts it has", () => {
    expect(deviceText({ browser: "Firefox", os: "Linux" }).key).toBe("sessions.deviceBoth");
    expect(deviceText({ browser: "Firefox", os: null }).key).toBe("sessions.deviceBrowser");
    expect(deviceText({ browser: null, os: "Linux" }).key).toBe("sessions.deviceOs");
    expect(deviceText({ browser: null, os: null }).key).toBe("sessions.deviceUnknown");
  });
});

const session = (id: string, updatedAt: string): SessionInfo => ({ id, token: `t-${id}`, userAgent: FIREFOX_LINUX, createdAt: updatedAt, updatedAt });

describe("sessionViews", () => {
  it("marks the current session and puts it first, then newest first", () => {
    const views = sessionViews(
      [session("old", "2026-12-01T10:00:00Z"), session("current", "2026-11-01T10:00:00Z"), session("new", "2026-12-10T10:00:00Z")],
      "current"
    );
    expect(views.map((view) => view.id)).toEqual(["current", "new", "old"]);
    expect(views.map((view) => view.isCurrent)).toEqual([true, false, false]);
  });

  it("marks none without a known current session", () => {
    expect(sessionViews([session("a", "2026-12-01T10:00:00Z")], null)[0].isCurrent).toBe(false);
  });
});

describe("isActiveNow", () => {
  it("is true within a minute", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(isActiveNow(new Date("2026-12-16T11:59:30Z"), now)).toBe(true);
    expect(isActiveNow(new Date("2026-12-16T11:58:00Z"), now)).toBe(false);
  });
});
