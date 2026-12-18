import { describe, expect, it } from "vitest";
import { errorMessage } from "./errorMessage";

describe("errorMessage", () => {
  it("uses the message of an Error", () => {
    expect(errorMessage(new Error("Wrong password"), "Failed")).toBe("Wrong password");
  });

  it("uses the fallback for anything else", () => {
    expect(errorMessage("oops", "Failed")).toBe("Failed");
    expect(errorMessage(undefined, "Failed")).toBe("Failed");
    expect(errorMessage({ message: "plain object" }, "Failed")).toBe("Failed");
  });
});
