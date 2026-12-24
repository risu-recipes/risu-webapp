import type { AdminInvite, CreatedInvite, InviteStatus } from "@risu/shared/admin";
import type { DbConfigCtx } from "../../context";
import type { Db, Writer } from "../../db/connection";
import type { InviteRow } from "../../db/schema";
import { daysFrom } from "@risu/shared/calendarDate";
import { and, count, desc, eq, gt, isNull } from "drizzle-orm";
import { invites } from "../../db/schema";
import { appUrl } from "../config/appUrl";
import { hashToken, newToken } from "../crypto/tokens";

/** A new invite as created; the controller adds whether the mail went out */
export type NewInvite = Omit<CreatedInvite, "emailStatus">;

export const defaultInviteDays = 7;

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
  const token = newToken();
  const [row] = db
    .insert(invites)
    .values({
      tokenHash: hashToken(token),
      email: input.email?.toLowerCase() ?? null,
      createdBy: input.createdBy,
      expiresAt: daysFrom(now, input.expiresInDays ?? defaultInviteDays),
      createdAt: now,
    })
    .returning()
    .all();
  const link = appUrl(config, `/register?invite=${token}`);
  return { ...toAdminInvite(row, now), link };
}

export function listInvites(db: Db, status?: InviteStatus, now = new Date()): AdminInvite[] {
  const all = db.select().from(invites).orderBy(desc(invites.createdAt)).all().map((row) => toAdminInvite(row, now));
  return status ? all.filter((invite) => invite.status === status) : all;
}

/** The invite behind a token, whatever became of it */
export function findInviteByToken(db: Db, token: string): InviteRow | null {
  return db.select().from(invites).where(eq(invites.tokenHash, hashToken(token))).get() ?? null;
}

/** The invite behind a token if it can still be used, else null */
export function findOpenInvite(db: Db, token: string, now = new Date()): InviteRow | null {
  const row = findInviteByToken(db, token);
  return row && inviteStatus(row, now) === "open" ? row : null;
}

/** For `where`: the invites `inviteStatus` calls open */
const isOpen = (now: Date) => and(isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, now));

/** Marks an open invite as used; false when it was used, revoked or expired in the meantime */
export function claimInvite(db: Db, id: string, now = new Date()): boolean {
  const claimed = db
    .update(invites)
    .set({ usedAt: now })
    .where(and(eq(invites.id, id), isOpen(now)))
    .returning({ id: invites.id })
    .all();
  return claimed.length === 1;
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

/** Revokes the open invites of someone who is no admin any more, or is suspended; returns how many there were */
export function revokeInvitesOf(db: Writer, userId: string, now = new Date()): number {
  return db
    .update(invites)
    .set({ revokedAt: now })
    .where(and(eq(invites.createdBy, userId), isOpen(now)))
    .returning({ id: invites.id })
    .all()
    .length;
}

export function countOpenInvites(db: Db, now = new Date()): number {
  return db.select({ value: count() }).from(invites).where(isOpen(now)).get()?.value ?? 0;
}
