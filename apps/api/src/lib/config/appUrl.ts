import type { Config } from "./loadConfig";

type ServerConfig = { server: Pick<Config["server"], "public_url"> };

/** Where the app is reached, without a slash at the end (`public_url` has no path, see the config schema) */
export function appOrigin(config: ServerConfig): string {
  return new URL(config.server.public_url).origin;
}

/** A link to a page or route of the app, for mails, invites and feeds; `path` starts with a slash */
export function appUrl(config: ServerConfig, path: string): string {
  return `${appOrigin(config)}${path}`;
}
