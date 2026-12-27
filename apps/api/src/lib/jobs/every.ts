import type { LogArea } from "@risu/shared/log";
import type { Logger } from "../logging/logger";

export interface Job {
  /** Used in "<name> failed" log lines */
  name: string;
  area: LogArea;
  intervalMs: number;
  run: () => unknown;
}

/** An error escaping a timer callback would end the server */
export async function runLogged(log: Logger, job: Omit<Job, "intervalMs">): Promise<void> {
  try {
    await job.run();
  } catch (error) {
    log.error(job.area, `${job.name} failed`, { error });
  }
}

/** Returns the stop function */
export function every(log: Logger, job: Job): () => void {
  void runLogged(log, job);
  const timer = setInterval(() => void runLogged(log, job), job.intervalMs);
  return () => clearInterval(timer);
}
