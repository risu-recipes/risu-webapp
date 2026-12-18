import { describe, expect, it } from "bun:test";
import { createShutdown } from "./shutdown";

function setup(stopServer?: (force?: boolean) => Promise<unknown>) {
  const calls: string[] = [];
  const shutdown = createShutdown({
    closeStreams: () => calls.push("streams"),
    stopServer: stopServer ?? (async (force) => { calls.push(force ? "stop-force" : "stop"); }),
    closeDatabase: () => calls.push("db"),
    graceMs: 20,
  });
  return { calls, shutdown };
}

describe("createShutdown", () => {
  it("ends streams, then stops the server, then closes the database", async () => {
    const { calls, shutdown } = setup();
    await shutdown();
    expect(calls).toEqual(["streams", "stop", "db"]);
  });

  it("stops background jobs first", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({ stopJobs: () => calls.push("jobs"), closeStreams: () => calls.push("streams"), stopServer: async () => {}, closeDatabase: () => calls.push("db"), graceMs: 20 });
    await shutdown();
    expect(calls).toEqual(["jobs", "streams", "db"]);
  });

  it("runs only once however often it is called", async () => {
    const { calls, shutdown } = setup();
    await Promise.all([shutdown(), shutdown()]);
    await shutdown();
    expect(calls).toEqual(["streams", "stop", "db"]);
  });

  it("cuts off open requests after the grace period before closing the database", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({
      closeStreams: () => calls.push("streams"),
      stopServer: (force) => {
        calls.push(force ? "stop-force" : "stop");
        return force ? Promise.resolve() : new Promise(() => {});
      },
      closeDatabase: () => calls.push("db"),
      graceMs: 20,
    });
    await shutdown();
    expect(calls).toEqual(["streams", "stop", "stop-force", "db"]);
  });

  it("waits for the workers before closing the database", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({
      closeStreams: () => calls.push("streams"),
      stopWorkers: async () => {
        calls.push("workers");
        await Bun.sleep(30);
        calls.push("workers-done");
      },
      stopServer: async () => {
        calls.push("stop");
      },
      closeDatabase: () => calls.push("db"),
      graceMs: 20,
    });
    await shutdown();
    expect(calls).toEqual(["workers", "streams", "stop", "workers-done", "db"]);
  });
});
