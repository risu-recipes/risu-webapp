import process from "node:process";

/**
 * Keeps the pid, so Docker and systemd see no stop. Nothing of the old run may survive, or SQLite would delete
 * the journal at the old path. Only returns by throwing, when the system refuses
 */
export function restartProcess(): never {
  if (!process.execve) {
    throw new Error("This system cannot restart a process in place");
  }
  return process.execve(process.execPath, [process.execPath, ...process.execArgv, ...process.argv.slice(1)], process.env);
}
