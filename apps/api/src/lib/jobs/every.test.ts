import { describe, expect, it } from "bun:test";
import { createMemoryLogger } from "../../test/memoryLogger";
import { waitFor } from "../../test/timing";
import { every } from "./every";

describe("every", () => {
  it("runs at once and again until it is stopped", async () => {
    let runs = 0;
    const stop = every(createMemoryLogger(), { name: "Counting", area: "startup", intervalMs: 1, run: () => runs++ });
    expect(runs).toBe(1);
    await waitFor(() => runs >= 3);
    stop();
    const stoppedAt = runs;
    await Bun.sleep(10);
    expect(runs).toBe(stoppedAt);
  });

  it("logs a job that throws or rejects and keeps going", async () => {
    const throws = () => {
      throw new Error("disk full");
    };
    for (const fail of [throws, () => Promise.reject(new Error("disk full"))]) {
      const log = createMemoryLogger();
      const stop = every(log, { name: "Clean-up", area: "backups", intervalMs: 1, run: fail });
      await waitFor(() => log.records.length >= 2);
      stop();
      expect(log.records[0]).toMatchObject({ level: "error", area: "backups", message: "Clean-up failed" });
    }
  });
});
