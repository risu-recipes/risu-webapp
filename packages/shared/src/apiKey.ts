import { z } from "zod";

export const apiKeyScopes = [
  "recipes:read",
  "recipes:write",
  "share_links:read",
  "share_links:write",
  "shopping_list:read",
  "shopping_list:write",
  "meal_plan:read",
  "meal_plan:write",
  "household:read",
  "household:write",
  "profile:read",
  "profile:write",
  "notifications:read",
  "notifications:write",
  "admin:read",
  "admin:write",
] as const;

export type ApiKeyScope = (typeof apiKeyScopes)[number];

/** Scopes only admins can put on a key; they also need the admin role whenever the key is used */
export const adminScopes = ["admin:read", "admin:write"] as const satisfies readonly ApiKeyScope[];

export function isAdminScope(scope: ApiKeyScope): boolean {
  return (adminScopes as readonly ApiKeyScope[]).includes(scope);
}

export const apiKeyScopeSchema = z.enum(apiKeyScopes);

export const apiKeyNameMaxLength = 60;
/** Keys a user may have at once, like the caps on webhooks and collections */
export const maxApiKeysPerUser = 50;

/** Every key starts with this, so scanners and people can tell what it is */
export const apiKeyPrefix = "risu_";

/**
 * Body of `POST /api/v1/api-keys`; `expiresAt` must lie in the future. It is optional, except on keys with admin
 * scopes: a leaked admin key should not stay valid for good.
 */
export const apiKeyInputSchema = z
  .object({
    name: z.string().trim().min(1).max(apiKeyNameMaxLength),
    scopes: z
      .array(apiKeyScopeSchema)
      .min(1)
      .transform((scopes) => [...new Set(scopes)]),
    expiresAt: z.iso
      .datetime()
      .nullish()
      .refine((value) => !value || new Date(value).getTime() > Date.now(), "The expiry must be in the future"),
  })
  .refine((input) => Boolean(input.expiresAt) || !input.scopes.some(isAdminScope), { path: ["expiresAt"], message: "Keys with admin scopes need an expiry" });

export type ApiKeyInput = z.output<typeof apiKeyInputSchema>;

/** What the list shows: never the secret, only the start of it so keys can be told apart */
export interface ApiKey {
  id: string;
  name: string;
  /** e.g. `risu_4f2a9c1d` */
  prefix: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

/** Answer of `POST /api/v1/api-keys`: the only time the secret is ever visible */
export interface CreatedApiKey {
  key: ApiKey;
  secret: string;
}

export function hasScope(scopes: readonly ApiKeyScope[], scope: ApiKeyScope): boolean {
  return scopes.includes(scope);
}
