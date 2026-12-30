import { branding } from "@risu/shared/branding";

export type KeyKind = "string" | "number" | "boolean" | "list";

export interface ConfigKey {
  /** e.g. server.public_url */
  path: string;
  kind: KeyKind;
  /** Defaults to prefix + path in capitals */
  env: string;
  /** The prefixed name of a key that is usually set with a standard variable (TZ); it wins over that one */
  ruleEnv?: string;
}

const definitions: Array<[path: string, kind: KeyKind, env?: string]> = [
  ["server.port", "number"],
  ["server.host", "string"],
  ["server.public_url", "string"],
  ["server.web_dir", "string"],
  ["server.trusted_proxies", "list"],
  ["server.timezone", "string", "TZ"],
  ["server.max_live_connections", "number"],
  ["server.log_level", "string"],
  ["server.log_format", "string"],
  ["server.log_keep_days", "number"],
  ["server.log_keep_entries", "number"],
  ["storage.data_dir", "string"],
  ["storage.database_file", "string"],
  ["storage.images_dir", "string"],
  ["storage.max_upload_mb", "number"],
  ["storage.max_import_mb", "number"],
  ["storage.backups.keep", "number"],
  ["storage.backups.scheduled", "boolean"],
  ["storage.backups.scheduled_keep", "number"],
  ["auth.secret", "string"],
  ["auth.session_days", "number"],
  ["auth.password_login", "boolean"],
  ["auth.initial_admin.email", "string"],
  ["auth.initial_admin.password", "string"],
  ["auth.rate_limit.enabled", "boolean"],
  ["auth.rate_limit.api_key_per_minute", "number"],
  ["auth.rate_limit.uploads_per_10_minutes", "number"],
  ["email.smtp.host", "string"],
  ["email.smtp.port", "number"],
  ["email.smtp.security", "string"],
  ["email.smtp.username", "string"],
  ["email.smtp.password", "string"],
  ["email.from", "string"],
  ["defaults.instance_name", "string"],
  ["defaults.language", "string"],
  ["defaults.registration", "string"],
  ["defaults.public_content", "boolean"],
  ["demo.enabled", "boolean"],
  ["demo.email", "string"],
  ["demo.password", "string"],
  ["api.enabled", "boolean"],
  ["api.docs_enabled", "boolean"],
  ["mcp.enabled", "boolean"],
  ["recipes.import_allow_private_targets", "boolean"],
  ["communities.enabled", "boolean"],
  ["communities.allow_insecure_targets", "boolean"],
  ["communities.timeout_seconds", "number"],
  ["sources.allow_insecure_targets", "boolean"],
  ["sources.timeout_seconds", "number"],
  ["webhooks.enabled", "boolean"],
  ["webhooks.allow_private_targets", "boolean"],
  ["webhooks.timeout_seconds", "number"],
];

export function envName(path: string): string {
  return branding.envPrefix + path.replaceAll(".", "_").toUpperCase();
}

export const configKeys: ConfigKey[] = definitions.map(([path, kind, env]) => ({
  path,
  kind,
  env: env ?? envName(path),
  ...(env ? { ruleEnv: envName(path) } : {}),
}));

/** RISU_AUTH_OIDC_<index>_<FIELD> */
export const oidcFields: Array<{ field: string; kind: KeyKind }> = [
  { field: "id", kind: "string" },
  { field: "name", kind: "string" },
  { field: "discovery_url", kind: "string" },
  { field: "client_id", kind: "string" },
  { field: "client_secret", kind: "string" },
  { field: "scopes", kind: "list" },
  { field: "allow_sign_up", kind: "boolean" },
  { field: "trust_email", kind: "boolean" },
  { field: "admin_group", kind: "string" },
  { field: "icon", kind: "string" },
];
