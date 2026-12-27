import type { MemberList, SignedMemberList } from "@risu/shared/peer";
import type { PeerKeys } from "./peerKeys";
import { dayMs } from "@risu/shared/calendarDate";
import { memberListSchema } from "@risu/shared/peer";
import { isSignedBy, signText } from "./peerKeys";

export function signMemberList(keys: PeerKeys, list: MemberList): SignedMemberList {
  const text = JSON.stringify(list);
  return { list: text, signature: signText(keys.privateKey, `risu-members-1\n${text}`) };
}

export function readMemberList(text: string): MemberList | null {
  try {
    return memberListSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

/** Over a day ahead: only a wrong clock does that */
export const isFromFuture = ({ revision }: Pick<MemberList, "revision">, now = new Date()): boolean => revision * 1000 > now.getTime() + dayMs;

/** null unless signed by `adminKey`; also for future revisions, which would leave a later admin no higher number */
export function openMemberList(signed: SignedMemberList, adminKey: string, now = new Date()): MemberList | null {
  if (!isSignedBy(adminKey, `risu-members-1\n${signed.list}`, signed.signature)) {
    return null;
  }
  const list = readMemberList(signed.list);
  return list && !isFromFuture(list, now) ? list : null;
}

/** Must be signed by the known admin, same community and newer */
export function acceptMemberList(current: MemberList, signed: SignedMemberList): MemberList | null {
  const next = openMemberList(signed, current.admin);
  return next && next.communityId === current.communityId && next.revision > current.revision ? next : null;
}

/** Time in seconds, not a counter: an admin restored from backup would be refused. Future values are ignored */
export const nextRevision = (list: Pick<MemberList, "revision">, now = new Date()): number => Math.max(isFromFuture(list, now) ? 0 : list.revision + 1, Math.floor(now.getTime() / 1000));

/** Removing the admin passes the role to the oldest member; null if nobody is left */
export function withoutMember(list: MemberList, key: string, now = new Date()): MemberList | null {
  const members = list.members.filter((member) => member.key !== key);
  if (members.length === 0) {
    return null;
  }
  const oldest = members.reduce((first, member) => (Date.parse(member.joinedAt) < Date.parse(first.joinedAt) ? member : first));
  return { ...list, revision: nextRevision(list, now), admin: list.admin === key ? oldest.key : list.admin, members };
}
