import type { ApiKeyInput, ApiKeyScope } from "@risu/shared/apiKey";
import type { AreaAccess } from "@risu/shared/mcpAccess";
import { apiKeyNameMaxLength } from "@risu/shared/apiKey";

/**
 * A new API key starts out reading every area but share links (public URLs, so only on purpose) and the admin area,
 * and never ends; the same fields as for a connected AI.
 */
export const defaultKeyAccess: AreaAccess = {
  recipes: "read",
  meal_plan: "read",
  shopping_list: "read",
  household: "read",
  notifications: "read",
  profile: "read",
  share_links: "off",
  admin: "off",
};

/** The local date as YYYY-MM-DD, for the name of the MCP key, so several keys can be told apart */
export function keyDate(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type KeyNameError = "nameRequired" | "nameTooLong";

/** The permissions and the end are checked by their own fields; this is the name */
export function validateKeyName(name: string): KeyNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return "nameRequired";
  if (trimmed.length > apiKeyNameMaxLength) return "nameTooLong";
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
