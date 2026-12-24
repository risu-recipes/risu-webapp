import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { afterEach, beforeEach, expect, it } from "bun:test";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "risu-server-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

it("keeps its files to itself, and logs an error nobody caught and stops in order instead of vanishing", async () => {
  // Rejects a promise in the server's process once it listens, on a free port
  const preload = join(dir, "reject.ts");
  writeFileSync(preload, "const { serve } = Bun; Bun.serve = (options) => { setTimeout(() => void Promise.reject(new Error('forgotten')), 50); return serve({ ...options, port: 0 }); };");
  const server = Bun.spawn([process.execPath, "--preload", preload, join(import.meta.dirname, "index.ts")], {
    env: { PATH: process.env.PATH, RISU_STORAGE_DATA_DIR: join(dir, "data"), RISU_SERVER_HOST: "127.0.0.1", RISU_SERVER_PUBLIC_URL: "http://127.0.0.1" },
    stdout: "ignore",
    stderr: "pipe",
  });
  const output = await new Response(server.stderr).text();
  expect(await server.exited).toBe(1);
  expect(output).toContain("Stopping after an unexpected error");
  expect(output).toContain("forgotten");
  // Nobody else on the host may read the database or its first daily backup
  for (const file of ["risu.db", ...readdirSync(join(dir, "data", "backups")).map((name) => join("backups", name))]) {
    expect(statSync(join(dir, "data", file)).mode & 0o077).toBe(0);
  }
}, 60_000);
