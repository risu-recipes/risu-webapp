import process from "node:process";

/**
 * Starts the server's command again in this same process (same pid, so Docker and systemd see no stop). Nothing of the
 * old run is left: SQLite would otherwise delete the journal of the database at the old path when its last handle goes.
 * Only returns, by throwing, when the system refuses it.
 */
export function restartProcess(): never {
  if (!process.execve) {
    throw new Error("This system cannot restart a process in place");
  }
  return process.execve(process.execPath, [process.execPath, ...process.execArgv, ...process.argv.slice(1)], process.env);
}
