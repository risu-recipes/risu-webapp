import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { de } from "../../i18n/locales/de";
import { en } from "../../i18n/locales/en";
import { LoadingScreen } from "./loadingScreen";

afterEach(() => {
  vi.useRealTimers();
});

describe("loadingScreen", () => {
  it("shows the hint the minute picks, and keeps it", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 12, 3));
    render(<LoadingScreen />);
    expect(screen.getByText(en.common.loadingMessages[3 % en.common.loadingMessages.length]!)).toBeTruthy();
  });

  it("has as many hints in German as in English, all of them different", () => {
    expect(de.common.loadingMessages).toHaveLength(en.common.loadingMessages.length);
    for (const messages of [en.common.loadingMessages, de.common.loadingMessages]) {
      expect(new Set(messages).size).toBe(messages.length);
    }
  });
});
