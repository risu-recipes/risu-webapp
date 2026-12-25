import type { MemberList, SignedMemberList } from "@risu/shared/peer";
import type { PeerKeys } from "./peerKeys";
import { dayMs } from "@risu/shared/calendarDate";
import { memberListSchema } from "@risu/shared/peer";
import { isSignedBy, signText } from "./peerKeys";

export function signMemberList(keys: PeerKeys, list: MemberList): SignedMemberList {
  const text = JSON.stringify(list);
  return { list: text, signature: signText(keys.privateKey, `risu-members-1\n${text}`) };
}

/** Null when the text is no list this version can read */
export function readMemberList(text: string): MemberList | null {
  try {
    return memberListSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** More than a day ahead of the clock. Only a server whose own clock was wrong signs or takes such a list */
export const isFromFuture = ({ revision }: Pick<MemberList, "revision">, now = new Date()): boolean => revision * 1000 > now.getTime() + dayMs;

/**
 * The list when `adminKey` signed it, else null. Also null for one with a revision from the future: each next one has to
 * be higher, so it would leave whoever gets the admin role later no number to go on with.
 */
export function openMemberList(signed: SignedMemberList, adminKey: string, now = new Date()): MemberList | null {
  if (!isSignedBy(adminKey, `risu-members-1\n${signed.list}`, signed.signature)) {
    return null;
  }
  const list = readMemberList(signed.list);
  return list && !isFromFuture(list, now) ? list : null;
}

/** The new list when it may replace the one this server has: signed by the admin it knows, for the same community, and newer */
export function acceptMemberList(current: MemberList, signed: SignedMemberList): MemberList | null {
  const next = openMemberList(signed, current.admin);
  return next && next.communityId === current.communityId && next.revision > current.revision ? next : null;
}

/**
 * The revision of the next list. The time in seconds rather than a count: an admin server that went back to a backup
 * would count from an old number, and the others would refuse its lists. A number from the future was signed with a wrong
 * clock and nobody took it, so it does not count.
 */
export const nextRevision = (list: Pick<MemberList, "revision">, now = new Date()): number => Math.max(isFromFuture(list, now) ? 0 : list.revision + 1, Math.floor(now.getTime() / 1000));

/** The list without a member. When that is the admin, the role passes to the member that joined first; null when nobody is left */
export function withoutMember(list: MemberList, key: string, now = new Date()): MemberList | null {
  const members = list.members.filter((member) => member.key !== key);
  if (members.length === 0) {
    return null;
  }
  const oldest = members.reduce((first, member) => (Date.parse(member.joinedAt) < Date.parse(first.joinedAt) ? member : first));
  return { ...list, revision: nextRevision(list, now), admin: list.admin === key ? oldest.key : list.admin, members };
}
