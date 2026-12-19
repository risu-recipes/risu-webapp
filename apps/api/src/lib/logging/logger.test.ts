import type { LogLevel } from "@risu/shared/log";
import { describe, expect, it } from "bun:test";
import { formatJson, formatText } from "./format";
import { createLogger, maxEarlyRecords } from "./logger";

const at = new Date("2026-12-18T09:30:00.000Z");

function capture(level: LogLevel, format: "text" | "json" = "text") {
  const lines: Array<{ line: string; level: LogLevel }> = [];
  const logger = createLogger({ level, format, now: () => at, print: (line, entryLevel) => lines.push({ line, level: entryLevel }) });
  const stored: string[] = [];
  logger.addSink((record) => stored.push(record.message));
  return { logger, lines, stored };
}

describe("createLogger", () => {
  it("drops entries below the level: neither printed nor handed to the sinks", () => {
    const { logger, lines, stored } = capture("warn");
    logger.debug("http", "debug");
    logger.info("startup", "info");
    logger.warn("auth", "warn");
    logger.error("http", "error");
    expect(lines.map((entry) => entry.line.split(" ").at(-1))).toEqual(["warn", "error"]);
    expect(stored).toEqual(["warn", "error"]);
  });

  it("lets everything through at debug and says which levels it writes", () => {
    const { logger, stored } = capture("debug");
    for (const level of ["debug", "info", "warn", "error"] as const) {
      logger.log(level, "startup", level);
    }
    expect(stored).toEqual(["debug", "info", "warn", "error"]);
    expect(capture("info").logger.isEnabled("debug")).toBe(false);
    expect(capture("info").logger.isEnabled("error")).toBe(true);
  });

  it("hands the entries logged before the first sink to it, and only to it", () => {
    const logger = createLogger({ level: "info", print: () => {} });
    logger.debug("config", "below the level");
    logger.warn("config", "TZ is not set");
    logger.info("startup", "Starting");
    const first: string[] = [];
    logger.addSink((record) => first.push(record.message));
    logger.info("startup", "Listening");
    const second: string[] = [];
    logger.addSink((record) => second.push(record.message));
    expect(first).toEqual(["TZ is not set", "Starting", "Listening"]);
    expect(second).toEqual([]);
  });

  it("holds a bounded number of early entries", () => {
    const logger = createLogger({ level: "info", print: () => {} });
    for (let i = 0; i < maxEarlyRecords + 5; i++) {
      logger.info("startup", `entry ${i}`);
    }
    const stored: string[] = [];
    logger.addSink((record) => stored.push(record.message));
    expect(stored).toHaveLength(maxEarlyRecords);
    expect(stored[0]).toBe("entry 0");
  });

  it("keeps logging when a sink throws", () => {
    const { logger, lines } = capture("info");
    logger.addSink(() => {
      throw new Error("database is closed");
    });
    logger.info("startup", "first");
    logger.info("startup", "second");
    expect(lines).toHaveLength(2);
  });

  it("prints JSON lines when asked", () => {
    const { logger, lines } = capture("info", "json");
    logger.info("webhooks", "Webhook delivered", { status: 200 });
    expect(JSON.parse(lines[0]!.line)).toEqual({ time: at.toISOString(), level: "info", area: "webhooks", message: "Webhook delivered", fields: { status: 200 } });
  });
});

describe("formatText", () => {
  it("writes time, level, area, message and the details on one line", () => {
    const line = formatText({ time: at, level: "info", area: "auth", message: "Signed in", fields: { userId: "u1", username: "ann", method: "password" } });
    expect(line).toBe("2026-12-18T09:30:00.000Z INFO  auth Signed in userId=u1 username=ann method=password");
  });

  it("quotes values with spaces and keeps a multi-line message on one line", () => {
    const line = formatText({ time: at, level: "error", area: "http", message: "Unhandled error\nat line 2", fields: { error: { message: "a b" }, path: "/api/v1/recipes/:id", note: "two words" } });
    expect(line).not.toContain("\n");
    expect(line).toContain("note=\"two words\"");
    expect(line).toContain("path=/api/v1/recipes/:id");
    expect(line).toContain("error={\"message\":\"a b\"}");
  });
});

describe("formatJson", () => {
  it("leaves out empty details", () => {
    expect(JSON.parse(formatJson({ time: at, level: "warn", area: "config", message: "m", fields: {} }))).toEqual({ time: at.toISOString(), level: "warn", area: "config", message: "m" });
  });
});
