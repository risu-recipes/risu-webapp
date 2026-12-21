import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../i18n/i18n";
import { useTimerText } from "./useTimerText";

describe("useTimerText", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("writes lengths and ranges in English", () => {
    const { result } = renderHook(() => useTimerText());
    expect(result.current.duration(900)).toBe("15 min");
    expect(result.current.duration(150)).toBe("2½ min");
    expect(result.current.duration(45)).toBe("45 s");
    expect(result.current.duration(5400)).toBe("1 h 30 min");
    expect(result.current.span(600, 900)).toBe("10–15 min");
    expect(result.current.span(2700, 3600)).toBe("45 min to 1 h");
    expect(result.current.span(600)).toBe("10 min");
    expect(result.current.clockTime(new Date(2026, 11, 21, 18, 42).getTime())).toBe("18:42");
  });

  it("writes them in German", async () => {
    await i18n.changeLanguage("de");
    const { result } = renderHook(() => useTimerText());
    expect(result.current.duration(900)).toBe("15 Min.");
    expect(result.current.duration(5400)).toBe("1 Std. 30 Min.");
    expect(result.current.span(600, 900)).toBe("10–15 Min.");
    expect(result.current.clockTime(new Date(2026, 11, 21, 18, 42).getTime())).toBe("18:42");
  });
});
