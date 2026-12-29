import { errorCodes } from "@risu/shared/errors";
import { afterEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "../api/client";
import { i18n } from "../i18n/i18n";
import { apiErrorMessage, errorMessageKeys, genericErrorCodes } from "./apiErrorMessage";

const failure = (status: number, code?: string, retryAfter?: number) => new ApiRequestError(status, code, "English technical text", undefined, retryAfter);

describe("apiErrorMessage", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("gives Better Auth errors a message of their own by code", () => {
    expect(apiErrorMessage(failure(401, "INVALID_EMAIL_OR_PASSWORD"), "Failed")).toBe("Wrong email or password");
    expect(apiErrorMessage(failure(400, "USER_ALREADY_EXISTS"), "Failed")).toBe("An account with this email already exists");
    expect(apiErrorMessage(failure(400, "INVALID_CODE"), "Failed")).toBe("This code is not right");
  });

  it("translates the codes of the account and admin screens", () => {
    expect(apiErrorMessage(failure(409, "last_admin"), "x")).toBe("This is the last admin. Make someone else an admin first.");
    expect(apiErrorMessage(failure(403, "own_account"), "x")).toBe("You cannot do this to your own account.");
    expect(apiErrorMessage(failure(403, "forbidden"), "x")).toBe("You are not allowed to do this.");
    expect(apiErrorMessage(failure(404, "not_found"), "x")).toBe("This does not exist anymore. Reload and try again.");
    expect(apiErrorMessage(failure(502, "email_failed"), "x")).toBe("The email could not be sent. Check the SMTP settings.");
    expect(apiErrorMessage(failure(409, "registration_closed"), "x")).toContain("Registration is closed");
  });

  it("says that a demo saves nothing", () => {
    expect(apiErrorMessage(failure(409, "demo_read_only"), "x")).toBe("This is a demo, you can't do that.");
  });

  it("names a wrong password the same for our codes and Better Auth's", () => {
    for (const code of ["wrong_password", "INVALID_PASSWORD", "WRONG_PASSWORD"]) {
      expect(apiErrorMessage(failure(400, code), "x")).toBe("Wrong password");
    }
  });

  it("asks for a recent login for all three codes", () => {
    for (const code of ["reauth_required", "REAUTH_REQUIRED", "SESSION_NOT_FRESH"]) {
      expect(apiErrorMessage(failure(403, code), "x")).toBe("Please log in again to make this change");
    }
  });

  it("tells a rate limit by its status too, and says when to try again", () => {
    expect(apiErrorMessage(failure(429), "Failed")).toBe("Too many attempts. Try again later.");
    expect(apiErrorMessage(failure(429, undefined, 45), "Failed")).toBe("Too many attempts. Try again in 45 seconds.");
    expect(apiErrorMessage(failure(429, "PASSWORD_LOCKED", 14 * 60 + 10), "Failed")).toBe("Too many wrong passwords. Password sign-in for this account is paused. Try again in 15 minutes.");
  });

  it("answers no connection and expired links", () => {
    expect(apiErrorMessage(failure(0, "network"), "x")).toBe("No connection. Check your internet and try again.");
    expect(apiErrorMessage(failure(400, "INVALID_TOKEN"), "Failed")).toBe("This link has expired or was already used");
    expect(apiErrorMessage(failure(400, "INVALID_TWO_FACTOR_COOKIE"), "Failed")).toBe("This sign-in timed out. Log in again.");
  });

  it("uses the action's fallback for codes without a text", () => {
    expect(apiErrorMessage(failure(400, "SOMETHING_NEW"), "Failed")).toBe("Failed");
    expect(apiErrorMessage(failure(500, "internal"), "Could not save")).toBe("Could not save");
    expect(apiErrorMessage(failure(500), "Failed")).toBe("Failed");
  });

  it("keeps the message of errors that are not failed requests", () => {
    expect(apiErrorMessage(new Error("boom"), "Failed")).toBe("boom");
    expect(apiErrorMessage("boom", "Failed")).toBe("Failed");
  });

  it("lets one screen give a code another text", () => {
    expect(apiErrorMessage(failure(403, "forbidden"), "x", { forbidden: "household:errors.notManager" })).toBe("Only the manager can do this.");
    expect(apiErrorMessage(failure(403, "forbidden"), "x")).toBe("You are not allowed to do this.");
  });

  it("has a text or a deliberate generic answer for every error code of the API", () => {
    for (const code of errorCodes) {
      const known = Object.hasOwn(errorMessageKeys, code);
      const generic = genericErrorCodes.includes(code);
      expect(known !== generic, `${code} needs a text or a place in genericErrorCodes, not both`).toBe(true);
    }
  });

  it("has every text in English and German", async () => {
    for (const language of ["en", "de"]) {
      await i18n.changeLanguage(language);
      for (const key of new Set(Object.values(errorMessageKeys))) {
        expect(i18n.exists(key), `${key} in ${language}`).toBe(true);
      }
    }
  });
});
