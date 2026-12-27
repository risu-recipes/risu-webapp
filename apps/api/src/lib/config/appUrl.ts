import type { Config } from "./loadConfig";

type ServerConfig = { server: Pick<Config["server"], "public_url"> };

/** No trailing slash (`public_url` has no path) */
export function appOrigin(config: ServerConfig): string {
  return new URL(config.server.public_url).origin;
}

/** `path` starts with a slash */
export function appUrl(config: ServerConfig, path: string): string {
  return `${appOrigin(config)}${path}`;
}
