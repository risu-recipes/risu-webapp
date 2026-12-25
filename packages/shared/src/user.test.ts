import { isAdmin, preferencesSchema, shownName, timeZoneName } from "./user";

describe("isAdmin", () => {
  it("is true only for the admin role", () => {
    expect(isAdmin({ role: "admin" })).toBe(true);
    expect(isAdmin({ role: "user" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

describe("shownName", () => {
  it("prefers the display name", () => {
    expect(shownName({ displayName: "Ada L.", name: "Ada", username: "ada", email: "ada@example.com" })).toBe("Ada L.");
  });

  it("falls back to the name, then the username, then the email", () => {
    expect(shownName({ displayName: " ", name: "Ada" })).toBe("Ada");
    expect(shownName({ displayName: null, name: " ", username: "ada" })).toBe("ada");
    expect(shownName({ displayName: null, name: "", email: "ada@example.com" })).toBe("ada@example.com");
  });

  it("is empty when nothing is known", () => {
    expect(shownName({ displayName: null })).toBe("");
  });
});

describe("timeZoneName", () => {
  it("gives the one name of a zone for every spelling", () => {
    expect(timeZoneName("Europe/Berlin")).toBe("Europe/Berlin");
    expect(timeZoneName("europe/berlin")).toBe("Europe/Berlin");
    expect(timeZoneName("AMERICA/los_angeles")).toBe("America/Los_Angeles");
    expect(timeZoneName("utc")).toBe("UTC");
  });

  it("knows no made-up zone and no bare offset", () => {
    expect(timeZoneName("Mars/Base")).toBeNull();
    expect(timeZoneName("")).toBeNull();
    expect(timeZoneName("+01:00")).toBeNull();
    expect(timeZoneName("-0330")).toBeNull();
    expect(preferencesSchema.safeParse({ timezone: "+01:00" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ timezone: "europe/berlin" }).success).toBe(true);
  });
});
