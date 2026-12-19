import type { CreatedHouseholdInvite, createHouseholdInviteSchema, Household, HouseholdInvite, HouseholdInvitee, HouseholdInviteStatus, HouseholdInviteUser, ReceivedHouseholdInvite } from "@risu/shared/household";
import type { z } from "zod";
import type { AppContext } from "../../context";
import type { HouseholdInviteRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { randomBytes } from "node:crypto";
import { defaultHouseholdInviteDays, maxInviteeResults } from "@risu/shared/household";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { normalizeUsername } from "@risu/shared/username";
import { and, count, desc, eq, gt, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { householdInvites, householdMembers, households, user as userTable } from "../../db/schema";
import { isRealUser } from "../auth/deletedUser";
import { isBanned, notBannedNow } from "../auth/permissions";
import { rateLimits } from "../auth/rateLimits";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { hashToken } from "../invites/invites";
import { deleteHouseholdInviteNotifications } from "../notifications/notifications";
import { notify } from "../notifications/notify";
import { householdIdOf } from "../recipes/permissions";
import { escapeLike } from "../search/escapeLike";
import { publishHouseholdChanged, publishInvitesChanged } from "./householdEvents";
import { assertNotInHousehold, getHousehold, isOpenInvite, requireManagedHousehold } from "./households";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;
type Db = Ctx["db"];
type Invitee = Pick<AuthUser, "id" | "email" | "emailVerified">;

const dayMs = 24 * 60 * 60 * 1000;

function inviteStatus(invite: HouseholdInviteRow, now: Date): HouseholdInviteStatus {
  if (invite.usedAt) {
    return "used";
  }
  if (invite.declinedAt) {
    return "declined";
  }
  if (invite.revokedAt) {
    return "revoked";
  }
  return invite.expiresAt <= now ? "expired" : "open";
}

const inviteUserColumns = { id: userTable.id, name: userTable.name, username: userTable.username, displayName: userTable.displayName, image: userTable.image };

function toInviteUser(row: { id: string; name: string; username: string; displayName: string | null; image: string | null }): HouseholdInviteUser {
  return { userId: row.id, username: row.username, displayName: row.displayName || row.name, avatarUrl: isOwnAvatarUrl(row.image) ? row.image : null };
}

/** The people invites by user are for, by id */
function inviteUsersOf(db: Db, rows: HouseholdInviteRow[]): Map<string, HouseholdInviteUser> {
  const ids = [...new Set(rows.flatMap((row) => (row.targetUserId && !row.targetEmail ? [row.targetUserId] : [])))];
  const users = ids.length === 0 ? [] : db.select(inviteUserColumns).from(userTable).where(inArray(userTable.id, ids)).all();
  return new Map(users.map((row) => [row.id, toInviteUser(row)]));
}

function toInvite(invite: HouseholdInviteRow, users: Map<string, HouseholdInviteUser>, now: Date): HouseholdInvite {
  // An email invite stores the account it resolved to; the manager must not learn which account an address belongs to
  const targetUserId = invite.targetEmail ? null : invite.targetUserId;
  return {
    id: invite.id,
    status: inviteStatus(invite, now),
    targetUserId,
    targetUser: targetUserId ? users.get(targetUserId) ?? null : null,
    targetEmail: invite.targetEmail,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
  };
}

function hasOpenInvite(db: Db, householdId: string, userId: string, now: Date): boolean {
  const open = db
    .select({ id: householdInvites.id })
    .from(householdInvites)
    .where(and(eq(householdInvites.householdId, householdId), eq(householdInvites.targetUserId, userId), isOpenInvite(now)))
    .get();
  return open !== undefined;
}

/**
 * The account with exactly this username (any case), for an invite by username: the placeholder of deleted accounts
 * and banned accounts are not found, like their profiles. Counted per manager so the invite route cannot be used to
 * try out usernames in bulk.
 */
function findByUsername(ctx: Ctx, managerId: string, username: string) {
  limitAction(ctx, `household-invite-username:user:${managerId}`, rateLimits.usernameCheck);
  const row = ctx.db
    .select({ ...inviteUserColumns, banned: userTable.banned, banExpires: userTable.banExpires })
    .from(userTable)
    .where(and(eq(userTable.username, normalizeUsername(username)), isRealUser))
    .get();
  return row && !isBanned(row) ? row : undefined;
}

/** Shown name as people see it: the display name, else the name */
const shownName = sql`coalesce(nullif(${userTable.displayName}, ''), ${userTable.name})`;

/**
 * People a manager may invite, for `term` (already cleaned, at least 2 characters): usernames that start with it
 * and shown names that contain it, any case. Exact username first, then username prefixes, then name matches, each
 * alphabetical by name. Emails are never searched. The placeholder of deleted accounts and banned accounts are left
 * out, like their profiles.
 */
export function searchInvitees(ctx: Ctx, managerId: string, term: string, now = new Date()): HouseholdInvitee[] {
  const household = requireManagedHousehold(ctx.db, managerId);
  limitAction(ctx, `household-invitee-search:user:${managerId}`, rateLimits.inviteeSearch);
  const escaped = escapeLike(term.toLowerCase());
  const prefix = `${escaped}%`;
  const anywhere = `%${escaped}%`;
  const usernameStarts = sql`${userTable.username} like ${prefix} escape '\\'`;
  const nameContains = sql`lower(${shownName}) like ${anywhere} escape '\\'`;
  const rank = sql`case when ${userTable.username} = ${term.toLowerCase()} then 0 when ${usernameStarts} then 1 else 2 end`;
  const rows = ctx.db
    .select(inviteUserColumns)
    .from(userTable)
    .where(and(isRealUser, notBannedNow(now), or(usernameStarts, nameContains)))
    .orderBy(rank, sql`lower(${shownName})`, userTable.username)
    .limit(maxInviteeResults)
    .all();
  if (rows.length === 0) {
    return [];
  }
  const ids = rows.map((row) => row.id);
  const members = new Set(ctx.db.select({ id: householdMembers.userId }).from(householdMembers).where(and(eq(householdMembers.householdId, household.id), inArray(householdMembers.userId, ids))).all().map((row) => row.id));
  const invited = new Set(
    ctx.db
      .select({ id: householdInvites.targetUserId })
      .from(householdInvites)
      .where(and(eq(householdInvites.householdId, household.id), inArray(householdInvites.targetUserId, ids), isOpenInvite(now)))
      .all()
      .map((row) => row.id)
  );
  return rows.map((row) => ({ ...toInviteUser(row), status: members.has(row.id) ? "member" : invited.has(row.id) ? "invited" : "invitable" }));
}

/** An account that has not confirmed the address may not be its owner, so an invite to it waits for whoever confirms it */
function confirmedAccountWith(db: Db, email: string) {
  return db
    .select({ id: userTable.id })
    .from(userTable)
    .where(and(eq(userTable.email, email), eq(userTable.emailVerified, true)))
    .get();
}

/**
 * `requireTarget` is set for API keys: a link invite lets whoever holds it join and see the household's data,
 * so a key may only invite a named person
 */
export function createHouseholdInvite(
  ctx: Ctx,
  managerId: string,
  input: z.output<typeof createHouseholdInviteSchema>,
  { requireTarget = false, now = new Date() }: { requireTarget?: boolean; now?: Date } = {}
): CreatedHouseholdInvite {
  if (requireTarget && !input.userId && !input.username && !input.email) {
    throw new CodedHttpException(403, "forbidden", "API keys can only invite a named person (userId, username or email). Invite links that anyone can use are made in the web app only.");
  }
  const { db } = ctx;
  const household = requireManagedHousehold(db, managerId);
  // Without mail nobody's address is confirmed, so whoever signs up with (or switches to) the address first could take it
  if (input.email && !ctx.mailer.enabled) {
    throw new CodedHttpException(409, "email_not_configured", "Invites by email need email to be set up on this server. Create an invite link instead.");
  }
  const email = input.email?.toLowerCase();
  const target = input.userId
    ? db.select({ id: userTable.id }).from(userTable).where(and(eq(userTable.id, input.userId), isRealUser)).get()
    : input.username
      ? findByUsername(ctx, managerId, input.username)
      : email
        ? confirmedAccountWith(db, email)
        : undefined;
  if ((input.userId || input.username) && !target) {
    throw new CodedHttpException(404, "not_found", "User not found");
  }
  // Counted before the checks below, so trying out people costs from the same budget
  limitAction(ctx, `household-invite:${household.id}`, rateLimits.householdInvite);
  const isMember = target !== undefined && householdIdOf(db, target.id) === household.id;
  // Every invite notifies (and may email) the person, so repeating one must not flood them
  const isInvited = target !== undefined && hasOpenInvite(db, household.id, target.id, now);
  // By email the manager must not learn whether the address has an account or whose it is: the invite is made either
  // way, and only someone who can use it hears about it
  if (!email && isMember) {
    throw new CodedHttpException(409, "conflict", "This person is already in your household");
  }
  if (!email && isInvited) {
    throw new CodedHttpException(409, "conflict", "This person already has an open invite to your household");
  }
  const token = randomBytes(32).toString("base64url");
  const row = db
    .insert(householdInvites)
    .values({
      householdId: household.id,
      tokenHash: hashToken(token),
      // Bind to the account the address belongs to now, so changing an unverified email later cannot take the invite
      targetUserId: target?.id ?? null,
      targetEmail: email ?? null,
      createdBy: managerId,
      expiresAt: new Date(now.getTime() + (input.expiresInDays ?? defaultHouseholdInviteDays) * dayMs),
      createdAt: now,
    })
    .returning()
    .get();
  if (target && !isMember && !isInvited) {
    publishInvitesChanged(ctx, target.id);
    const inviter = db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, managerId)).get()!;
    notify(ctx, [target.id], "household_invite", { inviteId: row.id, householdName: household.name, inviterName: inviter.displayName || inviter.name });
  }
  const link = `${ctx.config.server.public_url.replace(/\/$/, "")}/household/join?token=${token}`;
  return { ...toInvite(row, inviteUsersOf(db, [row]), now), token, link };
}

