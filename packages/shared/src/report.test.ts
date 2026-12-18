import { createReportSchema, reportActionSchema, reportListQuerySchema } from "./report";

describe("createReportSchema", () => {
  it("accepts recipes and users with a reason and an optional note", () => {
    expect(createReportSchema.parse({ targetType: "recipe", targetId: "r1", reason: "spam" })).toEqual({ targetType: "recipe", targetId: "r1", reason: "spam" });
    expect(createReportSchema.parse({ targetType: "user", targetId: "u1", reason: "other", note: " rude " }).note).toBe("rude");
  });

  it("accepts collections but not unknown targets, reasons or long notes", () => {
    expect(createReportSchema.safeParse({ targetType: "collection", targetId: "c1", reason: "spam" }).success).toBe(true);
    expect(createReportSchema.safeParse({ targetType: "comment", targetId: "c1", reason: "spam" }).success).toBe(false);
    expect(createReportSchema.safeParse({ targetType: "recipe", targetId: "r1", reason: "boring" }).success).toBe(false);
    expect(createReportSchema.safeParse({ targetType: "recipe", targetId: "r1", reason: "spam", note: "a".repeat(501) }).success).toBe(false);
  });
});

describe("reportListQuerySchema", () => {
  it("defaults to the open reports, first page", () => {
    expect(reportListQuerySchema.parse({})).toEqual({ status: "open", page: 1, pageSize: 25 });
  });

  it("rejects unknown statuses", () => {
    expect(reportListQuerySchema.safeParse({ status: "pending" }).success).toBe(false);
    expect(reportListQuerySchema.parse({ status: "closed" }).status).toBe("closed");
  });
});

describe("reportActionSchema", () => {
  it("takes an optional note and nothing else", () => {
    expect(reportActionSchema.parse({})).toEqual({});
    expect(reportActionSchema.safeParse({ other: 1 }).success).toBe(false);
  });
});
