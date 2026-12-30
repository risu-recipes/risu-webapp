import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import { hasScope } from "@risu/shared/apiKey";
import { CodedHttpException } from "../http/errors";

export type ScopeResource = "recipes" | "share_links" | "shopping_list" | "meal_plan" | "household" | "profile" | "notifications" | "admin";

/** Resource: read scope for GET/HEAD, else write. `any_read`: any read scope. `open`: any valid key */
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
  /** Keys may never write */
  readOnly?: boolean;
  /** Refuses keys inside a wider rule below (rules match in order) */
  closed?: boolean;
  /** Scopes needed on top of the requirement, for a route that reaches into other areas */
  alsoNeeds?: readonly ApiKeyScope[];
  /** A POST that changes nothing (preview): read scope is enough */
  asRead?: boolean;
}

/**
 * All that API keys may reach under /api/v1; anything else is session-only, so new route groups are closed until
 * added. Secrets that grant access, irreversible or takeover actions and log download are never for keys. Share links
 * have own scopes outside `recipes:*`
 */
const rules: Rule[] = [
  // The feed link grants login-free read access, so keys must not make or read it
  { prefix: "/api/v1/meal-plan/calendar-feed", requirement: "meal_plan", closed: true },
  // A share link grants login-free access, so it needs its own scope
  { prefix: "/api/v1/recipes", pattern: /^\/api\/v1\/recipes\/[^/]+\/share-links(\/.*)?$/, requirement: "share_links" },
  { prefix: "/api/v1/recipes/batch/read", requirement: "recipes", exact: true, asRead: true },
  { prefix: "/api/v1/recipes", requirement: "recipes" },
  { prefix: "/api/v1/saved", requirement: "recipes" },
  { prefix: "/api/v1/cooked", requirement: "recipes" },
  { prefix: "/api/v1/cook", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/library", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/collections", requirement: "recipes" },
  { prefix: "/api/v1/discover", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/communities", requirement: "recipes" },
  { prefix: "/api/v1/sources", requirement: "recipes" },
  { prefix: "/api/v1/images", requirement: "recipes", readOnly: true },
  // For choosing your username, so it uses the profile scope
  { prefix: "/api/v1/users/username-available", requirement: "profile", readOnly: true, exact: true },
  { prefix: "/api/v1/users", requirement: "recipes", readOnly: true },
  // Read only here; managed under /admin
  { prefix: "/api/v1/categories", requirement: "recipes", readOnly: true },
  { prefix: "/api/v1/labels", requirement: "recipes", readOnly: true },
  // Read only here; foods are changed under /admin
  { prefix: "/api/v1/foods", requirement: "recipes", readOnly: true },
  // The answer shows title and ingredients of any readable recipe
  { prefix: "/api/v1/shopping-list/recipes", pattern: /^\/api\/v1\/shopping-list\/recipes(\/batch)?\/?$/, methods: ["POST"], requirement: "shopping_list", alsoNeeds: ["recipes:read"] },
  { prefix: "/api/v1/shopping-list", requirement: "shopping_list" },
  { prefix: "/api/v1/staples", requirement: "shopping_list" },
  // Reads the plan and its recipes, writes the list
  { prefix: "/api/v1/meal-plan/shopping-list", requirement: "shopping_list", alsoNeeds: ["meal_plan:read", "recipes:read"] },
  // Lists recipes, so plan read alone is not enough
  { prefix: "/api/v1/meal-plan/matches", requirement: "meal_plan", readOnly: true, alsoNeeds: ["recipes:read"] },
  { prefix: "/api/v1/meal-plan/rules/preview", requirement: "meal_plan", exact: true, asRead: true },
  // Whole recipes kept in the plan; saving one makes a recipe
  { prefix: "/api/v1/meal-plan/recipes", methods: ["POST"], requirement: "recipes", alsoNeeds: ["meal_plan:read"] },
  { prefix: "/api/v1/meal-plan/recipes", requirement: "meal_plan", readOnly: true, alsoNeeds: ["recipes:read"] },
  { prefix: "/api/v1/meal-plan", requirement: "meal_plan" },
  // Joining by invite link stays in the browser
  { prefix: "/api/v1/household/invites/lookup", requirement: "household", closed: true },
  { prefix: "/api/v1/household/invites/accept", requirement: "household", closed: true },
  { prefix: "/api/v1/household", requirement: "household" },
  { prefix: "/api/v1/notifications", requirement: "notifications" },
  { prefix: "/api/v1/me/share-links", requirement: "share_links", readOnly: true },
  { prefix: "/api/v1/me/preferences", requirement: "profile" },
  { prefix: "/api/v1/me/profile", requirement: "profile" },
  { prefix: "/api/v1/me/nutrition-profile", requirement: "profile" },
  { prefix: "/api/v1/me/dietary-needs", requirement: "profile" },
  { prefix: "/api/v1/me/avatar", requirement: "profile" },
  { prefix: "/api/v1/reports", requirement: "recipes" },
  // A key that could make admins or sign-up links could take over the instance
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/role\/?$/, requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/invites", methods: ["POST"], requirement: "admin", exact: true, closed: true },
  // The same by opening the registration
  { prefix: "/api/v1/admin/settings", requirement: "admin", exact: true, readOnly: true },
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/reset-link\/?$/, requirement: "admin", closed: true },
  // A verified email lets an OIDC login link to the account, so verifying it opens the account like a reset link does
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/verify-email\/?$/, requirement: "admin", closed: true },
  // Without the second factor a stolen password is enough, so a key must not remove it
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/turn-off-two-factor\/?$/, requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/users", pattern: /^\/api\/v1\/admin\/users\/[^/]+\/?$/, methods: ["DELETE"], requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/backups", requirement: "admin", exact: true },
  { prefix: "/api/v1/admin/backups", requirement: "admin", closed: true },
  // The full log (addresses, admin actions) stays in the browser, like backups
  { prefix: "/api/v1/admin/logs/download", requirement: "admin", closed: true },
  // Joining shares everyone's public recipes, so an admin decides in the browser
  { prefix: "/api/v1/admin/communities", requirement: "admin", closed: true },
  { prefix: "/api/v1/admin/sources", requirement: "admin", closed: true },
  // Holds the key of a paid account, and decides where it and the people's texts are sent
  { prefix: "/api/v1/admin/ai", requirement: "admin", closed: true },
  { prefix: "/api/v1/admin", requirement: "admin" },
  // Already public without login
  { prefix: "/api/v1/shared", requirement: "open", readOnly: true },
  { prefix: "/api/v1/calendar", requirement: "open", readOnly: true },
  // Each MCP tool checks its own scope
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

