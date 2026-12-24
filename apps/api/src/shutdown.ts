export interface ShutdownDeps {
  /** Stops background jobs, so none touches the database while it closes */
  stopJobs?: () => void;
  closeStreams: () => void;
  /** Lets background work that writes to the database (webhook deliveries, an import) finish; awaited before the database closes */
  stopWorkers?: () => Promise<unknown>;
  stopServer: (force?: boolean) => Promise<unknown>;
  closeDatabase: () => void;
  /** How long to wait for open requests before cutting them off */
  graceMs?: number;
}

/** Ordered, once-only shutdown: stop jobs, end live streams, stop the server and the workers, then close the database */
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
