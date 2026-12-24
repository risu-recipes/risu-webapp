import process from "node:process";
import { createApp, maxBodyBytes } from "./app";
import { createContext } from "./createContext";
import { closeDatabase } from "./db/connection";
import { DatabaseRefusedError } from "./db/migrate";
import { ensureInitialAdmin } from "./lib/auth/setup/initialAdmin";
import { startDailyBackup } from "./lib/backups/backups";
import { loadConfig } from "./lib/config/loadConfig";
import { ConfigError } from "./lib/config/sources";
import { cancelFoodRefresh } from "./lib/foods/foodChanges";
import { startImportCleanup } from "./lib/imports/fromFile/imports";
import { startDailyCleanup } from "./lib/jobs/dailyCleanup";
import { consoleLogger, createLogger } from "./lib/logging/logger";
import { startDailyFill } from "./lib/mealPlan/fill";
import { startGrantCleanup } from "./lib/oauth/grants";
import { appVersion } from "./lib/version";
import { createShutdown } from "./shutdown";

async function main() {
  // The database, its backups and the pictures are for this account alone, also in a folder shared with the host
  process.umask(0o077);
  let config;
  // The level is only known once the config is read, so its warnings wait for the real logger
  const configWarnings: string[] = [];
  try {
    config = loadConfig(process.env, (message) => configWarnings.push(message));
  } catch (error) {
    if (error instanceof ConfigError) {
      consoleLogger.error("config", error.message);
      process.exit(1);
    }
    throw error;
  }
  const log = createLogger({ level: config.server.log_level, format: config.server.log_format });
  for (const warning of configWarnings) {
    log.warn("config", warning);
  }

  // Nothing should get here, but an error nobody caught ends the process: say so in the log and stop in order
  let shutdown = async () => {};
  const stopAfterError = (error: unknown) => {
    log.error("startup", "Stopping after an unexpected error", { error });
    void shutdown().finally(() => process.exit(1));
  };
  process.on("uncaughtException", stopAfterError);
  process.on("unhandledRejection", stopAfterError);
  log.info("startup", "Starting", { version: appVersion, logLevel: config.server.log_level });

  let started;
  try {
    started = createContext(config, { log });
  } catch (error) {
    if (error instanceof DatabaseRefusedError) {
      log.error("startup", error.message);
    } else {
      log.error("startup", "Starting failed", { error });
    }
    process.exit(1);
  }
  const { ctx, migration } = started;
  if (migration.pending > 0) {
    log.info("startup", `Applied ${migration.pending} database migration(s)`, { migrations: migration.pending });
    if (migration.backupFile) {
      log.info("backups", "Copied the database before migrating", { file: migration.backupFile });
    }
  } else {
    log.debug("startup", "The database is up to date");
  }

  try {
    await ensureInitialAdmin(ctx);
  } catch (error) {
    log.error("startup", "Could not create the initial admin from auth.initial_admin", { error });
    process.exit(1);
  }

  // Files of imports that were waiting when the server stopped: their previews went with the process
  ctx.imports.clearLeftovers();
  const app = createApp(ctx);
  ctx.webhooks.start();
  const server = Bun.serve({
    port: config.server.port,
    hostname: config.server.host,
    // Must stay well above the live channel heartbeat, or Bun drops idle event streams
    idleTimeout: 120,
    // The largest body is an import file; every other route keeps its own, smaller limit in app.ts (Bun's default is 128 MB)
    maxRequestBodySize: maxBodyBytes(config),
    // The peer address is what lib/http/clientIp.ts needs to know whether X-Forwarded-For may be believed
    fetch: (request, bunServer) => app.fetch(request, { peerIp: bunServer.requestIP(request)?.address }),
  });
  log.info("startup", "Listening", { url: server.url.toString(), publicUrl: config.server.public_url });

  const stopDailyFill = startDailyFill(ctx);
  const stopDailyBackup = startDailyBackup(ctx);
  const stopGrantCleanup = startGrantCleanup(ctx);
  const stopImportCleanup = startImportCleanup(ctx);
  const stopDailyCleanup = startDailyCleanup(ctx);
  shutdown = createShutdown({
    stopJobs: () => {
      stopDailyFill();
      stopDailyBackup();
      stopGrantCleanup();
      stopImportCleanup();
      stopDailyCleanup();
      cancelFoodRefresh(ctx);
    },
    stopWorkers: () => Promise.all([ctx.webhooks.stop(), ctx.imports.stop()]),
    closeStreams: () => ctx.live.hub.close(),
    stopServer: (force) => server.stop(force),
    closeDatabase: () => closeDatabase(ctx.db),
  });
  const exitAfterShutdown = (signal: string) => {
    log.info("startup", "Shutting down", { signal });
    void shutdown().then(() => process.exit(0));
  };
  process.on("SIGINT", () => exitAfterShutdown("SIGINT"));
  process.on("SIGTERM", () => exitAfterShutdown("SIGTERM"));
}

void main();
