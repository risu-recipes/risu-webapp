import type { LogRecord } from "../logging/format";
import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { CodedHttpException, RateLimitedException } from "../http/errors";
import { createLogger } from "../logging/logger";
import { describeFailure } from "./defineTool";

function withLog() {
  const records: LogRecord[] = [];
  const log = createLogger({ print: () => {} });
  log.addSink((record) => records.push(record));
  return { log, records };
}

function sqliteError(): unknown {
  try {
    new Database(":memory:").run("SELECT * FROM secret_table");
  } catch (error) {
    return error;
  }
  throw new Error("expected the query to fail");
}

describe("describeFailure", () => {
  it.each([
    ["a plain error", new Error("token=abc in /srv/app/lib/thing.ts")],
    ["a SQLite error", sqliteError()],
    ["a 5xx HTTPException", new HTTPException(500, { message: "Database file is locked at /data/risu.db" })],
  ])("keeps the text of %s from the client and logs it", (_, error) => {
    const { log, records } = withLog();
    const message = describeFailure(error, log);
    expect(message).toBe("Something went wrong on the server");
    expect(records).toEqual([expect.objectContaining({ level: "error", area: "mcp", message: "A tool failed" })]);
  });

  it("passes on the message of errors raised on purpose, without logging them", () => {
    const { log, records } = withLog();
    expect(describeFailure(new CodedHttpException(404, "not_found", "Recipe not found"), log)).toBe("Recipe not found");
    expect(describeFailure(new HTTPException(403, { message: "Admins only" }), log)).toBe("Admins only");
    expect(describeFailure(new RateLimitedException(30), log)).toBe("Too many requests, try again later (retry after 30 seconds)");
    const invalid = z.object({ title: z.string() }).safeParse({});
    expect(describeFailure(invalid.error, log)).toStartWith("Invalid input: title:");
    expect(records).toEqual([]);
  });
});