/** The household's invites that are still open, newest first */
export function listHouseholdInvites(ctx: Ctx, managerId: string, now = new Date()): HouseholdInvite[] {
  const household = requireManagedHousehold(ctx.db, managerId);
  const rows = ctx.db
    .select()
    .from(householdInvites)
    .where(eq(householdInvites.householdId, household.id))
    .orderBy(desc(householdInvites.createdAt))
    .all()
    .filter((row) => inviteStatus(row, now) === "open");
  const users = inviteUsersOf(ctx.db, rows);
  return rows.map((row) => toInvite(row, users, now));
}

export function revokeHouseholdInvite(ctx: Ctx, managerId: string, inviteId: string, now = new Date()): void {
  const household = requireManagedHousehold(ctx.db, managerId);
  const row = ctx.db
    .update(householdInvites)
    .set({ revokedAt: now })
    .where(and(eq(householdInvites.id, inviteId), eq(householdInvites.householdId, household.id), isNull(householdInvites.usedAt), isNull(householdInvites.revokedAt)))
    .returning()
    .get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Invite not found");
  }
  deleteHouseholdInviteNotifications(ctx, [row.id]);
  if (row.targetUserId) {
    publishInvitesChanged(ctx, row.targetUserId);
  }
}

/**
 * Whether the invite is meant for this user: targeted at them, or open to anyone with the link. One sent to an
 * address that had no account yet needs that address verified, or whoever signed up with it first could take it.
 */
