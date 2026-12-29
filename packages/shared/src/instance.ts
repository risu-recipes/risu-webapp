import { z } from "zod";
import { atLeastOneField } from "./schemaParts";
import { locales, maxDisplayNameLength, passwordSchema } from "./user";
import { usernameSchema } from "./username";

export const registrationModes = ["open", "invite", "closed"] as const;
export type RegistrationMode = (typeof registrationModes)[number];

export const maxInstanceNameLength = 60;

/** Changed at runtime; config only gives initial values */
export const instanceSettingsSchema = z.strictObject({
  instanceName: z.string().trim().min(1).max(maxInstanceNameLength),
  /** Other values would silently give English mails and defaults */
  defaultLanguage: z.string().trim().refine((value) => (locales as readonly string[]).includes(value), `Use one of ${locales.join(", ")}`),
  registration: z.enum(registrationModes),
  publicContent: z.boolean(),
});

export type InstanceSettings = z.infer<typeof instanceSettingsSchema>;

/** Any subset, at least one field */
export const instanceSettingsPatchSchema = instanceSettingsSchema
  .partial()
  .refine(...atLeastOneField);

/** `POST /api/v1/setup`: the first account, an admin */
export const setupSchema = z.strictObject({
  email: z.email().max(254),
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(maxDisplayNameLength).optional(),
  username: usernameSchema.optional().describe("Made from the name when left out"),
});

export interface PublicInstance extends InstanceSettings {
  needsSetup: boolean;
  passwordLogin: boolean;
  /** SMTP set up: reset and invite mails are sent */
  emailEnabled: boolean;
  /** `api.enabled` */
  apiEnabled: boolean;
  /** `mcp.enabled` (also needs API keys) */
  mcpEnabled: boolean;
  /** `webhooks.enabled` */
  webhooksEnabled: boolean;
  /** `communities.enabled` */
  communitiesEnabled: boolean;
  /** `server.public_url` without trailing slash; OAuth checks against it */
  publicUrl: string;
  oidcProviders: { id: string; name: string; icon: string }[];
  /** `RISU_VERSION`, else package version */
  version: string;
  /** The web build the server has; an open app compares it to notice an update */
  build: string;
  /** The login of a public demo, so public on purpose; null unless `demo.enabled` */
  demo: { email: string; password: string } | null;
}

/** SMTP status for admin settings; never credentials */
export interface SmtpStatus {
  enabled: boolean;
  host: string;
  from: string;
}

export interface AdminSettings extends InstanceSettings {
  smtp: SmtpStatus;
}
