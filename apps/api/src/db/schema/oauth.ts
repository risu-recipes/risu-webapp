import type { ApiKeyScope } from "@risu/shared/apiKey";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// MCP clients, self-registered, so the name is only claimed. All public clients: PKCE instead of a secret
export const oauthClients = sqliteTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris", { mode: "json" }).$type<string[]>().notNull(),
  /** First connection; clients without one are pruned after a day */
  connectedAt: integer("connected_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One authorization, from /oauth/authorize to the code; the row stays until the code expires, so reusing the code can
// end the connection. `expiresAt` is the end of the request before the consent and of the code after it
export const oauthRequests = sqliteTable(
  "oauth_requests",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge").notNull(),
    state: text("state"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    scopes: text("scopes", { mode: "json" }).$type<ApiKeyScope[]>(),
    /** null without consent or for unlimited access */
    accessEndsAt: integer("access_ends_at", { mode: "timestamp_ms" }),
    codeHash: text("code_hash"),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    /** The connection the code made; it ends if the code is used again */
    grantId: text("grant_id"),
  },
  (table) => [uniqueIndex("oauth_requests_code_hash_unique").on(table.codeHash)]
);

// One row per user and app; reconnecting replaces scopes, end and tokens. Scopes are read on every request, and only
// hashes of the tokens are stored
export const oauthGrants = sqliteTable(
  "oauth_grants",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.id, { onDelete: "cascade" }),
    scopes: text("scopes", { mode: "json" }).$type<ApiKeyScope[]>().notNull(),
    /** Null for access until disconnected */
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    accessTokenHash: text("access_token_hash").notNull(),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }).notNull(),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    /** Tells apart apps of the same name */
    redirectUri: text("redirect_uri").notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("oauth_grants_user_client_unique").on(table.userId, table.clientId),
    uniqueIndex("oauth_grants_access_token_unique").on(table.accessTokenHash),
    uniqueIndex("oauth_grants_refresh_token_unique").on(table.refreshTokenHash),
    index("oauth_grants_client_idx").on(table.clientId),
  ]
);

// The token replaced last still works for a few seconds (concurrent refresh); any later reuse means a leak and ends
// the connection
export const oauthRetiredRefreshTokens = sqliteTable(
  "oauth_retired_refresh_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    grantId: text("grant_id")
      .notNull()
      .references(() => oauthGrants.id, { onDelete: "cascade" }),
    retiredAt: integer("retired_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("oauth_retired_refresh_tokens_grant_idx").on(table.grantId)]
);

export type OAuthClientRow = typeof oauthClients.$inferSelect;
export type OAuthRequestRow = typeof oauthRequests.$inferSelect;
export type OAuthGrantRow = typeof oauthGrants.$inferSelect;
