export interface ShutdownDeps {
  /** Stops background jobs, so none touches the database while it closes */
  stopJobs?: () => void;
  closeStreams: () => void;
  /** Awaited before the database closes */
  stopWorkers?: () => Promise<unknown>;
  stopServer: (force?: boolean) => Promise<unknown>;
  closeDatabase: () => void;
  graceMs?: number;
}

/** Order: stop jobs, end streams, stop server and workers, then close the database */
export function createShutdown(deps: ShutdownDeps): () => Promise<void> {
  let running: Promise<void> | undefined;
  return () => {
    running ??= (async () => {
      deps.stopJobs?.();
      const workers = deps.stopWorkers?.();
      deps.closeStreams();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cutOff = new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          void deps.stopServer(true);
          resolve();
        }, deps.graceMs ?? 5000);
      });
      await Promise.race([deps.stopServer(), cutOff]);
      clearTimeout(timer);
      await workers;
      deps.closeDatabase();
    })();
    return running;
  };
}
