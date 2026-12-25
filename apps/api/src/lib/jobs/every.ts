import type { LogArea } from "@risu/shared/log";
import type { Logger } from "../logging/logger";

export interface Job {
  /** Names the job in the log: "Scheduled backup" becomes "Scheduled backup failed" */
  name: string;
  area: LogArea;
  intervalMs: number;
  run: () => unknown;
}

/** Runs the work and logs it when it fails. An error that leaves a timer callback would end the server. */
export async function runLogged(log: Logger, job: Omit<Job, "intervalMs">): Promise<void> {
  try {
    await job.run();
  } catch (error) {
    log.error(job.area, `${job.name} failed`, { error });
  }
}

/** Runs the job now and then every `intervalMs`; returns the function that stops it */
export function every(log: Logger, job: Job): () => void {
  void runLogged(log, job);
  const timer = setInterval(() => void runLogged(log, job), job.intervalMs);
  return () => clearInterval(timer);
}
