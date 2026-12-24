import type { ApiKeyInput, ApiKeyScope } from "@risu/shared/apiKey";
import type { AreaAccess } from "@risu/shared/mcpAccess";
import { apiKeyNameMaxLength } from "@risu/shared/apiKey";
import { daysFrom } from "@risu/shared/calendarDate";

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

export type KeyNameError = "nameRequired" | "nameTooLong";

/** The permissions and the end are checked by their own fields; this is the name */
export function validateKeyName(name: string): KeyNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return "nameRequired";
  if (trimmed.length > apiKeyNameMaxLength) return "nameTooLong";
  return null;
}

export function apiKeyBody(name: string, scopes: ApiKeyScope[], days: number, now: Date = new Date()): ApiKeyInput {
  return {
    name: name.trim(),
    scopes,
    expiresAt: days > 0 ? daysFrom(now, days).toISOString() : null,
  };
}
