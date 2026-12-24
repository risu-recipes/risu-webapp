import type { ApiKey, ApiKeyInput, ApiKeyScope, CreatedApiKey } from "@risu/shared/apiKey";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { ApiKeyRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { apiKeyPrefix, isAdminScope, maxApiKeysPerUser } from "@risu/shared/apiKey";
import { isAdmin } from "@risu/shared/user";
import { and, asc, count, eq } from "drizzle-orm";
import { apiKeys, user as userTable } from "../../db/schema";
import { hashToken, newToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";

/** "risu_" plus the first characters of the random part stay visible in the list */
const visiblePrefixLength = apiKeyPrefix.length + 8;
/**
 * The tokens of connected AIs start with "risu_" too (so scanners recognise them) and then one of these. New keys
 * never do, so a secret with such a start is a token; older keys that happen to are still looked up as keys first.
 */
export const oauthTokenPrefixes = { access: `${apiKeyPrefix}at_`, refresh: `${apiKeyPrefix}rt_` };
/** A key that is in use is written at most this often, so reads do not turn into writes */
export const lastUsedThrottleMs = 60_000;

/** Key management switched off in the config answers 404, like webhooks */
export function assertApiKeysEnabled(ctx: ServiceCtx): void {
  if (!ctx.config.api.enabled) {
    throw new CodedHttpException(404, "not_found", "API keys are turned off on this server");
  }
}

export function toApiKey(row: ApiKeyRow): ApiKey {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function listApiKeys(db: Db, userId: string): ApiKey[] {
  return db.select().from(apiKeys).where(eq(apiKeys.userId, userId)).orderBy(asc(apiKeys.createdAt)).all().map(toApiKey);
}

/** Whether the user may give a key or a connected AI these scopes. That they are still an admin is checked again on every use */
export function assertMayGiveScopes(user: Pick<AuthUser, "role">, scopes: readonly ApiKeyScope[]): void {
  if (!isAdmin(user) && scopes.some(isAdminScope)) {
    throw new CodedHttpException(403, "forbidden", "Only admins can give admin scopes");
  }
}

/** The secret is returned here and never again; only its hash is stored */
export function createApiKey(db: Db, userId: string, input: ApiKeyInput, random = newToken): CreatedApiKey {
  if ((db.select({ value: count() }).from(apiKeys).where(eq(apiKeys.userId, userId)).get()?.value ?? 0) >= maxApiKeysPerUser) {
    throw new CodedHttpException(409, "conflict", `You can have at most ${maxApiKeysPerUser} API keys; revoke one first`);
  }
  let secret: string;
  do {
    secret = `${apiKeyPrefix}${random()}`;
  } while (Object.values(oauthTokenPrefixes).some((prefix) => secret.startsWith(prefix)));
  const row = db
    .insert(apiKeys)
    .values({
      userId,
      name: input.name,
      prefix: secret.slice(0, visiblePrefixLength),
      keyHash: hashToken(secret),
      scopes: input.scopes,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    })
    .returning()
    .get();
  return { key: toApiKey(row), secret };
}

/** Whether a key of that user was deleted */
export function revokeApiKey(db: Db, userId: string, id: string): boolean {
  return db.delete(apiKeys).where(and(eq(apiKeys.id, id), eq(apiKeys.userId, userId))).returning({ id: apiKeys.id }).all().length > 0;
}

/**
 * "Log out everywhere" (the user's own, or an admin's for them): every key of the user goes, and so do the live
 * streams opened with them. A password reset or change leaves keys alone.
 */
export function revokeAllApiKeys(ctx: ServiceCtx, userId: string): void {
  const revoked = ctx.db.delete(apiKeys).where(eq(apiKeys.userId, userId)).returning({ id: apiKeys.id }).all();
  for (const { id } of revoked) {
    ctx.live.hub.closeKey(id);
  }
}

export interface KeyAuth {
  user: AuthUser;
  key: { id: string; scopes: ApiKeyScope[]; expiresAt: Date | null };
}

/**
 * The user behind a key secret, or null when the key is unknown, revoked (deleted) or expired. A banned
 * user is still returned: the guards in permissions.ts answer those with 403, as for sessions.
 */
export function authenticateKey(db: Db, secret: string, now = new Date()): KeyAuth | null {
  const row = db.select().from(apiKeys).where(eq(apiKeys.keyHash, hashToken(secret))).get();
  return row ? keyAuthOf(db, row, now, () => db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, row.id)).run()) : null;
}

/**
 * What an API key or a connected AI's token comes to, once its row was found by the secret: null after its end or
 * without its user, else the user with the row's scopes. `touch` notes the use, at most once a minute.
 */
export function keyAuthOf(
  db: Db,
  row: { id: string; userId: string; scopes: ApiKeyScope[]; expiresAt: Date | null; lastUsedAt: Date | null },
  now: Date,
  touch: () => void
): KeyAuth | null {
  if (row.expiresAt && row.expiresAt <= now) {
    return null;
  }
  const user = db.select().from(userTable).where(eq(userTable.id, row.userId)).get();
  if (!user) {
    return null;
  }
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() >= lastUsedThrottleMs) {
    touch();
  }
  return { user: user as AuthUser, key: { id: row.id, scopes: row.scopes, expiresAt: row.expiresAt } };
}

/** The secret of an `Authorization: Bearer risu_...` header; other schemes (and other bearer tokens) are not ours */
export function bearerKeyOf(headers: Headers): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(headers.get("authorization") ?? "");
  return match && match[1].startsWith(apiKeyPrefix) ? match[1] : null;
}
