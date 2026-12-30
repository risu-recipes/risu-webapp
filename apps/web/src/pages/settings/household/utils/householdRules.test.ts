import type { Household, HouseholdMember } from "@risu/shared/household";
import { noDietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import { describe, expect, it } from "vitest";
import { canManageMember, leaveOutcome, sortMembers } from "./householdRules";

const member = (userId: string, role: HouseholdMember["role"] = "member"): HouseholdMember => ({ userId, username: userId, displayName: userId, avatarUrl: null, role, dietaryNeeds: noDietaryNeeds, joinedAt: "2026-03-03T00:00:00.000Z" });
const household = (role: Household["role"], members: HouseholdMember[]): Household => ({ id: "h1", name: "Home", createdAt: "2026-03-03T00:00:00.000Z", role, members });

describe("leaveOutcome", () => {
  it("makes a manager with other members hand over first", () => {
    expect(leaveOutcome(household("manager", [member("a", "manager"), member("b")]))).toBe("handOverFirst");
  });

  it("deletes the household when the last member leaves", () => {
    expect(leaveOutcome(household("manager", [member("a", "manager")]))).toBe("deletesHousehold");
  });

  it("lets a member leave", () => {
    expect(leaveOutcome(household("member", [member("a", "manager"), member("b")]))).toBe("leaves");
  });
});

describe("canManageMember", () => {
  const members = [member("a", "manager"), member("b")];

  it("lets a manager manage others but not themselves", () => {
    expect(canManageMember(household("manager", members), members[1], "a")).toBe(true);
    expect(canManageMember(household("manager", members), members[0], "a")).toBe(false);
  });

  it("gives plain members no rights", () => {
    expect(canManageMember(household("member", members), members[0], "b")).toBe(false);
  });
});

describe("sortMembers", () => {
  it("puts the viewer first, then the manager, then the others in server order", () => {
    const sorted = sortMembers([member("a", "manager"), member("b"), member("c"), member("d")], "c");
    expect(sorted.map((m) => m.userId)).toEqual(["c", "a", "b", "d"]);
  });
});
