import type { AdminInvite, CreatedInvite, InviteStatus } from "@risu/shared/admin";
import type { AppContext, DbConfigCtx } from "../../context";
import type { InviteRow } from "../../db/schema";
import { Buffer } from "node:buffer";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { shownName } from "@risu/shared/user";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { invites, user } from "../../db/schema";

type Db = AppContext["db"];

/** A new invite as created; the controller adds whether the mail went out */
export type NewInvite = Omit<CreatedInvite, "emailStatus">;

export const defaultInviteDays = 7;
const dayMs = 24 * 60 * 60 * 1000;

/** For every random token we hand out (256 bits), so a plain hash is enough: there is nothing to brute-force */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function inviteStatus(invite: InviteRow, now = new Date()): InviteStatus {
  if (invite.usedAt) {
    return "used";
  }
  if (invite.revokedAt) {
    return "revoked";
  }
  return invite.expiresAt <= now ? "expired" : "open";
}

export function toAdminInvite(invite: InviteRow, now = new Date()): AdminInvite {
  return {
    id: invite.id,
    email: invite.email,
    status: inviteStatus(invite, now),
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
    usedAt: invite.usedAt?.toISOString() ?? null,
    usedBy: invite.usedBy,
    revokedAt: invite.revokedAt?.toISOString() ?? null,
  };
}

export function createInvite(
  { db, config }: DbConfigCtx,
  input: { createdBy: string; email?: string; expiresInDays?: number },
  now = new Date()
): NewInvite {
  const token = randomBytes(32).toString("base64url");
  const [row] = db
    .insert(invites)
    .values({
      tokenHash: hashToken(token),
      email: input.email?.toLowerCase() ?? null,
      createdBy: input.createdBy,
      expiresAt: new Date(now.getTime() + (input.expiresInDays ?? defaultInviteDays) * dayMs),
      createdAt: now,
    })
    .returning()
    .all();
  const link = `${config.server.public_url.replace(/\/$/, "")}/register?invite=${token}`;
  return { ...toAdminInvite(row, now), link };
}

export function listInvites(db: Db, status?: InviteStatus, now = new Date()): AdminInvite[] {
  const all = db.select().from(invites).orderBy(desc(invites.createdAt)).all().map((row) => toAdminInvite(row, now));
  return status ? all.filter((invite) => invite.status === status) : all;
}

/** Looks an invite up by its token; the stored hash is compared in constant time */
export function findInviteByToken(db: Db, token: string): InviteRow | null {
  const hash = hashToken(token);
  const row = db.select().from(invites).where(eq(invites.tokenHash, hash)).get();
  if (!row) {
    return null;
  }
  return timingSafeEqual(Buffer.from(row.tokenHash), Buffer.from(hash)) ? row : null;
}

/** The invite behind a token if it can still be used, else null */
export function findOpenInvite(db: Db, token: string, now = new Date()): InviteRow | null {
  const row = findInviteByToken(db, token);
  return row && inviteStatus(row, now) === "open" ? row : null;
}

/** Marks an open invite as used; false when it was used, revoked or expired in the meantime */
export function claimInvite(db: Db, id: string, now = new Date()): boolean {
  const claimed = db
    .update(invites)
    .set({ usedAt: now })
    .where(and(eq(invites.id, id), isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, now)))
    .returning({ id: invites.id })
    .all();
  return claimed.length === 1;
}

/** The name the person who made an invite shows to others, or null when they are gone */
export function inviterName(db: Db, userId: string | null): string | null {
  const row = userId ? db.select({ name: user.name, displayName: user.displayName }).from(user).where(eq(user.id, userId)).get() : undefined;
  return row ? shownName(row) : null;
}

export function setInviteUser(db: Db, id: string, userId: string): void {
  db.update(invites).set({ usedBy: userId }).where(eq(invites.id, id)).run();
}

/** Revokes an invite that is still open; `invite` is null when it does not exist, `revoked` false when it was not open */
export function revokeInvite(db: Db, id: string, now = new Date()): { invite: InviteRow | null; revoked: boolean } {
  const changed = db
    .update(invites)
    .set({ revokedAt: now })
    .where(and(eq(invites.id, id), isNull(invites.usedAt), isNull(invites.revokedAt)))
    .returning({ id: invites.id })
    .all();
  return { invite: db.select().from(invites).where(eq(invites.id, id)).get() ?? null, revoked: changed.length === 1 };
}

export function countOpenInvites(db: Db, now = new Date()): number {
  return listInvites(db, "open", now).length;
}
