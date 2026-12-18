import { deletedUsername, normalizeUsername, usernameFromName, usernameIssue, usernameSchema } from "./username";

describe("usernameIssue", () => {
  it("accepts lowercase letters, digits, _ and -", () => {
    for (const name of ["anna", "jan_n", "mia-2", "007", "a".repeat(30)]) {
      expect(usernameIssue(name)).toBe("");
    }
  });

  it("names what is wrong", () => {
    expect(usernameIssue("ab")).toBe("tooShort");
    expect(usernameIssue("a".repeat(31))).toBe("tooLong");
    expect(usernameIssue("-anna")).toBe("invalid");
    expect(usernameIssue("_anna")).toBe("invalid");
    expect(usernameIssue("anna weber")).toBe("invalid");
    expect(usernameIssue("Anna")).toBe("invalid");
    expect(usernameIssue("jürgen")).toBe("invalid");
  });

  it("refuses reserved names, among them the app's paths and the deleted user", () => {
    for (const name of ["admin", "api", "settings", "u", "s", "meal-plan", "login", deletedUsername]) {
      expect(usernameIssue(name), name).toBe(name.length < 3 ? "tooShort" : "reserved");
    }
  });
});

describe("usernameSchema", () => {
  it("trims and lower-cases before checking", () => {
    expect(usernameSchema.parse("  Anna_W ")).toBe("anna_w");
    expect(normalizeUsername(" MIA ")).toBe("mia");
  });

  it("fails with a message for a bad or reserved name", () => {
    expect(usernameSchema.safeParse("a b").success).toBe(false);
    expect(usernameSchema.safeParse("Admin").success).toBe(false);
  });
});

describe("usernameFromName", () => {
  it("turns a name into a username", () => {
    expect(usernameFromName("Anna Weber")).toBe("anna-weber");
    expect(usernameFromName("Jürgen Müller-Straße")).toBe("juergen-mueller-strasse");
    expect(usernameFromName("Chloé  O'Brien")).toBe("chloe-o-brien");
    expect(usernameFromName("  -Leo- ")).toBe("leo");
    expect(usernameFromName("jan_n")).toBe("jan_n");
  });

  it("prefixes short ones and gives up on names without usable letters", () => {
    expect(usernameFromName("Li")).toBe("user-li");
    expect(usernameFromName("李小龙")).toBe("");
    expect(usernameFromName("!!!")).toBe("");
  });

  it("stays within the length limit and never ends on a separator", () => {
    const made = usernameFromName(`${"a".repeat(29)} b`);
    expect(made).toBe("a".repeat(29));
    expect(usernameIssue(usernameFromName("x".repeat(80)))).toBe("");
  });
});
