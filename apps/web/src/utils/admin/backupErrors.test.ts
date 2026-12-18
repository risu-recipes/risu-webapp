import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { createBackupFailure } from "./backupErrors";

describe("createBackupFailure", () => {
  it("tells a running backup and the rate limit apart", () => {
    expect(createBackupFailure(new ApiRequestError(409, "conflict", "x"))).toBe("running");
    expect(createBackupFailure(new ApiRequestError(429, "rate_limited", "x"))).toBe("tooMany");
  });

  it("calls anything else other", () => {
    expect(createBackupFailure(new ApiRequestError(500, "internal", "x"))).toBe("other");
    expect(createBackupFailure(new Error("x"))).toBe("other");
  });
});
