import type { LogArea, LogLevel } from "@risu/shared/log";
import type { LogFormat, LogRecord } from "./format";
import process from "node:process";
import { isLogLevelAtLeast } from "@risu/shared/log";
import { formatRecord } from "./format";
import { redactFields } from "./redact";

export type LogFields = Record<string, unknown>;

/** Receives every entry at or above the level, after redaction (the database store is one) */
export type LogSink = (record: LogRecord) => void;

/** How many entries the logger holds for its first sink, so the config warnings and the start line reach the database store */
export const maxEarlyRecords = 100;

type Write = (area: LogArea, message: string, fields?: LogFields) => void;

export interface Logger {
  readonly level: LogLevel;
  debug: Write;
  info: Write;
  warn: Write;
  error: Write;
  log: (level: LogLevel, area: LogArea, message: string, fields?: LogFields) => void;
  /** Whether entries of this level are written at all, to skip building details nobody sees */
  isEnabled: (level: LogLevel) => boolean;
  /** The first sink also gets the entries logged before it was added (at most maxEarlyRecords) */
  addSink: (sink: LogSink) => void;
}

export interface LoggerOptions {
  level?: LogLevel;
  format?: LogFormat;
  /** Where a formatted line goes; by default debug and info to stdout, warn and error to stderr */
  print?: (line: string, level: LogLevel) => void;
  now?: () => Date;
}

export function printToConsole(line: string, level: LogLevel): void {
  (isLogLevelAtLeast(level, "warn") ? process.stderr : process.stdout).write(`${line}\n`);
}

/** Entries below `level` are dropped before anything else happens: neither printed nor stored */
export function createLogger(options: LoggerOptions = {}): Logger {
  const level = options.level ?? "info";
  const format = options.format ?? "text";
  const print = options.print ?? printToConsole;
  const now = options.now ?? (() => new Date());
  const sinks: LogSink[] = [];
  let early: LogRecord[] = [];

  const isEnabled = (candidate: LogLevel) => isLogLevelAtLeast(candidate, level);

  function deliver(sink: LogSink, record: LogRecord): void {
    try {
      sink(record);
    } catch {
      // Logging must never break the request that logs; the line was printed already
    }
  }

  function log(entryLevel: LogLevel, area: LogArea, message: string, fields?: LogFields): void {
    if (!isEnabled(entryLevel)) {
      return;
    }
    const record: LogRecord = { time: now(), level: entryLevel, area, message, fields: redactFields(fields) };
    print(formatRecord(record, format), entryLevel);
    if (sinks.length === 0 && early.length < maxEarlyRecords) {
      early.push(record);
    }
    for (const sink of sinks) {
      deliver(sink, record);
    }
  }

  return {
    level,
    log,
    isEnabled,
    debug: (area, message, fields) => log("debug", area, message, fields),
    info: (area, message, fields) => log("info", area, message, fields),
    warn: (area, message, fields) => log("warn", area, message, fields),
    error: (area, message, fields) => log("error", area, message, fields),
    addSink: (sink) => {
      sinks.push(sink);
      for (const record of early) {
        deliver(sink, record);
      }
      early = [];
    },
  };
}

/** For code that runs outside a server context (the config loader, tests of single functions): prints only */
export const consoleLogger = createLogger();

/** A logger that writes nowhere and keeps what it got, for tests */
export function createMemoryLogger(level: LogLevel = "debug"): Logger & { records: LogRecord[] } {
  const records: LogRecord[] = [];
  const logger = createLogger({ level, print: () => {} });
  logger.addSink((record) => records.push(record));
  return Object.assign(logger, { records });
}