function isFor(invite: HouseholdInviteRow, user: Invitee): boolean {
  if (invite.targetUserId) {
    return invite.targetUserId === user.id;
  }
  return !invite.targetEmail || (user.emailVerified && invite.targetEmail === user.email.toLowerCase());
}

function notFound(): CodedHttpException {
  return new CodedHttpException(404, "not_found", "Invite not found or no longer valid");
}

/**
 * An open invite the user may act on; wrong user, used, expired and unknown all look the same. Only someone whose
 * own address it is learns that confirming the address is what is missing.
 */
function usableInvite(row: HouseholdInviteRow | undefined, user: Invitee, now: Date): HouseholdInviteRow {
  if (!row || inviteStatus(row, now) !== "open") {
    throw notFound();
  }
  if (!isFor(row, user)) {
    if (!row.targetUserId && !user.emailVerified && row.targetEmail === user.email.toLowerCase()) {
      throw new CodedHttpException(403, "email_not_verified", "Confirm your email address first, then open the invite again");
    }
    throw notFound();
  }
  return row;
}

function toReceived(db: Db, row: HouseholdInviteRow): ReceivedHouseholdInvite | null {
  const household = db.select().from(households).where(eq(households.id, row.householdId)).get();
  const inviter = db.select().from(userTable).where(eq(userTable.id, row.createdBy)).get();
  if (!household || !inviter) {
    return null;
  }
  const memberCount = db.select({ value: count() }).from(householdMembers).where(eq(householdMembers.householdId, household.id)).get()?.value ?? 0;
  return { id: row.id, householdName: household.name, invitedBy: inviter.displayName || inviter.name, memberCount, expiresAt: row.expiresAt.toISOString() };
}

