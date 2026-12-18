import process from "node:process";
import { createApp } from "./app";
import { createContext } from "./createContext";
import { closeDatabase } from "./db/connection";
import { DatabaseNewerError } from "./db/migrate";
import { ensureInitialAdmin } from "./lib/auth/initialAdmin";
import { loadConfig } from "./lib/config/loadConfig";
import { ConfigError } from "./lib/config/sources";
import { startDailyFill } from "./lib/mealPlan/fill";
import { createShutdown } from "./shutdown";

async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }

  let started;
  try {
    started = createContext(config);
  } catch (error) {
    if (error instanceof DatabaseNewerError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
  const { ctx, migration } = started;
  if (migration.pending > 0) {
    console.warn(`Applied ${migration.pending} database migration(s)${migration.backupFile ? `, copy of the old database: ${migration.backupFile}` : ""}`);
  }

  await ensureInitialAdmin(ctx);

  const app = createApp(ctx);
  ctx.webhooks.start();
  const server = Bun.serve({
    port: config.server.port,
    hostname: config.server.host,
    // Must stay well above the live channel heartbeat, or Bun drops idle event streams
    idleTimeout: 120,
    // The peer address is what lib/http/clientIp.ts needs to know whether X-Forwarded-For may be believed
    fetch: (request, bunServer) => app.fetch(request, { peerIp: bunServer.requestIP(request)?.address }),
  });
  console.warn(`API listening on ${server.url}`);

  const stopDailyFill = startDailyFill(ctx);
  const shutdown = createShutdown({
    stopJobs: stopDailyFill,
    stopWorkers: () => ctx.webhooks.stop(),
    closeStreams: () => ctx.live.hub.close(),
    stopServer: (force) => server.stop(force),
    closeDatabase: () => closeDatabase(ctx.db),
  });
  const exitAfterShutdown = () => void shutdown().then(() => process.exit(0));
  process.on("SIGINT", exitAfterShutdown);
  process.on("SIGTERM", exitAfterShutdown);
}

void main();
