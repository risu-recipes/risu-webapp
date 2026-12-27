import type { ApiKeyScope } from "./apiKey";
import { z } from "zod";
import { apiKeyScopeSchema, isAdminScope } from "./apiKey";
import { daysFrom } from "./calendarDate";

/** Each area maps to the read/write API key scopes of the same name */
export const accessAreas = ["recipes", "meal_plan", "shopping_list", "household", "notifications", "profile", "share_links"] as const;
export type UserAccessArea = (typeof accessAreas)[number];
/** Admin only */
export type AccessArea = UserAccessArea | "admin";

/** `write` includes read */
export const accessLevels = ["off", "read", "write"] as const;
export type AccessLevel = (typeof accessLevels)[number];

export type AreaAccess = Record<AccessArea, AccessLevel>;

/** Just enough to cook and plan */
export const defaultAreaAccess: AreaAccess = {
  recipes: "write",
  meal_plan: "write",
  shopping_list: "write",
  household: "read",
  notifications: "read",
  profile: "read",
  share_links: "off",
  admin: "off",
};

export function scopesOfAccess(access: AreaAccess): ApiKeyScope[] {
  return (Object.entries(access) as [AccessArea, AccessLevel][]).flatMap(([area, level]): ApiKeyScope[] =>
    level === "off" ? [] : level === "read" ? [`${area}:read`] : [`${area}:read`, `${area}:write`]
  );
}

/** Inverse; write without read scope (possible on API keys) counts as write */
export function accessOfScopes(scopes: readonly ApiKeyScope[]): AreaAccess {
  const levelOf = (area: AccessArea): AccessLevel => (scopes.includes(`${area}:write`) ? "write" : scopes.includes(`${area}:read`) ? "read" : "off");
  return Object.fromEntries([...accessAreas, "admin"].map((area) => [area, levelOf(area as AccessArea)])) as AreaAccess;
}

/** Days; 0 = until disconnected */
export const accessDurations = [30, 90, 365, 0] as const;
export type AccessDays = (typeof accessDurations)[number];
export const defaultAccessDays: AccessDays = 365;

/** Null for never */
export function accessEndsAt(days: AccessDays, now: Date = new Date()): Date | null {
  return days === 0 ? null : daysFrom(now, days);
}

const scopesSchema = z
  .array(apiKeyScopeSchema)
  .min(1)
  .transform((scopes) => [...new Set(scopes)]);
const daysSchema = z.literal(accessDurations);

// As for API keys: admin scopes must expire
const adminNeedsEnd = (input: { scopes: ApiKeyScope[]; days?: AccessDays }) => input.days !== 0 || !input.scopes.some(isAdminScope);
const adminNeedsEndIssue = { path: ["days"], message: "Access with admin scopes needs an end" };

export const consentInputSchema = z.object({ scopes: scopesSchema, days: daysSchema }).refine(adminNeedsEnd, adminNeedsEndIssue);
export type ConsentInput = z.output<typeof consentInputSchema>;

/** `PATCH /api/v1/oauth/grants/:id`; no `days` keeps the end */
export const grantUpdateSchema = z.object({ scopes: scopesSchema, days: daysSchema.optional() });
export type GrantUpdate = z.output<typeof grantUpdateSchema>;

export interface ConnectRequest {
  /** Self-declared at registration */
  clientName: string;
  /** Where allow or cancel leads back */
  redirectHost: string;
}

export interface ConsentResult {
  redirectTo: string;
  /** A host or the app's own scheme */
  redirectHost: string;
  clientName: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
}

/** Back to the app with `error=access_denied` */
export interface DenyResult {
  redirectTo: string;
}

export interface ConnectedApp {
  id: string;
  clientName: string;
  /** Tells apart apps with the same name */
  redirectHost: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

/** `/connect/error?reason=` */
export const connectErrorReasons = ["expired", "mcp_disabled", "invalid_client", "invalid_redirect", "invalid_resource", "invalid_request"] as const;
export type ConnectErrorReason = (typeof connectErrorReasons)[number];
