import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import { hasScope } from "@risu/shared/apiKey";
import { CodedHttpException } from "../http/errors";

export type ScopeResource = "recipes" | "share_links" | "shopping_list" | "meal_plan" | "household" | "profile" | "notifications" | "admin";

/**
 * What a route needs from an API key: a resource (read scope for GET/HEAD, write scope otherwise), any read
 * scope (the live stream), or nothing beyond a valid key (`open`, read-only routes without private data).
 */
type Requirement = ScopeResource | "any_read" | "open";

interface Rule {
  prefix: string;
  /** Only paths that match this as well, e.g. one action below an id */
  pattern?: RegExp;
  /** Only these methods; other methods fall through to the next rule */
  methods?: readonly string[];
  requirement: Requirement;
  /** Only the path itself, not what lies below it */
  exact?: boolean;
  /** Writes are never allowed for keys, whatever scopes they have */
  readOnly?: boolean;
  /** Carved out of a wider rule below it: keys are refused here (the rules are matched in order) */
  closed?: boolean;
  /** A scope needed on top of the requirement */
  alsoNeeds?: ApiKeyScope;
  /** Changes nothing even though it is a POST (a preview), so the read scope is enough */
  asRead?: boolean;
}

/**
 * The one list of what API keys may reach under /api/v1. Everything else (sign-in, password and two-factor,
 * account deletion, the data export, setup, webhooks and the key management itself) is session-only: a key is
 * refused there whatever its scopes. A new route group is therefore closed to keys until it is added here.
 * Secrets that grant access on their own (the calendar feed, password reset links) are never handed to a key,
 * and neither are steps that cannot be undone (deleting a user, backup files) or that hand out the instance (role
 * changes, sign-up invites), and neither is the log download. Share links are such a secret too,
 * so they have scopes of their own that `recipes:*` does not include.
 */
