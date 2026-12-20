import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";

const script = join(import.meta.dirname, "healthcheck.ts");
const servers: ReturnType<typeof Bun.serve>[] = [];
const dataDirs: string[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) {
    void server.stop(true);
  }
  for (const dir of dataDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function serve(status: number) {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (request) => new Response(null, { status: new URL(request.url).pathname === "/api/v1/health" ? status : 404 }) });
  servers.push(server);
  return server;
}

/** Runs the command like Docker does: its own process, the port from the environment */
async function runHealthcheck(port: number) {
  const dataDir = mkdtempSync(join(tmpdir(), "risu-healthcheck-"));
  dataDirs.push(dataDir);
  const child = Bun.spawn(["bun", script], {
    env: { PATH: process.env.PATH, RISU_SERVER_PUBLIC_URL: "https://recipes.example.com", RISU_STORAGE_DATA_DIR: dataDir, RISU_SERVER_HOST: "127.0.0.1", RISU_SERVER_PORT: String(port) },
    stdout: "ignore",
    stderr: "pipe",
  });
  const [code, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  return { code, stderr };
}

describe("the healthcheck command", () => {
  it("exits 0 when the server answers healthy", async () => {
    expect((await runHealthcheck(serve(200).port!)).code).toBe(0);
  });

  it("exits 1 when the server answers with an error", async () => {
    expect((await runHealthcheck(serve(500).port!)).code).toBe(1);
  });

  it("exits 1 when no server listens, and says why", async () => {
    const server = serve(200);
    const port = server.port!;
    await server.stop(true);
    const { code, stderr } = await runHealthcheck(port);
    expect(code).toBe(1);
    expect(stderr.length).toBeGreaterThan(0);
  });

  it("exits 1 when the settings are invalid", async () => {
    const result = await runHealthcheck(-1);
    expect(result.code).toBe(1);
  });
});
