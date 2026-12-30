import process from "node:process";
import { createApp, maxBodyBytes } from "./app";
import { createContext } from "./createContext";
import { closeDatabase } from "./db/connection";
import { DatabaseRefusedError } from "./db/migrate";
import { ensureInitialAdmin } from "./lib/auth/setup/initialAdmin";
import { backupDirOf } from "./lib/backups/backups";
import { applyPendingRestore } from "./lib/backups/restore";
import { startScheduledBackups } from "./lib/backups/scheduledBackup";
import { loadConfig } from "./lib/config/loadConfig";
import { ConfigError } from "./lib/config/sources";
import { cancelFoodRefresh } from "./lib/foods/foodChanges";
import { startImportCleanup } from "./lib/imports/fromFile/imports";
import { startDailyCleanup } from "./lib/jobs/dailyCleanup";
import { consoleLogger, createLogger } from "./lib/logging/logger";
import { startDailyFill } from "./lib/mealPlan/fill";
import { startGrantCleanup } from "./lib/oauth/grants";
import { DataFolderInUseError, lockDataFolder } from "./lib/storage/dataFolderLock";
import { appVersion } from "./lib/version";
import { restartProcess } from "./restartProcess";
import { createShutdown } from "./shutdown";

async function main() {
  // Database, backups and pictures are private to this account, even in a shared folder
  process.umask(0o077);
  let config;
  // Warnings wait for the real logger: the level comes from the config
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
  if (config.demo.enabled) {
    log.warn("config", "Demo mode is on: nobody can save anything");
  }

  // Uncaught errors are logged and stop the server in order
  let shutdown = async () => {};
  const stopAfterError = (error: unknown) => {
    log.error("startup", "Stopping after an unexpected error", { error });
    void shutdown().finally(() => process.exit(1));
  };
  process.on("uncaughtException", stopAfterError);
  process.on("unhandledRejection", stopAfterError);
  log.info("startup", "Starting", { version: appVersion, logLevel: config.server.log_level });

  let dataFolder: ReturnType<typeof lockDataFolder>;
  try {
    // Lock before changes: a pending restore replaces the database
    dataFolder = lockDataFolder(config.storage.data_dir);
  } catch (error) {
    if (error instanceof DataFolderInUseError) {
      log.error("startup", error.message);
    } else {
      log.error("startup", `Could not take the data folder ${config.storage.data_dir}`, { error });
    }
    process.exit(1);
  }

  let isStopping = false;
  let lastStep = () => {};
  const restart = (beforeClosing = () => {}) => {
    log.info("startup", "Restarting");
    lastStep = beforeClosing;
    void shutdown().then(() => {
      // Asked to stop meanwhile: the next start resumes
      if (isStopping) {
        process.exit(0);
      }
      dataFolder.release();
      restartProcess();
    }).catch((error: unknown) => {
      // With a restart policy the container comes back by itself
      consoleLogger.error("startup", "Restarting failed, start the server again", { error });
      process.exit(1);
    });
  };

  let started;
  let isRestored = false;
  try {
    isRestored = applyPendingRestore(config.storage.database_file);
    if (isRestored) {
      log.info("backups", "The restored backup is the database now");
    }
    started = createContext(config, { log, restart });
  } catch (error) {
    if (error instanceof DatabaseRefusedError) {
      log.error("startup", error.message);
    } else {
      log.error("startup", "Starting failed", { error });
    }
    if (isRestored) {
      log.error("startup", `This was the first start with a restored backup. The state before it is the newest pre-restore-... file in ${backupDirOf(config)}; docs/self-hosting.md says under "Restore" how to put it back by hand.`);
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

  // Removes files of imports that were waiting when the server stopped, as their previews are gone
  ctx.imports.clearLeftovers();
  const app = createApp(ctx);
  ctx.webhooks.start();
  const server = Bun.serve({
    port: config.server.port,
    hostname: config.server.host,
    // Must stay well above the live heartbeat, or Bun drops event streams
    idleTimeout: 120,
    // Import file size; other routes keep smaller limits in app.ts (Bun default 128 MB)
    maxRequestBodySize: maxBodyBytes(config),
    // lib/http/clientIp.ts needs the peer to decide whether to trust X-Forwarded-For
    fetch: (request, bunServer) => app.fetch(request, { peerIp: bunServer.requestIP(request)?.address, answersLate: () => bunServer.timeout(request, 0) }),
  });
  // Peers call back, so start only once listening
  ctx.communities.start();
  ctx.sources.start();
  log.info("startup", "Listening", { url: server.url.toString(), publicUrl: config.server.public_url });

  const stopDailyFill = startDailyFill(ctx);
  const stopScheduledBackups = startScheduledBackups(ctx);
  const stopGrantCleanup = startGrantCleanup(ctx);
  const stopImportCleanup = startImportCleanup(ctx);
  const stopDailyCleanup = startDailyCleanup(ctx);
  shutdown = createShutdown({
    stopJobs: () => {
      stopDailyFill();
      stopScheduledBackups();
      stopGrantCleanup();
      stopImportCleanup();
      stopDailyCleanup();
      cancelFoodRefresh(ctx);
    },
    stopWorkers: () => Promise.all([ctx.webhooks.stop(), ctx.communities.stop(), ctx.sources.stop(), ctx.imports.stop()]),
    closeStreams: () => ctx.live.hub.close(),
    stopServer: (force) => server.stop(force),
    closeDatabase: () => {
      lastStep();
      closeDatabase(ctx.db);
    },
  });
  const exitAfterShutdown = (signal: string) => {
    isStopping = true;
    log.info("startup", "Shutting down", { signal });
    void shutdown().then(() => process.exit(0));
  };
  process.on("SIGINT", () => exitAfterShutdown("SIGINT"));
  process.on("SIGTERM", () => exitAfterShutdown("SIGTERM"));
}

void main();
