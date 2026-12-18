import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { authErrorMessage, isBannedError, isLinkExpiredError } from "./authErrorMessage";

const requestError = (code: string | undefined, status = 400) => new ApiRequestError(status, code, "English technical text");

describe("authErrorMessage", () => {
  it("gives Better Auth errors a message of their own by code", () => {
    expect(authErrorMessage(requestError("INVALID_EMAIL_OR_PASSWORD", 401), "Failed")).toBe("Wrong email or password");
    expect(authErrorMessage(requestError("USER_ALREADY_EXISTS"), "Failed")).toBe("An account with this email already exists");
    expect(authErrorMessage(requestError("INVALID_CODE"), "Failed")).toBe("This code is not right");
  });

  it("knows the error codes of our own API", () => {
    expect(authErrorMessage(requestError("wrong_password"), "Failed")).toBe("Wrong email or password");
    expect(authErrorMessage(requestError("reauth_required", 401), "Failed")).toBe("Please log in again to make this change");
    expect(authErrorMessage(requestError("network", 0), "Failed")).toBe("No connection. Check your internet and try again.");
  });

  it("knows the codes of the identity check on an email change", () => {
    expect(authErrorMessage(requestError("WRONG_PASSWORD", 403), "Failed")).toBe("Wrong password");
    expect(authErrorMessage(requestError("REAUTH_REQUIRED", 403), "Failed")).toBe("Please log in again to make this change");
  });

  it("tells a rate limit by its status too", () => {
    expect(authErrorMessage(requestError(undefined, 429), "Failed")).toBe("Too many attempts. Try again later.");
  });

  it("says when to try again when the server sent the wait", () => {
    expect(authErrorMessage(new ApiRequestError(429, undefined, "x", undefined, 45), "Failed")).toBe("Too many attempts. Try again in 45 seconds.");
  });

  it("tells an expired reset link and an expired second step", () => {
    expect(authErrorMessage(requestError("INVALID_TOKEN"), "Failed")).toBe("This link has expired or was already used");
    expect(authErrorMessage(requestError("INVALID_TWO_FACTOR_COOKIE"), "Failed")).toBe("This sign-in timed out. Log in again.");
  });

  it("tells a paused password sign-in apart from a rate limit", () => {
    expect(authErrorMessage(new ApiRequestError(429, "PASSWORD_LOCKED", "x", undefined, 14 * 60 + 10), "Failed")).toBe("Too many wrong passwords. Password sign-in for this account is paused. Try again in 15 minutes.");
  });

  it("knows a lockout from the status of the second step", () => {
    expect(authErrorMessage(requestError("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", 429), "Failed")).toBe("Too many attempts. Try again later.");
  });

  it("uses the fallback for errors without a message", () => {
    expect(authErrorMessage(requestError("SOMETHING_NEW"), "Failed")).toBe("Failed");
    expect(authErrorMessage(requestError(undefined, 500), "Failed")).toBe("Failed");
  });

  it("keeps the message of other errors", () => {
    expect(authErrorMessage(new Error("Wrong password"), "Failed")).toBe("Wrong password");
    expect(authErrorMessage("boom", "Failed")).toBe("Failed");
  });
});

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
