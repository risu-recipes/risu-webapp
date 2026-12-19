import type { ApiKeyScope } from "./apiKey";
import { z } from "zod";
import { apiKeyScopeSchema, isAdminScope } from "./apiKey";

/**
 * What an AI connection may do, area by area, as the consent screen and the MCP page ask it. Each area maps to the
 * read and write scope of the API key resource of the same name, so a connection ends up with plain API key scopes.
 */
export const accessAreas = ["recipes", "meal_plan", "shopping_list", "household", "notifications", "profile", "share_links"] as const;
export type UserAccessArea = (typeof accessAreas)[number];
/** The admin area only admins can give, listed apart from the others */
export type AccessArea = UserAccessArea | "admin";

/** `write` means read and write: writing without reading is of no use to an assistant */
export const accessLevels = ["off", "read", "write"] as const;
export type AccessLevel = (typeof accessLevels)[number];

export type AreaAccess = Record<AccessArea, AccessLevel>;

/** What a new connection starts with: what an assistant needs to cook and plan, little else */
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

/** The other way round; a write scope without its read scope (possible on API keys) still counts as write */
export function accessOfScopes(scopes: readonly ApiKeyScope[]): AreaAccess {
  const levelOf = (area: AccessArea): AccessLevel => (scopes.includes(`${area}:write`) ? "write" : scopes.includes(`${area}:read`) ? "read" : "off");
  return Object.fromEntries([...accessAreas, "admin"].map((area) => [area, levelOf(area as AccessArea)])) as AreaAccess;
}

/** How long a connection lasts, in days; 0 is until it is disconnected */
export const accessDurations = [30, 90, 365, 0] as const;
export type AccessDays = (typeof accessDurations)[number];
export const defaultAccessDays: AccessDays = 365;

const dayMs = 24 * 60 * 60 * 1000;

/** When access chosen now for `days` ends; null for never */
export function accessEndsAt(days: AccessDays, now: Date = new Date()): Date | null {
  return days === 0 ? null : new Date(now.getTime() + days * dayMs);
}

const scopesSchema = z
  .array(apiKeyScopeSchema)
  .min(1)
  .transform((scopes) => [...new Set(scopes)]);
const daysSchema = z.literal(accessDurations);

// The same rule as for API keys: access with admin scopes must not stay valid for good
const adminNeedsEnd = (input: { scopes: ApiKeyScope[]; days?: AccessDays }) => input.days !== 0 || !input.scopes.some(isAdminScope);
const adminNeedsEndIssue = { path: ["days"], message: "Access with admin scopes needs an end" };

/** Body of `POST /api/v1/oauth/requests/:id/consent`: what the person allowed and for how long */
export const consentInputSchema = z.object({ scopes: scopesSchema, days: daysSchema }).refine(adminNeedsEnd, adminNeedsEndIssue);
export type ConsentInput = z.output<typeof consentInputSchema>;

/** Body of `PATCH /api/v1/oauth/grants/:id`; without `days` the end stays as it is */
export const grantUpdateSchema = z.object({ scopes: scopesSchema, days: daysSchema.optional() });
export type GrantUpdate = z.output<typeof grantUpdateSchema>;

/** Answer of `GET /api/v1/oauth/requests/:id`: what the login and consent pages show about the app that asks */
export interface ConnectRequest {
  /** The name the app gave itself when it registered */
  clientName: string;
  /** Where the person goes back to after allowing or cancelling */
  redirectHost: string;
}

/** Answer of the consent: where the browser goes next, and what was allowed for the summary */
export interface ConsentResult {
  redirectTo: string;
  /** Where the browser goes back to: a host, or the app's own scheme */
  redirectHost: string;
  clientName: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
}

/** Answer of the cancel: back to the app with `error=access_denied` */
export interface DenyResult {
  redirectTo: string;
}

/** One connected AI in Settings > Connect an AI */
export interface ConnectedApp {
  id: string;
  clientName: string;
  /** Where the app gets its codes, telling apart apps with the same name */
  redirectHost: string;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

/** Why the "can't connect" page shows (`/connect/error?reason=`) */
export const connectErrorReasons = ["expired", "mcp_disabled", "invalid_client", "invalid_redirect", "invalid_resource", "invalid_request"] as const;
export type ConnectErrorReason = (typeof connectErrorReasons)[number];
