import { z } from "zod";
import { atLeastOneField } from "./schemaParts";
import { locales, maxDisplayNameLength, passwordSchema } from "./user";
import { usernameSchema } from "./username";

export const registrationModes = ["open", "invite", "closed"] as const;
export type RegistrationMode = (typeof registrationModes)[number];

export const maxInstanceNameLength = 60;

/** The settings an admin changes at runtime (config only provides the first values) */
export const instanceSettingsSchema = z.strictObject({
  instanceName: z.string().trim().min(1).max(maxInstanceNameLength),
  /** One of the app's languages: anything else would silently give English mails and defaults */
  defaultLanguage: z.string().trim().refine((value) => (locales as readonly string[]).includes(value), `Use one of ${locales.join(", ")}`),
  registration: z.enum(registrationModes),
  publicContent: z.boolean(),
});

export type InstanceSettings = z.infer<typeof instanceSettingsSchema>;

/** PATCH body: any subset, at least one field */
export const instanceSettingsPatchSchema = instanceSettingsSchema
  .partial()
  .refine(...atLeastOneField);

/** Body of `POST /api/v1/setup`: the first account, an admin */
export const setupSchema = z.strictObject({
  email: z.email().max(254),
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(maxDisplayNameLength).optional(),
  username: usernameSchema.optional().describe("Made from the name when left out"),
});

/** What `GET /api/v1/instance` tells every visitor */
export interface PublicInstance extends InstanceSettings {
  needsSetup: boolean;
  passwordLogin: boolean;
  /** SMTP is set up: password reset and invite mails get sent */
  emailEnabled: boolean;
  /** `api.enabled`: personal API keys work */
  apiEnabled: boolean;
  /** `mcp.enabled`: the MCP endpoint is mounted (it also needs API keys) */
  mcpEnabled: boolean;
  /** `webhooks.enabled` */
  webhooksEnabled: boolean;
  /** `communities.enabled`: recipes of other servers, and the admin page for it */
  communitiesEnabled: boolean;
  /** `server.public_url` without a trailing slash: the address AI apps are given, which OAuth checks against */
  publicUrl: string;
  oidcProviders: { id: string; name: string; icon: string }[];
  /** The release the server runs (`RISU_VERSION`, else the package version); the footer shows it */
  version: string;
  /** Which build of the web app the server has; an open app compares it with the live channel's, to notice an update */
  build: string;
}

/** What the admin settings page shows about SMTP; never the credentials */
export interface SmtpStatus {
  enabled: boolean;
  host: string;
  from: string;
}

/** `GET` and `PATCH /api/v1/admin/settings` */
export interface AdminSettings extends InstanceSettings {
  smtp: SmtpStatus;
}
