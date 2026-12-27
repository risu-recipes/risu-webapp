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

/** Admin only, and the admin role is checked on every use */
export const adminScopes = ["admin:read", "admin:write"] as const satisfies readonly ApiKeyScope[];

export function isAdminScope(scope: ApiKeyScope): boolean {
  return (adminScopes as readonly ApiKeyScope[]).includes(scope);
}

export const apiKeyScopeSchema = z.enum(apiKeyScopes);

export const apiKeyNameMaxLength = 60;
export const maxApiKeysPerUser = 50;

/** Lets scanners and people tell what it is */
export const apiKeyPrefix = "risu_";

/** Keys with admin scopes must expire: a leaked one should not stay valid for good */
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

/** Never the secret, only its start so keys can be told apart */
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

/** The only time the secret is visible */
export interface CreatedApiKey {
  key: ApiKey;
  secret: string;
}

export function hasScope(scopes: readonly ApiKeyScope[], scope: ApiKeyScope): boolean {
  return scopes.includes(scope);
}
