import { maxScheduledBackups, maxUpdateBackups } from "@risu/shared/backup";
import { branding } from "@risu/shared/branding";
import { defaultMaxImportMb } from "@risu/shared/import";
import { instanceSettingsSchema } from "@risu/shared/instance";
import { logLevels } from "@risu/shared/log";
import { isTimeZone, passwordSchema } from "@risu/shared/user";
import { z } from "zod";
import { isIpOrCidr } from "../http/clientIp";
import { logFormats } from "../logging/format";

// Optional text keys use an empty string as "not set", like the config reference says
const text = z.string().default("");

const oidcProvider = z.strictObject({
  // Ends up in the callback URL
  id: z.string().regex(/^[\w-]+$/, "may only contain letters, digits, - and _"),
  name: z.string().min(1),
  discovery_url: z.url(),
  client_id: z.string().min(1),
  client_secret: z.string().min(1),
  scopes: z
    .union([z.string(), z.array(z.string())])
    .transform((value) => (typeof value === "string" ? value.split(/[\s,]+/).filter(Boolean) : value))
    .default(["openid", "email", "profile"]),
  allow_sign_up: z.boolean().default(false),
  trust_email: z.boolean().default(false),
  admin_group: text,
  icon: text,
});

export const configSchema = z.strictObject({
  server: z.strictObject({
    port: z.number().int().min(1).max(65535).default(3000),
    host: z.string().min(1).default("0.0.0.0"),
    // Better Auth takes a path in its base URL as its own base path, so /api/auth would answer 404
    public_url: z.url({ protocol: /^https?$/ }).refine((url) => new URL(url).pathname === "/", "must not contain a path (sub-paths are not supported)"),
    web_dir: text,
    trusted_proxies: z.array(z.string().refine(isIpOrCidr, "must be an IP address or a CIDR range")).default([]),
    timezone: z.string().refine(isTimeZone, "unknown time zone").default("UTC"),
    // Open live (server-sent events) connections of all users together; one user may have 20 (lib/live/hub.ts)
    max_live_connections: z.number().int().min(1).max(100_000).default(1000),
    log_level: z.enum(logLevels).default("info"),
    log_format: z.enum(logFormats).default("text"),
    // What the admin logs page can show; 0 entries keeps nothing in the database (the console still gets everything)
    log_keep_days: z.number().int().min(1).max(365).default(14),
    log_keep_entries: z.number().int().min(0).max(1_000_000).default(10_000),
  }),
  storage: z.strictObject({
    data_dir: z.string().min(1).default("/data"),
    database_file: z.string().min(1).optional(),
    images_dir: z.string().min(1).optional(),
    max_upload_mb: z.number().positive().default(10),
    // One file of an import from a file (a whole export with its pictures); only that route takes bodies this large
    max_import_mb: z.number().positive().max(100_000).default(defaultMaxImportMb),
    // What holds until an admin changes the backup settings in the app, so the limits are those of the app
    backups: z.strictObject({
      keep: z.number().int().min(0).max(maxUpdateBackups).default(5),
      scheduled: z.boolean().default(true),
      scheduled_keep: z.number().int().min(1).max(maxScheduledBackups).default(7),
    }).prefault({}),
  }).prefault({}),
  auth: z.strictObject({
    secret: z.string().min(32, "must be at least 32 characters").optional(),
    session_days: z.number().positive().default(30),
    password_login: z.boolean().default(true),
    initial_admin: z.strictObject({
      email: z.email().or(z.literal("")).default(""),
      password: passwordSchema.or(z.literal("")).default(""),
    }).prefault({}),
    rate_limit: z.strictObject({
      enabled: z.boolean().default(true),
      // Every other limit is fixed in code (lib/http/rateLimits.ts); these two depend on how the instance is used
      api_key_per_minute: z.number().int().min(1).max(10_000).default(120),
      uploads_per_10_minutes: z.number().int().min(1).max(1000).default(30),
    }).prefault({}),
    oidc: z
      .array(oidcProvider)
      .default([])
      .refine((providers) => new Set(providers.map((provider) => provider.id)).size === providers.length, "provider ids must be unique"),
  }).prefault({}),
  email: z.strictObject({
    smtp: z.strictObject({
      host: text,
      port: z.number().int().min(1).max(65535).default(587),
      security: z.enum(["starttls", "tls", "none"]).default("starttls"),
      username: text,
      password: text,
    }).prefault({}),
    from: text,
  }).prefault({}),
  defaults: z.strictObject({
    // The same rules as the admin settings; a value they refuse would be stored and then break /instance
    instance_name: instanceSettingsSchema.shape.instanceName.default(branding.name),
    language: instanceSettingsSchema.shape.defaultLanguage.default("en"),
    registration: instanceSettingsSchema.shape.registration.default("invite"),
    public_content: z.boolean().default(false),
  }).prefault({}),
  api: z.strictObject({ enabled: z.boolean().default(true), docs_enabled: z.boolean().default(true) }).prefault({}),
  mcp: z.strictObject({ enabled: z.boolean().default(true) }).prefault({}),
  recipes: z.strictObject({
    import_allow_private_targets: z.boolean().default(false),
  }).prefault({}),
  communities: z.strictObject({
    enabled: z.boolean().default(true),
    /** Plain http and addresses on the local network, for a home network and for trying it out */
    allow_insecure_targets: z.boolean().default(false),
    timeout_seconds: z.number().positive().default(10),
  }).prefault({}),
  webhooks: z.strictObject({
    enabled: z.boolean().default(true),
    allow_private_targets: z.boolean().default(false),
    timeout_seconds: z.number().positive().default(10),
  }).prefault({}),
}).superRefine((config, ctx) => {
  if (config.email.smtp.host && !config.email.from) {
    ctx.addIssue({ code: "custom", path: ["email", "from"], message: "required when email.smtp.host is set" });
  }
});
