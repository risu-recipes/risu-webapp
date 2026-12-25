import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { e2eApiEnv } from "./e2eEnv";

export interface OwnInstance {
  baseURL: string;
  stop: () => Promise<void>;
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address() as { port: number };
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

/** A server of its own beside the shared one, on a free port and with an empty data folder. Uses the web app the main server built. */
export async function startOwnInstance(name: string, env: Record<string, string>): Promise<OwnInstance> {
  const port = await freePort();
  const baseURL = `http://localhost:${port}`;
  const dataDir = mkdtempSync(path.join(tmpdir(), `risu-e2e-${name}-`));
  const child: ChildProcess = spawn("bun", ["src/index.ts"], {
    cwd: path.resolve(import.meta.dirname, "../../../api"),
    env: { ...process.env, ...e2eApiEnv(), RISU_SERVER_PORT: String(port), RISU_SERVER_PUBLIC_URL: baseURL, RISU_STORAGE_DATA_DIR: dataDir, ...env },
    stdio: "ignore",
  });
  const stop = async () => {
    if (child.exitCode === null) {
      const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
      child.kill("SIGTERM");
      await exited;
    }
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) {
        throw new Error(`The ${name} instance stopped with code ${child.exitCode}`);
      }
      try {
        if ((await fetch(`${baseURL}/api/v1/health`)).ok) {
          return { baseURL, stop };
        }
      } catch {
        // Not listening yet
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`The ${name} instance did not start in time`);
  } catch (error) {
    await stop();
    throw error;
  }
}

/**
 * A server with SMTP set up to the sink. The shared server has no mail on purpose: with mail,
 * the admin's reset link is mailed instead of shown, and many specs rely on seeing it.
 */
export function startMailInstance(smtpPort: number): Promise<OwnInstance> {
  return startOwnInstance("mail", {
    RISU_EMAIL_SMTP_HOST: "127.0.0.1",
    RISU_EMAIL_SMTP_PORT: String(smtpPort),
    RISU_EMAIL_SMTP_SECURITY: "none",
    RISU_EMAIL_FROM: "risu@example.com",
  });
}