/**
 * Open invites aimed at the user (by id or email); link-only invites are not listed, they are used with their token.
 * An email invite can reach a member of the same household (the manager is not told it is theirs), so those are left out.
 */
export function listReceivedInvites(db: Db, user: Invitee, now = new Date()): ReceivedHouseholdInvite[] {
  const byEmail = user.emailVerified ? and(isNull(householdInvites.targetUserId), eq(householdInvites.targetEmail, user.email.toLowerCase())) : undefined;
  const ownHousehold = householdIdOf(db, user.id);
  return db
    .select()
    .from(householdInvites)
    .where(and(isOpenInvite(now), or(eq(householdInvites.targetUserId, user.id), byEmail), ownHousehold ? ne(householdInvites.householdId, ownHousehold) : undefined))
    .orderBy(desc(householdInvites.createdAt))
    .all()
    .map((row) => toReceived(db, row))
    .filter((invite) => invite !== null);
}

function findByToken(db: Db, token: string): HouseholdInviteRow | undefined {
  return db.select().from(householdInvites).where(eq(householdInvites.tokenHash, hashToken(token))).get();
}

/** What a link leads to, so the person can read what they join before confirming */
export function previewInvite(db: Db, user: Invitee, token: string, now = new Date()): ReceivedHouseholdInvite {
  const received = toReceived(db, usableInvite(findByToken(db, token), user, now));
  if (!received) {
    throw notFound();
  }
  return received;
}

function join(ctx: Ctx, user: Invitee, row: HouseholdInviteRow, now: Date): Household {
  const { db } = ctx;
  db.transaction((tx) => {
    assertNotInHousehold(tx, user.id);
    // Single use: only one caller wins the claim
    const claimed = tx
      .update(householdInvites)
      .set({ usedAt: now, usedBy: user.id })
      .where(and(eq(householdInvites.id, row.id), isNull(householdInvites.usedAt), isNull(householdInvites.declinedAt), isNull(householdInvites.revokedAt), gt(householdInvites.expiresAt, now)))
      .returning({ id: householdInvites.id })
      .all();
    if (claimed.length !== 1) {
      throw notFound();
    }
    tx.insert(householdMembers).values({ householdId: row.householdId, userId: user.id, joinedAt: now }).run();
  });
  deleteHouseholdInviteNotifications(ctx, [row.id]);
  publishHouseholdChanged(ctx, row.householdId, [user.id]);
  const joined = db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, user.id)).get()!;
  const household = db.select({ name: households.name }).from(households).where(eq(households.id, row.householdId)).get();
  // The inviter may have left or been deleted since
  notify(ctx, [row.createdBy], "invite_accepted", { via: "household", userName: joined.displayName || joined.name, householdName: household?.name });
  return getHousehold(ctx, user.id)!;
}

/** The caller has already checked the `confirm` flag in the body */
export function acceptInviteById(ctx: Ctx, user: Invitee, inviteId: string, now = new Date()): Household {
  const row = ctx.db.select().from(householdInvites).where(eq(householdInvites.id, inviteId)).get();
  const invite = usableInvite(row, user, now);
  // Only invites aimed at the user are reachable by id; a link invite needs its token
  if (!invite.targetUserId && !invite.targetEmail) {
    throw notFound();
  }
  return join(ctx, user, invite, now);
}

export function acceptInviteByToken(ctx: Ctx, user: Invitee, token: string, now = new Date()): Household {
  return join(ctx, user, usableInvite(findByToken(ctx.db, token), user, now), now);
}

export function declineInvite(ctx: Ctx, user: Invitee, inviteId: string, now = new Date()): void {
  const row = ctx.db.select().from(householdInvites).where(eq(householdInvites.id, inviteId)).get();
  const invite = usableInvite(row, user, now);
  if (!invite.targetUserId && !invite.targetEmail) {
    throw notFound();
  }
  ctx.db.update(householdInvites).set({ declinedAt: now }).where(eq(householdInvites.id, invite.id)).run();
  deleteHouseholdInviteNotifications(ctx, [invite.id]);
  publishInvitesChanged(ctx, user.id);
}
