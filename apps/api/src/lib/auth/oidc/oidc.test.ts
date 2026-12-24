import { describe, expect, it } from "bun:test";
import { genericOAuthConfigs, mayOidcSignUp, oidcProviderIdOf, roleForGroups } from "./oidc";
import { groupsOfLogin, parseGroups, recordGroups, runInOidcScope } from "./oidcScope";

describe("mayOidcSignUp", () => {
  const closedProvider = { allow_sign_up: false };

  it("lets a provider with allow_sign_up in whatever the registration mode", () => {
    for (const registration of ["open", "invite", "closed"] as const) {
      expect(mayOidcSignUp({ provider: { allow_sign_up: true }, registration, hasValidInvite: false })).toBe(true);
    }
  });

  it("follows the registration mode otherwise", () => {
    expect(mayOidcSignUp({ provider: closedProvider, registration: "open", hasValidInvite: false })).toBe(true);
    expect(mayOidcSignUp({ provider: closedProvider, registration: "invite", hasValidInvite: false })).toBe(false);
    expect(mayOidcSignUp({ provider: closedProvider, registration: "invite", hasValidInvite: true })).toBe(true);
    expect(mayOidcSignUp({ provider: closedProvider, registration: "closed", hasValidInvite: false })).toBe(false);
    expect(mayOidcSignUp({ provider: closedProvider, registration: "closed", hasValidInvite: true })).toBe(false);
  });
});

describe("roleForGroups", () => {
  it("maps membership to a role", () => {
    expect(roleForGroups("admins", ["staff", "admins"])).toBe("admin");
    expect(roleForGroups("admins", ["staff"])).toBe("user");
    expect(roleForGroups("admins", [])).toBe("user");
  });

  it("leaves roles alone without an admin group or without a claim", () => {
    expect(roleForGroups("", ["admins"])).toBeUndefined();
    expect(roleForGroups("admins", undefined)).toBeUndefined();
  });
});

describe("oidcProviderIdOf", () => {
  it("reads the provider from a callback request only", () => {
    expect(oidcProviderIdOf({ path: "/callback/:id", params: { id: "authentik" } })).toBe("authentik");
    expect(oidcProviderIdOf({ path: "/sign-up/email", params: {} })).toBeUndefined();
    expect(oidcProviderIdOf(null)).toBeUndefined();
  });
});

describe("genericOAuthConfigs", () => {
  it("turns the configured providers into plugin settings with PKCE", () => {
    const [config] = genericOAuthConfigs([
      { id: "sso", name: "SSO", discovery_url: "https://sso.example.com/.well-known/openid-configuration", client_id: "c", client_secret: "s", scopes: ["openid", "email"], allow_sign_up: false, trust_email: false, admin_group: "", icon: "" },
    ]);
    expect(config).toMatchObject({ providerId: "sso", name: "SSO", discoveryUrl: "https://sso.example.com/.well-known/openid-configuration", clientId: "c", clientSecret: "s", scopes: ["openid", "email"], pkce: true });
  });
});

describe("the groups of a login", () => {
  it("are parsed from a list, a single string or nothing usable", () => {
    expect(parseGroups(["a", "b", 3, null])).toEqual(["a", "b"]);
    expect(parseGroups("a")).toEqual(["a"]);
    expect(parseGroups("")).toEqual([]);
    expect(parseGroups({ a: 1 })).toEqual([]);
  });

  it("are kept for the login in progress only", async () => {
    expect(groupsOfLogin()).toBeUndefined();
    recordGroups(["ignored"]);
    await runInOidcScope(async () => {
      expect(groupsOfLogin()).toBeUndefined();
      recordGroups(["a"]);
      await Promise.resolve();
      expect(groupsOfLogin()).toEqual(["a"]);
    });
    expect(groupsOfLogin()).toBeUndefined();
  });
});
