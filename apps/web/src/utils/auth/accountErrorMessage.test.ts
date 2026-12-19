import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { accountErrorMessage, deleteFailure } from "./accountErrorMessage";

const failure = (status: number, code?: string) => new ApiRequestError(status, code, "English message");

describe("accountErrorMessage", () => {
  it("translates the codes the screens react to", () => {
    expect(accountErrorMessage(failure(409, "last_admin"), "x")).toBe("This is the last admin. Make someone else an admin first.");
    expect(accountErrorMessage(failure(403, "own_account"), "x")).toBe("You cannot do this to your own account.");
    expect(accountErrorMessage(failure(403, "forbidden"), "x")).toBe("You are not allowed to do this.");
    expect(accountErrorMessage(failure(404, "not_found"), "x")).toBe("This does not exist anymore. Reload and try again.");
    expect(accountErrorMessage(failure(409, "email_not_configured"), "x")).toBe("Email is not set up on this server.");
    expect(accountErrorMessage(failure(502, "email_failed"), "x")).toBe("The email could not be sent. Check the SMTP settings.");
    expect(accountErrorMessage(failure(409, "registration_closed"), "x")).toContain("Registration is closed");
  });

  it("names a wrong password the same for our codes and Better Auth's", () => {
    for (const code of ["wrong_password", "INVALID_PASSWORD"]) {
      expect(accountErrorMessage(failure(400, code), "x")).toBe("Wrong password");
    }
  });

  it("leaves other errors to the auth messages", () => {
    expect(accountErrorMessage(failure(0, "network"), "x")).toBe("No connection. Check your internet and try again.");
    expect(accountErrorMessage(failure(500, "internal"), "Fallback")).toBe("Fallback");
    expect(accountErrorMessage(new Error("boom"), "Fallback")).toBe("boom");
  });
});

describe("deleteFailure", () => {
  it("tells the reasons apart", () => {
    expect(deleteFailure(failure(403, "wrong_password"))).toBe("wrongPassword");
    expect(deleteFailure(failure(403, "reauth_required"))).toBe("reauth");
    expect(deleteFailure(failure(409, "last_admin"))).toBeNull();
    expect(deleteFailure(failure(500, "internal"))).toBeNull();
    expect(deleteFailure(new Error("x"))).toBeNull();
  });
});
