import type { ApiKeyInput, ApiKeyScope } from "@risu/shared/apiKey";
import { apiKeyNameMaxLength, apiKeyScopes, isAdminScope } from "@risu/shared/apiKey";

/** What a key can be used for, in the order the form lists it; each has a read and a write scope */
export const apiKeyResources = ["recipes", "share_links", "shopping_list", "meal_plan", "household", "profile", "notifications", "admin"] as const;
export type ApiKeyResource = (typeof apiKeyResources)[number];

/** The resources a person can give a key: the admin area only for admins */
export const keyResourcesFor = (isAdmin: boolean): ApiKeyResource[] => apiKeyResources.filter((resource) => isAdmin || resource !== "admin");

export const scopeOf = (resource: ApiKeyResource, access: "read" | "write"): ApiKeyScope => `${resource}:${access}`;

/** Key of a scope in `integrations:apiKeys.scope`; a colon cannot be part of a key */
export const scopeKey = (scope: ApiKeyScope) => scope.replace(":", "_") as ReplaceColon<ApiKeyScope>;
type ReplaceColon<S extends string> = S extends `${infer A}:${infer B}` ? `${A}_${B}` : S;

/** Lifetimes to pick from, in days; 0 is a key that never expires */
export const apiKeyExpiryDays = [0, 30, 90, 365] as const;

export const DEFAULT_KEY_DAYS = 0;

/** Share links are public URLs, so a key only gets them when someone ticks them on purpose */
const isShareLinkScope = (scope: ApiKeyScope) => scope.startsWith("share_links:");

/** A new key starts out with read access to everything but the admin area and share links, and no write access */
export const defaultKeyScopes: ApiKeyScope[] = keyResourcesFor(false)
  .map((resource) => scopeOf(resource, "read"))
  .filter((scope) => !isShareLinkScope(scope));

/**
 * What the key made on the MCP page gets: every tool but the admin ones. Admins who want those add the admin scopes on
 * the API keys page, so a pasted config snippet never carries them.
 */
export const mcpKeyScopes: ApiKeyScope[] = apiKeyScopes.filter((scope) => !isAdminScope(scope) && !isShareLinkScope(scope));

/** The key made on the MCP page expires after a year */
export const MCP_KEY_DAYS = 365;

/** The local date as YYYY-MM-DD, for the name of the MCP key, so several keys can be told apart */
export function keyDate(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type KeyFormError = "nameRequired" | "nameTooLong" | "scopesRequired" | "expiryRequired";

/** `days` is the lifetime picked, 0 for never; keys with admin scopes must expire (the API refuses them otherwise) */
export function validateKeyForm(name: string, scopes: readonly ApiKeyScope[], days: number): KeyFormError | null {
  const trimmed = name.trim();
  if (!trimmed) return "nameRequired";
  if (trimmed.length > apiKeyNameMaxLength) return "nameTooLong";
  if (scopes.length === 0) return "scopesRequired";
  if (days === 0 && scopes.some(isAdminScope)) return "expiryRequired";
  return null;
}

const dayMs = 24 * 60 * 60 * 1000;

export function apiKeyBody(name: string, scopes: ApiKeyScope[], days: number, now: Date = new Date()): ApiKeyInput {
  return {
    name: name.trim(),
    scopes,
    expiresAt: days > 0 ? new Date(now.getTime() + days * dayMs).toISOString() : null,
  };
}
