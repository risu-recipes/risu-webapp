import { isLogLevelAtLeast, logDownloadQuerySchema, logLevelsFrom, logListQuerySchema } from "./log";

describe("log levels", () => {
  it("orders debug, info, warn, error", () => {
    expect(isLogLevelAtLeast("error", "warn")).toBe(true);
    expect(isLogLevelAtLeast("warn", "warn")).toBe(true);
    expect(isLogLevelAtLeast("info", "warn")).toBe(false);
    expect(isLogLevelAtLeast("debug", "debug")).toBe(true);
  });

  it("lists the levels a minimum lets through", () => {
    expect(logLevelsFrom("debug")).toEqual(["debug", "info", "warn", "error"]);
    expect(logLevelsFrom("warn")).toEqual(["warn", "error"]);
    expect(logLevelsFrom("error")).toEqual(["error"]);
  });
});

describe("logListQuerySchema", () => {
  it("pages 50 entries by default and reads numbers from the query string", () => {
    expect(logListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 50 });
    expect(logListQuerySchema.parse({ page: "3", pageSize: "20" })).toMatchObject({ page: 3, pageSize: 20 });
  });

  it("takes the filters and trims the search", () => {
    const query = logListQuerySchema.parse({ minLevel: "warn", area: "auth", from: "2026-12-01T00:00:00Z", to: "2026-12-02T00:00:00+01:00", q: "  failed " });
    expect(query).toMatchObject({ minLevel: "warn", area: "auth", q: "failed" });
  });

  it.each([{ level: "loud" }, { area: "kitchen" }, { from: "yesterday" }, { pageSize: "500" }, { q: "x".repeat(201) }])("refuses %j", (query) => {
    expect(logListQuerySchema.safeParse(query).success).toBe(false);
  });
});

describe("logDownloadQuerySchema", () => {
  it("downloads NDJSON unless plain text is asked for", () => {
    expect(logDownloadQuerySchema.parse({}).format).toBe("ndjson");
    expect(logDownloadQuerySchema.parse({ format: "text" }).format).toBe("text");
    expect(logDownloadQuerySchema.safeParse({ format: "csv" }).success).toBe(false);
  });
});
