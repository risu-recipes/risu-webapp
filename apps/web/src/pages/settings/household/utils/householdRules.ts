import type { Household, HouseholdMember } from "@risu/shared/household";

/** A manager with other members must hand over first; the last member deletes the household */
export type LeaveOutcome = "handOverFirst" | "deletesHousehold" | "leaves";

export function leaveOutcome(household: Household): LeaveOutcome {
  if (household.members.length <= 1) return "deletesHousehold";
  return household.role === "manager" ? "handOverFirst" : "leaves";
}

export const isManager = (household: Household): boolean => household.role === "manager";

export function canManageMember(household: Household, member: HouseholdMember, viewerId: string): boolean {
  return isManager(household) && member.userId !== viewerId;
}

/** Viewer first, manager next, the rest by join date (as the server sorts them) */
export function sortMembers(members: HouseholdMember[], viewerId: string): HouseholdMember[] {
  const rank = (member: HouseholdMember) => (member.userId === viewerId ? 0 : member.role === "manager" ? 1 : 2);
  return members
    .map((member, index) => ({ member, index }))
    .sort((a, b) => rank(a.member) - rank(b.member) || a.index - b.index)
    .map(({ member }) => member);
}
