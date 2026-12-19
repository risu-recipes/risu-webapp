import type { ApiKeyScope } from "@risu/shared/apiKey";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// The AI apps that connect over OAuth (MCP clients). They register themselves (dynamic client registration), so
// the name is whatever they claimed. All are public clients: PKCE stands in for a client secret.
export const oauthClients = sqliteTable("oauth_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris", { mode: "json" }).$type<string[]>().notNull(),
  /** When it first led to a connection; clients without one are pruned after a day, clients with one are kept */
  connectedAt: integer("connected_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// One authorization from start to code: made when the app sends the browser to /oauth/authorize, then the consent
// adds the user, the scopes they allowed and the hash of the code. Exchanging the code marks the row used and notes
// the connection it made; the row stays until the code would have expired, so a second use of the code can end that
// connection. `expiresAt` is the end of the request before the consent and the end of the code after it.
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
    /** When the access allowed ends; null while there is no consent, and for access without an end */
    accessEndsAt: integer("access_ends_at", { mode: "timestamp_ms" }),
    codeHash: text("code_hash"),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    /** The connection the code made, ended if the code comes back */
    grantId: text("grant_id"),
  },
  (table) => [uniqueIndex("oauth_requests_code_hash_unique").on(table.codeHash)]
);

// A connected AI: what a user allowed an app, and the current token pair. Refreshing replaces both tokens, and
// connecting the same app again replaces scopes, end and tokens, so there is one row per user and app. Tokens
// read the scopes from here on every request, so a change applies at once. Only hashes of the tokens are kept.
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
    /** The redirect URI the code of this connection went to, shown so two apps of the same name can be told apart */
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

// Every refresh token a connection has replaced. The one replaced last still gives the current pair for a few
// seconds (two parts of one app refreshing at once); any of them coming back later means a copy leaked, and the
// connection ends. They go with the connection, and when the app connects again.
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
