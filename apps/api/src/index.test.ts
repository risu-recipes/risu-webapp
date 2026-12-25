import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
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
  // Nobody else on the host may read the database or its first scheduled backup
  for (const file of ["risu.db", ...readdirSync(join(dir, "data", "backups")).map((name) => join("backups", name))]) {
    expect(statSync(join(dir, "data", file)).mode & 0o077).toBe(0);
  }
}, 60_000);

it("refuses to start on a data folder another server is using, and leaves that one alone", async () => {
  const probes = [Bun.serve({ port: 0, fetch: () => new Response() }), Bun.serve({ port: 0, fetch: () => new Response() })];
  const [port, otherPort] = probes.map((probe) => probe.port);
  await Promise.all(probes.map((probe) => probe.stop(true)));
  const start = (serverPort: number) =>
    Bun.spawn([process.execPath, join(import.meta.dirname, "index.ts")], {
      env: { PATH: process.env.PATH, RISU_STORAGE_DATA_DIR: join(dir, "data"), RISU_SERVER_HOST: "127.0.0.1", RISU_SERVER_PORT: String(serverPort), RISU_SERVER_PUBLIC_URL: "http://127.0.0.1" },
      stdout: "ignore",
      stderr: "pipe",
    });
  const isHealthy = async () => (await fetch(`http://127.0.0.1:${port}/api/v1/health`).catch(() => null))?.ok ?? false;
  const first = start(port!);
  try {
    const end = Date.now() + 30_000;
    while (!(await isHealthy())) {
      if (Date.now() > end) throw new Error("Not in time");
      await Bun.sleep(50);
    }
    mkdirSync(join(dir, "data", "imports"), { recursive: true });
    writeFileSync(join(dir, "data", "imports", "running-import.zip"), "the upload of an import that is running");
    const second = start(otherPort!);
    const output = await new Response(second.stderr).text();
    expect(await second.exited).toBe(1);
    expect(output).toContain(`Another Risu server is using the data folder ${join(dir, "data")}`);
    // It stopped before it touched anything: the first one's import file is still there
    expect(readdirSync(join(dir, "data", "imports"))).toEqual(["running-import.zip"]);
    expect(await isHealthy()).toBe(true);
  } finally {
    first.kill();
  }
  expect(await first.exited).toBe(0);
}, 60_000);

/** A change of the instance name whose last byte only comes with `finish`, which answers what the server said */
function slowPatch(port: number, cookie: string, instanceName: string) {
  const body = JSON.stringify({ instanceName });
  const socket = connect(port, "127.0.0.1");
  let answer = "";
  socket.on("data", (data) => (answer += data.toString()));
  const closed = new Promise<void>((resolve) => socket.on("close", () => resolve()));
  const head = ["PATCH /api/v1/admin/settings HTTP/1.1", `Host: 127.0.0.1:${port}`, `Origin: http://127.0.0.1:${port}`, `Cookie: ${cookie}`, "Content-Type: application/json", `Content-Length: ${body.length}`, "Connection: close"];
  const started = new Promise<void>((resolve) => socket.write(`${head.join("\r\n")}\r\n\r\n${body.slice(0, -1)}`, () => resolve())).then(() => Bun.sleep(200));
  return {
    started,
    finish: async () => {
      socket.write(body.slice(-1));
      await closed;
      return answer;
    },
  };
}

it("restores a backup: it starts again in place with the state of then, and nobody is signed in any more", async () => {
  // A free port that stays the same over the restart, which the test has to find again
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = probe;
  await probe.stop(true);
  const origin = `http://127.0.0.1:${port}`;
  const server = Bun.spawn([process.execPath, join(import.meta.dirname, "index.ts")], {
    env: { PATH: process.env.PATH, RISU_STORAGE_DATA_DIR: join(dir, "data"), RISU_SERVER_HOST: "127.0.0.1", RISU_SERVER_PORT: String(port), RISU_SERVER_PUBLIC_URL: origin, RISU_AUTH_RATE_LIMIT_ENABLED: "false" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const errors = new Response(server.stderr).text();
  let cookie = "";
  const call = (path: string, method = "GET", body?: unknown) =>
    fetch(`${origin}${path}`, { method, headers: { "Content-Type": "application/json", "Origin": origin, cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const until = async (done: () => Promise<boolean>) => {
    const end = Date.now() + 30_000;
    while (!(await done().catch(() => false))) {
      if (Date.now() > end) throw new Error("Not in time");
      await Bun.sleep(50);
    }
  };
  const signIn = async () => {
    const response = await call("/api/auth/sign-in/email", "POST", { email: "admin@example.com", password: "a long password" });
    cookie = response.headers.getSetCookie().map((entry) => entry.split(";")[0]).join("; ");
    return response.status;
  };
  const instanceName = async () => ((await (await call("/api/v1/admin/settings")).json()) as { instanceName: string }).instanceName;

  try {
    await until(async () => (await call("/api/v1/health")).ok);
    expect((await call("/api/v1/setup", "POST", { email: "admin@example.com", password: "a long password" })).status).toBe(201);
    expect(await signIn()).toBe(200);
    await call("/api/v1/admin/settings", "PATCH", { instanceName: "Before" });
    const { backup } = (await (await call("/api/v1/admin/backups", "POST")).json()) as { backup: { name: string } };
    await call("/api/v1/admin/settings", "PATCH", { instanceName: "After" });

    // A change on its way when the server restarts: it is answered, so it has to be in the copy of the current state
    const slow = slowPatch(port!, cookie, "Last");
    await slow.started;
    expect((await call(`/api/v1/admin/backups/${backup.name}/restore`, "POST")).status).toBe(202);
    expect(await slow.finish()).toContain("200 OK");

    await until(async () => (await call("/api/v1/me")).status === 401);
    expect(await signIn()).toBe(200);
    expect(await instanceName()).toBe("Before");
    // The way back is the copy made just before
    const { backups } = (await (await call("/api/v1/admin/backups")).json()) as { backups: { name: string; kind: string }[] };
    const current = backups.find(({ kind }) => kind === "restore")!;
    expect((await call(`/api/v1/admin/backups/${current.name}/restore`, "POST")).status).toBe(202);
    await until(async () => (await call("/api/v1/me")).status === 401);
    expect(await signIn()).toBe(200);
    expect(await instanceName()).toBe("Last");
    expect(server.exitCode).toBeNull();
  } finally {
    server.kill();
  }
  // Still the same process, which stops in order when told to
  expect(await server.exited).toBe(0);
  expect(await errors).toBe("");
}, 90_000);
