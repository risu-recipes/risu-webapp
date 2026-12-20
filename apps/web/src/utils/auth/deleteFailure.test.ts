import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { deleteFailure } from "./deleteFailure";

const failure = (status: number, code?: string) => new ApiRequestError(status, code, "English message");

describe("deleteFailure", () => {
  it("tells the reasons apart", () => {
    expect(deleteFailure(failure(403, "wrong_password"))).toBe("wrongPassword");
    expect(deleteFailure(failure(403, "reauth_required"))).toBe("reauth");
    expect(deleteFailure(failure(409, "last_admin"))).toBeNull();
    expect(deleteFailure(failure(500, "internal"))).toBeNull();
    expect(deleteFailure(new Error("x"))).toBeNull();
  });
});
