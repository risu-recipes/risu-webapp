import { acceptHouseholdInviteSchema, createHouseholdInviteSchema, createHouseholdSchema, householdInviteeSearchSchema, inviteeSearchTerm, updateHouseholdSchema } from "./household";

describe("createHouseholdSchema", () => {
  it("trims the name and accepts an IANA time zone", () => {
    expect(createHouseholdSchema.parse({ name: " Home ", timezone: "Europe/Berlin" })).toEqual({ name: "Home", timezone: "Europe/Berlin" });
  });

  it("rejects empty or long names and unknown time zones", () => {
    expect(createHouseholdSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(createHouseholdSchema.safeParse({ name: "a".repeat(51) }).success).toBe(false);
    expect(createHouseholdSchema.safeParse({ name: "Home", timezone: "Mars/Olympus" }).success).toBe(false);
  });
});

describe("updateHouseholdSchema", () => {
  it("needs at least one field", () => {
    expect(updateHouseholdSchema.safeParse({}).success).toBe(false);
    expect(updateHouseholdSchema.safeParse({ timezone: "UTC" }).success).toBe(true);
  });
});

describe("createHouseholdInviteSchema", () => {
  it("allows no target, one target, but not both", () => {
    expect(createHouseholdInviteSchema.safeParse({}).success).toBe(true);
    expect(createHouseholdInviteSchema.safeParse({ email: "a@example.com" }).success).toBe(true);
    expect(createHouseholdInviteSchema.safeParse({ userId: "u1", email: "a@example.com" }).success).toBe(false);
    expect(createHouseholdInviteSchema.safeParse({ username: "mia", email: "a@example.com" }).success).toBe(false);
    expect(createHouseholdInviteSchema.safeParse({ username: "mia", userId: "u1" }).success).toBe(false);
  });

  it("takes a username as typed: trimmed and lower-cased", () => {
    expect(createHouseholdInviteSchema.parse({ username: "  Mia " })).toEqual({ username: "mia" });
    expect(createHouseholdInviteSchema.safeParse({ username: "   " }).success).toBe(false);
  });

  it("limits the lifetime to 30 days", () => {
    expect(createHouseholdInviteSchema.safeParse({ expiresInDays: 30 }).success).toBe(true);
    expect(createHouseholdInviteSchema.safeParse({ expiresInDays: 31 }).success).toBe(false);
  });
});

describe("householdInviteeSearchSchema", () => {
  it("trims, drops a leading @ and lower-cases the query", () => {
    expect(householdInviteeSearchSchema.parse({ query: " @Mi " })).toEqual({ query: "mi" });
    expect(inviteeSearchTerm("  Anna B ")).toBe("anna b");
  });

  it("needs 2 characters after cleaning", () => {
    expect(householdInviteeSearchSchema.safeParse({ query: "m" }).success).toBe(false);
    expect(householdInviteeSearchSchema.safeParse({ query: "@m " }).success).toBe(false);
    expect(householdInviteeSearchSchema.safeParse({}).success).toBe(false);
    expect(householdInviteeSearchSchema.safeParse({ query: "a".repeat(101) }).success).toBe(false);
  });
});

describe("acceptHouseholdInviteSchema", () => {
  it("only takes confirm: true", () => {
    expect(acceptHouseholdInviteSchema.safeParse({ confirm: true }).success).toBe(true);
    expect(acceptHouseholdInviteSchema.safeParse({ confirm: false }).success).toBe(false);
    expect(acceptHouseholdInviteSchema.safeParse({}).success).toBe(false);
  });
});