const rules: Rule[] = [
  // The feed link is a secret that grants read access to the plan without a login, so a key must not mint or read it
  { prefix: "/api/v1/meal-plan/calendar-feed", requirement: "meal_plan", closed: true },
  // A share link is a secret that grants read access without a login, so it needs its own scope
  { prefix: "/api/v1/recipes", pattern: /^\/api\/v1\/recipes\/[^/]+\/share-links(\/.*)?$/, requirement: "share_links" },
  { prefix: "/api/v1/recipes", requirement: "recipes" },
  { prefix: "/api/v1/saved", requirement: "recipes" },
  { prefix: "/api/v1/cooked", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/cook", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/library", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/collections", requirement: "recipes" },
  { prefix: "/api/v1/discover", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/images", requirement: "recipes", readOnly: true },
  // Serves choosing your own username, so it goes with the profile rather than with public profiles
  { prefix: "/api/v1/users/username-available", requirement: "profile", readOnly: true, exact: true },
  { prefix: "/api/v1/users", requirement: "recipes", readOnly: true },
  // Categories and labels are managed by admins under /admin; here they are only read
  { prefix: "/api/v1/categories", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/labels", requirement: "recipes", readOnly: true },
  // The names list the editor links ingredients with; foods are changed by admins under /admin
  { prefix: "/api/v1/foods", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/shopping-list", requirement: "shopping_list" },
  // The pantry basics go with the shopping list: both belong to the household
  { prefix: "/api/v1/staples", requirement: "shopping_list" },
  // Writes the shopping list from what the plan holds, so it needs both
  { prefix: "/api/v1/meal-plan/shopping-list", requirement: "shopping_list", alsoNeeds: "meal_plan:read" },
  // Lists recipes, up to all the plan may pick, so reading the plan alone is not enough
  { prefix: "/api/v1/meal-plan/matches", requirement: "meal_plan", readOnly: true, alsoNeeds: "recipes:read" },
  { prefix: "/api/v1/meal-plan/rules/preview", requirement: "meal_plan", exact: true, asRead: true },
  { prefix: "/api/v1/meal-plan", requirement: "meal_plan" },
  // Your own household; joining by an invite link stays in the browser
  { prefix: "/api/v1/household/invites/lookup", requirement: "household", closed: true },
  { prefix: "/api/v1/household/invites/accept", requirement: "household", closed: true },
  { prefix: "/api/v1/household", requirement: "household" },
  { prefix: "/api/v1/notifications", requirement: "notifications" },
  { prefix: "/api/v1/me/share-links", requirement: "share_links", readOnly: true },
  { prefix: "/api/v1/me/preferences", requirement: "profile" },
  { prefix: "/api/v1/me/profile", requirement: "profile" },
  { prefix: "/api/v1/me/nutrition-profile", requirement: "profile" },
  { prefix: "/api/v1/me/avatar", requirement: "profile" },
  // Reporting a recipe or collection is part of using recipes
  { prefix: "/api/v1/reports", requirement: "recipes" },
  // The admin area also checks the admin role on every request
  // A key that could make admins or mint sign-up links could register its own admin account and take over the instance
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/role\/?$/, requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/invites", methods: ["POST"], requirement: "admin", exact: true, closed: true },
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/reset-link\/?$/, requirement: "admin", closed: true },
  // A confirmed email lets an OIDC login link to the account, so it opens the account like a reset link does
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/verify-email\/?$/, requirement: "admin", closed: true },
  // Without the second factor a stolen password is enough, so a key cannot take it away
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/turn-off-two-factor\/?$/, requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/?$/, methods: ["DELETE"], requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/backups", requirement: "admin", exact: true },
  { prefix: "/api/v1/admin/backups", requirement: "admin", closed: true },
  // The whole log in one file (sign-ins with addresses, every admin action) stays in the browser like backup files
  { prefix: "/api/v1/admin/logs/download", requirement: "admin", exact: true, closed: true },
  { prefix: "/api/v1/admin", requirement: "admin" },
  // Public pages (share links, calendar feeds) answer without any login; the key adds nothing
  { prefix: "/api/v1/shared", requirement: "open", readOnly: true },
  { prefix: "/api/v1/calendar", requirement: "open", readOnly: true },
  // Each MCP tool checks its own scope, so the endpoint itself only needs a valid key
  { prefix: "/api/v1/mcp", requirement: "open", exact: true },
  { prefix: "/api/v1/live", requirement: "any_read", readOnly: true },
  { prefix: "/api/v1/openapi.json", requirement: "open", readOnly: true, exact: true },
  { prefix: "/api/v1/health", requirement: "open", readOnly: true },
  { prefix: "/api/v1/instance", requirement: "open", readOnly: true },
  { prefix: "/api/v1/me", requirement: "profile", readOnly: true, exact: true },
];

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function ruleFor(method: string, path: string): Rule | undefined {
  return rules.find((rule) => {
    const prefixMatches = rule.exact ? path === rule.prefix || path === `${rule.prefix}/` : path === rule.prefix || path.startsWith(`${rule.prefix}/`);
    return prefixMatches && (!rule.pattern || rule.pattern.test(path)) && (!rule.methods || rule.methods.includes(method));
  });
}

function insufficientScope(scope: string) {
  return new CodedHttpException(403, "insufficient_scope", `This API key needs the ${scope} scope`);
}

export type KeyAccess = { allowed: false } | { allowed: true; scope: ApiKeyScope | "any_read" | "open" };

/** What a key needs for a request, read from the same table the gate uses (for the API documentation) */
export function keyAccessFor(method: string, path: string): KeyAccess {
  const rule = ruleFor(method, path);
  const isRead = readMethods.has(method) || rule?.asRead === true;
  if (!rule || rule.closed || (rule.readOnly && !isRead)) {
    return { allowed: false };
  }
  if (rule.requirement === "any_read" || rule.requirement === "open") {
    return { allowed: true, scope: rule.requirement };
  }
  return { allowed: true, scope: `${rule.requirement}:${isRead ? "read" : "write"}` };
}

/**
 * Scope check for API keys; sessions (and so people using the web app) have every scope. Mount it on a
 * route group to require a resource, e.g. `app.use(requireScope("recipes"))`.
 */
export function requireScope(requirement: Requirement, asRead = false): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const key = c.get("apiKey");
    if (key && requirement !== "open") {
      if (requirement === "any_read") {
        if (!key.scopes.some((scope) => scope.endsWith(":read"))) {
          throw insufficientScope("a read");
        }
      } else {
        const action = asRead || readMethods.has(c.req.method) ? "read" : "write";
        const scope: ApiKeyScope = `${requirement}:${action}`;
        if (!hasScope(key.scopes, scope)) {
          throw insufficientScope(scope);
        }
      }
    }
    await next();
  };
}

/** Default-deny gate for key requests, in front of every /api/v1 route */
export const apiKeyAccess: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("apiKey")) {
    return next();
  }
  const rule = ruleFor(c.req.method, c.req.path);
  if (!rule || rule.closed || (rule.readOnly && !readMethods.has(c.req.method))) {
    throw new CodedHttpException(403, "forbidden", "API keys cannot use this route");
  }
  if (rule.alsoNeeds && !hasScope(c.get("apiKey")!.scopes, rule.alsoNeeds)) {
    throw insufficientScope(rule.alsoNeeds);
  }
  return requireScope(rule.requirement, rule.asRead)(c, next);
};
