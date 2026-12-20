import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { isBannedError, isLinkExpiredError } from "./authErrors";

const requestError = (code: string | undefined, status = 400) => new ApiRequestError(status, code, "English technical text");

describe("error kinds", () => {
  it("knows a banned account", () => {
    expect(isBannedError(requestError("BANNED_USER", 403))).toBe(true);
    expect(isBannedError(requestError("INVALID_CODE"))).toBe(false);
    expect(isBannedError(new Error("x"))).toBe(false);
  });

  it("knows an expired link", () => {
    expect(isLinkExpiredError(requestError("INVALID_TOKEN"))).toBe(true);
    expect(isLinkExpiredError(requestError("INVALID_CODE"))).toBe(false);
  });
});