export type KeyAccess = { allowed: false } | { allowed: true; scope: ApiKeyScope | "any_read" | "open"; alsoNeeds?: readonly ApiKeyScope[] };

export function keyAccessFor(method: string, path: string): KeyAccess {
  const rule = ruleFor(method, path);
  const isRead = readMethods.has(method) || rule?.asRead === true;
  if (!rule || rule.closed || (rule.readOnly && !isRead)) {
    return { allowed: false };
  }
  const { requirement, alsoNeeds } = rule;
  const scope = requirement === "any_read" || requirement === "open" ? requirement : (`${requirement}:${isRead ? "read" : "write"}` as const);
  return { allowed: true, scope, alsoNeeds };
}

/** The missing scope in the error's words, or undefined */
function missingScope(scopes: readonly ApiKeyScope[], { scope, alsoNeeds }: Extract<KeyAccess, { allowed: true }>): string | undefined {
  if (scope === "any_read") {
    return scopes.some((held) => held.endsWith(":read")) ? undefined : "a read";
  }
  return [scope, ...(alsoNeeds ?? [])].find((needed) => needed !== "open" && !hasScope(scopes, needed));
}

/** Default-deny for key requests on every /api/v1 route; sessions may do everything */
export const apiKeyAccess: MiddlewareHandler<AppEnv> = async (c, next) => {
  const key = c.get("apiKey");
  if (!key) {
    return next();
  }
  const access = keyAccessFor(c.req.method, c.req.path);
  if (!access.allowed) {
    throw new CodedHttpException(403, "forbidden", "API keys cannot use this route");
  }
  const missing = missingScope(key.scopes, access);
  if (missing) {
    throw new CodedHttpException(403, "insufficient_scope", `This API key needs the ${missing} scope`);
  }
  await next();
};
