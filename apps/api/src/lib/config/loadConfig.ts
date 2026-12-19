import type { Env } from "./sources";
import { join } from "node:path";
import process from "node:process";
import { branding } from "@risu/shared/branding";
import { isTimeZone } from "@risu/shared/user";
import { consoleLogger } from "../logging/logger";
import { configKeys, envName } from "./keys";
import { configSchema } from "./schema";
import { loadOrCreateSecret } from "./secret";
import { applyEnv, ConfigError, readConfigFile } from "./sources";

export type Config = ReturnType<typeof finalize>;

type Frozen<T> = T extends object ? { readonly [K in keyof T]: Frozen<T[K]> } : T;

function deepFreeze<T>(value: T): Frozen<T> {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value as Frozen<T>;
}

function describePath(path: PropertyKey[]): string {
  const dotted = path.map(String).join(".");
  const key = configKeys.find((candidate) => candidate.path === dotted);
  return key ? `${dotted} (${key.env})` : dotted;
}

function finalize(parsed: ReturnType<typeof configSchema.parse>, secret: string) {
  const { data_dir } = parsed.storage;
  return {
    ...parsed,
    storage: {
      ...parsed.storage,
      database_file: parsed.storage.database_file ?? join(data_dir, "risu.db"),
      images_dir: parsed.storage.images_dir ?? join(data_dir, "images"),
    },
    auth: { ...parsed.auth, secret },
  };
}

/**
 * TZ is the container's own setting and may be a POSIX rule (UTC0, CET-1CEST) that the C library reads but Intl
 * does not, so only an IANA name such as Europe/Berlin becomes server.timezone.
 */
function withoutPosixTimeZone(env: Env, warn: (message: string) => void): Env {
  const tz = env.TZ;
  if (!tz || (!/^[+-]/.test(tz) && isTimeZone(tz))) {
    return env;
  }
  warn(`TZ="${tz}" is not an IANA time zone name such as Europe/Berlin, so it is not used as the server time zone (server.timezone)`);
  return { ...env, TZ: undefined };
}

/**
 * Builds the configuration: defaults, then the YAML file, then RISU_* variables,
 * then their *_FILE variants. Throws a ConfigError naming every bad key.
 */
export function loadConfig(givenEnv: Env = process.env, warn: (message: string) => void = (message) => consoleLogger.warn("config", message)): Readonly<Frozen<Config>> {
  const parsed = parseConfig(givenEnv, warn);
  const secret = parsed.auth.secret ?? secretFrom(parsed.storage.data_dir);
  return deepFreeze(finalize(parsed, secret));
}

/**
 * The `server` section alone, for the container's health check. Unlike loadConfig it writes nothing: a missing auth
 * secret is the server's to create, and one made here could differ from the one a server starting at the same moment holds.
 */
export function loadServerConfig(givenEnv: Env = process.env, warn: (message: string) => void = () => {}): Readonly<Frozen<Config["server"]>> {
  return deepFreeze(parseConfig(givenEnv, warn).server);
}

function parseConfig(givenEnv: Env, warn: (message: string) => void) {
  const env = withoutPosixTimeZone(givenEnv, warn);
  const prefix = branding.envPrefix;
  const explicitFile = env[`${prefix}CONFIG_FILE`];
  const dataDir = env[envName("storage.data_dir")] || "/data";
  const fileValues = readConfigFile(explicitFile || join(dataDir, "config.yaml"), Boolean(explicitFile));

  const { merged, problems } = applyEnv(fileValues, env, prefix);
  // server has a required key, so the section must exist for the error to name public_url
  merged.server ??= {};
  const result = configSchema.safeParse(merged);
  if (!result.success) {
    problems.push(...result.error.issues.map((issue) => `${describePath(issue.path)}: ${issue.message}`));
  }
  if (problems.length > 0 || !result.success) {
    throw new ConfigError(problems);
  }

  return result.data;
}

function secretFrom(dataDir: string): string {
  try {
    return loadOrCreateSecret(dataDir);
  } catch (error) {
    throw new ConfigError([
      `storage.data_dir: cannot read or write the auth secret in ${dataDir} (${(error as Error).message}). The folder must be writable by the server (uid 1000 in the Docker image).`,
    ]);
  }
}
