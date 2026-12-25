import type { CommunityInvite, CreatedCommunityInvite } from "@risu/shared/community";
import type { DbConfigCtx } from "../../context";
import type { CommunityInviteRow } from "../../db/schema";
import { daysFrom } from "@risu/shared/calendarDate";
import { communityInviteDays } from "@risu/shared/peer";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { communityInvites } from "../../db/schema";
import { appUrl } from "../config/appUrl";
import { hashToken, newToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";

const toInvite = (row: CommunityInviteRow): CommunityInvite => ({ id: row.id, label: row.label, expiresAt: row.expiresAt.toISOString() });

const isOpen = (now: Date) => and(isNull(communityInvites.usedAt), gt(communityInvites.expiresAt, now));

export function createCommunityInvite({ db, config }: DbConfigCtx, communityId: string, label: string, createdBy: string, now = new Date()): CreatedCommunityInvite {
  const token = newToken();
  const row = db.insert(communityInvites).values({ communityId, tokenHash: hashToken(token), label, createdBy, expiresAt: daysFrom(now, communityInviteDays), createdAt: now }).returning().get();
  return { invite: toInvite(row), link: appUrl(config, `/community/${token}`) };
}

export function openCommunityInvites({ db }: DbConfigCtx, communityId: string, now = new Date()): CommunityInvite[] {
  return db.select().from(communityInvites).where(and(eq(communityInvites.communityId, communityId), isOpen(now))).orderBy(asc(communityInvites.expiresAt)).all().map(toInvite);
}

export function findOpenCommunityInvite({ db }: DbConfigCtx, token: string, now = new Date()): CommunityInviteRow | undefined {
  return db.select().from(communityInvites).where(and(eq(communityInvites.tokenHash, hashToken(token)), isOpen(now))).get();
}

/** Marks it as used; false when somebody else was faster */
export function claimCommunityInvite({ db }: DbConfigCtx, id: string, now = new Date()): boolean {
  return db.update(communityInvites).set({ usedAt: now }).where(and(eq(communityInvites.id, id), isOpen(now))).returning({ id: communityInvites.id }).all().length === 1;
}

/** The link stops working */
export function deleteCommunityInvite({ db }: DbConfigCtx, communityId: string, id: string): void {
  if (db.delete(communityInvites).where(and(eq(communityInvites.communityId, communityId), eq(communityInvites.id, id))).returning({ id: communityInvites.id }).all().length === 0) {
    throw new CodedHttpException(404, "not_found", "Invite not found");
  }
}
