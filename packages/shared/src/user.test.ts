import { isAdmin, shownName } from "./user";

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
