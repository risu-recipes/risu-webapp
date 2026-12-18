import { apiErrorSchema, errorCodes, isApiError } from "./errors";

describe("isApiError", () => {
  it("accepts a known code with or without a message", () => {
    expect(isApiError({ error: "not_found" })).toBe(true);
    expect(isApiError({ error: "validation_failed", message: "Bad", issues: [] })).toBe(true);
  });

  it("rejects other values", () => {
    expect(isApiError({ error: "teapot" })).toBe(false);
    expect(isApiError({})).toBe(false);
    expect(isApiError(null)).toBe(false);
    expect(isApiError("not_found")).toBe(false);
  });
});

describe("apiErrorSchema", () => {
  it("accepts every code and the optional parts", () => {
    for (const error of errorCodes) {
      expect(apiErrorSchema.safeParse({ error }).success).toBe(true);
    }
    expect(apiErrorSchema.safeParse({ error: "validation_failed", message: "Bad", issues: [{ path: ["a", 0], message: "x" }] }).success).toBe(true);
  });

  it("rejects an unknown code", () => {
    expect(apiErrorSchema.safeParse({ error: "teapot" }).success).toBe(false);
  });
});
