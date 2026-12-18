import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { householdErrorMessage } from "./householdErrorMessage";

describe("householdErrorMessage", () => {
  it("explains a manager who has to hand over", () => {
    const error = new ApiRequestError(409, "manager_must_hand_over", "x");
    expect(householdErrorMessage(error, "Failed")).toBe("Hand over management to another member first.");
  });

  it("explains an invite that no longer works", () => {
    expect(householdErrorMessage(new ApiRequestError(404, "not_found", "x"), "Failed")).toBe("This is not available anymore. Reload the page and try again.");
  });

  it("covers both conflicts: already a member, or an invite is still open", () => {
    expect(householdErrorMessage(new ApiRequestError(409, "conflict", "x"), "Failed")).toBe("This person is already in your household or has an open invite.");
  });

  it("points to the invite link when email invites need mail", () => {
    expect(householdErrorMessage(new ApiRequestError(409, "email_not_configured", "x"), "Failed")).toBe("Invites by email need email to be set up on this server. Create an invite link instead.");
  });

  it("falls back for other errors", () => {
    expect(householdErrorMessage(new ApiRequestError(500, undefined, "boom"), "Failed")).toBe("Failed");
  });
});
