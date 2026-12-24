import type { LogLevel } from "@risu/shared/log";
import type { LogRecord } from "../lib/logging/format";
import type { Logger } from "../lib/logging/logger";
import { createLogger } from "../lib/logging/logger";

/** A logger that writes nowhere and keeps what it got, for tests */
export function createMemoryLogger(level: LogLevel = "debug"): Logger & { records: LogRecord[] } {
  const records: LogRecord[] = [];
  const logger = createLogger({ level, print: () => {} });
  logger.addSink((record) => records.push(record));
  return Object.assign(logger, { records });
}
