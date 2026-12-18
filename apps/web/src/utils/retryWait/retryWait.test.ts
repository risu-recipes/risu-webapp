import { afterEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { i18n } from "../../i18n/i18n";
import { formatRetryWait, retryWhen } from "./retryWait";

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("formatRetryWait", () => {
  it("rounds up to seconds, minutes, hours or days", () => {
    expect(formatRetryWait(0.2)).toBe("in 1 second");
    expect(formatRetryWait(42)).toBe("in 42 seconds");
    expect(formatRetryWait(61)).toBe("in 2 minutes");
    expect(formatRetryWait(300)).toBe("in 5 minutes");
    expect(formatRetryWait(60 * 60)).toBe("in 60 minutes");
    expect(formatRetryWait(2 * 60 * 60 + 1)).toBe("in 3 hours");
    expect(formatRetryWait(23.5 * 60 * 60)).toBe("in 24 hours");
    expect(formatRetryWait(6.2 * 24 * 60 * 60)).toBe("in 7 days");
  });

  it("speaks the app language", async () => {
    await i18n.changeLanguage("de");
    expect(formatRetryWait(300)).toBe("in 5 Minuten");
  });
});

describe("retryWhen", () => {
  it("uses the wait the server sent", () => {
    expect(retryWhen(new ApiRequestError(429, "rate_limited", "x", undefined, 300))).toBe("in 5 minutes");
  });

  it("says later without one", async () => {
    expect(retryWhen(new ApiRequestError(429, "rate_limited", "x"))).toBe("later");
    expect(retryWhen(new Error("x"))).toBe("later");
    await i18n.changeLanguage("de");
    expect(retryWhen(undefined)).toBe("später");
  });
});
