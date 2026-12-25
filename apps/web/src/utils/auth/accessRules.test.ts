import { describe, expect, it } from "vitest";
import { decideAccess, isAdminPath, isAuthPath, isConnectPath, isSharedPath, isUserOnlyPath, loginPath, safeReturnPath, twoFactorPath } from "./accessRules";

const user = { id: "u1" } as never;
const base = { fullPath: "/", returnTo: null, isAuthLoading: false, user: null, isBanned: false, instance: { needsSetup: false, publicContent: true } };
const decide = (pathname: string, overrides: Partial<Parameters<typeof decideAccess>[0]> = {}) =>
  decideAccess({ ...base, pathname, fullPath: pathname, ...overrides });

describe("path kinds", () => {
  it("knows the auth pages", () => {
    expect(isAuthPath("/login")).toBe(true);
    expect(isAuthPath("/login/2fa")).toBe(true);
    expect(isAuthPath("/reset-password/abc")).toBe(true);
    expect(isAuthPath("/settings")).toBe(false);
    expect(isAuthPath("/loginx")).toBe(false);
  });

  it("knows the pages that need an account", () => {
    expect(isUserOnlyPath("/shopping-list")).toBe(true);
    expect(isUserOnlyPath("/edit/abc")).toBe(true);
    expect(isUserOnlyPath("/recipe/abc")).toBe(false);
    expect(isUserOnlyPath("/settings")).toBe(false);
    expect(isUserOnlyPath("/settings/")).toBe(false);
    expect(isUserOnlyPath("/settings/nutrition")).toBe(true);
    expect(isUserOnlyPath("/settings/account")).toBe(true);
    expect(isUserOnlyPath("/collections/abc")).toBe(false);
    expect(isUserOnlyPath("/collections/abc/edit")).toBe(true);
    expect(isUserOnlyPath("/settings/api-keys")).toBe(true);
    expect(isUserOnlyPath("/settings/account/devices")).toBe(true);
    expect(isUserOnlyPath("/admin/users")).toBe(true);
    expect(isUserOnlyPath("/settings/household")).toBe(true);
    expect(isUserOnlyPath("/household/join")).toBe(true);
    expect(isUserOnlyPath("/u/abc")).toBe(false);
    expect(isUserOnlyPath("/notifications")).toBe(true);
    expect(isUserOnlyPath("/settings/api-keys")).toBe(true);
    expect(isUserOnlyPath("/settings/shared-links")).toBe(true);
    expect(isUserOnlyPath("/connect")).toBe(true);
  });

  it("knows the pages for connecting an AI", () => {
    expect(isConnectPath("/connect")).toBe(true);
    expect(isConnectPath("/connect/error")).toBe(true);
    expect(isConnectPath("/connections")).toBe(false);
  });

  it("knows the shared recipe pages", () => {
    expect(isSharedPath("/s/abc")).toBe(true);
    expect(isSharedPath("/s/abc/cook")).toBe(true);
    expect(isSharedPath("/settings")).toBe(false);
    expect(isSharedPath("/shopping-list")).toBe(false);
  });

  it("opens cook mode of a shared recipe signed out and signed in", () => {
    expect(decide("/s/abc/cook", { instance: { needsSetup: false, publicContent: false } })).toEqual({ kind: "allow" });
    expect(decide("/s/abc/cook", { user })).toEqual({ kind: "allow" });
  });

  it("knows a page whatever the case of its path, as the router does", () => {
    expect(isAuthPath("/Login/2FA")).toBe(true);
    expect(isUserOnlyPath("/Shopping-List")).toBe(true);
    expect(isUserOnlyPath("/SETTINGS/account")).toBe(true);
    expect(isUserOnlyPath("/Settings")).toBe(false);
    expect(isUserOnlyPath("/Collections/abc/EDIT")).toBe(true);
    expect(isConnectPath("/Connect")).toBe(true);
    expect(isSharedPath("/S/abc")).toBe(true);
    expect(isAdminPath("/Admin/users")).toBe(true);
    expect(isAdminPath("/Administrator")).toBe(false);
  });

  it("knows the pages for admins", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/invites")).toBe(true);
    expect(isAdminPath("/administrator")).toBe(false);
    expect(isAdminPath("/settings")).toBe(false);
  });
});

describe("safeReturnPath", () => {
  it("keeps paths of the app", () => {
    expect(safeReturnPath("/recipe/1?x=2")).toBe("/recipe/1?x=2");
  });

  it("drops anything that could leave the site", () => {
    expect(safeReturnPath("https://evil.example")).toBeNull();
    expect(safeReturnPath("//evil.example")).toBeNull();
    expect(safeReturnPath("/\\evil.example")).toBeNull();
    expect(safeReturnPath("")).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
  });

  it("drops control characters, which browsers strip into a way off the site", () => {
    expect(safeReturnPath("/\t/evil.example")).toBeNull();
    expect(safeReturnPath("/\n/evil.example")).toBeNull();
    expect(safeReturnPath("/recipe/1\u0000")).toBeNull();
    expect(safeReturnPath("/recipe/1\u007F")).toBeNull();
  });

  it("keeps only paths that stay on this origin", () => {
    expect(safeReturnPath("/%2F/evil.example")).toBe("/%2F/evil.example");
    expect(safeReturnPath("/recipe/1#steps")).toBe("/recipe/1#steps");
  });
});

describe("loginPath", () => {
  it("carries the page to return to", () => {
    expect(loginPath("/shopping-list?a=1")).toBe("/login?returnTo=%2Fshopping-list%3Fa%3D1");
  });

  it("needs no return for the start page or a bad address", () => {
    expect(loginPath("/")).toBe("/login");
    expect(loginPath("//x")).toBe("/login");
    expect(loginPath()).toBe("/login");
  });

  it("keeps an invite", () => {
    expect(loginPath("/recipe/1", "tok en")).toBe("/login?returnTo=%2Frecipe%2F1&invite=tok%20en");
    expect(loginPath("/", "tok")).toBe("/login?invite=tok");
  });
});

describe("twoFactorPath", () => {
  it("keeps the way back to the page the visitor wanted", () => {
    expect(twoFactorPath("/recipe/1")).toBe("/login/2fa?returnTo=%2Frecipe%2F1");
    expect(twoFactorPath(null)).toBe("/login/2fa");
  });
});

describe("decideAccess", () => {
  it("waits while the session is read", () => {
    expect(decide("/", { isAuthLoading: true })).toEqual({ kind: "wait" });
  });

  it("sends everything to the setup of a new instance", () => {
    expect(decide("/", { instance: { needsSetup: true, publicContent: false } })).toEqual({ kind: "redirect", to: "/setup" });
    expect(decide("/setup", { instance: { needsSetup: true, publicContent: false } })).toEqual({ kind: "allow" });
  });

  it("lets a signed-in user through, and away from the login", () => {
    expect(decide("/shopping-list", { user })).toEqual({ kind: "allow" });
    expect(decide("/login", { user })).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/login", { user, returnTo: "/recipe/1" })).toEqual({ kind: "redirect", to: "/recipe/1" });
    expect(decide("/login", { user, returnTo: "//evil" })).toEqual({ kind: "redirect", to: "/" });
  });

  it("shows the failure instead of visitor mode when the session could not be read", () => {
    expect(decide("/", { loadFailed: true })).toEqual({ kind: "failed" });
    expect(decide("/shopping-list", { loadFailed: true })).toEqual({ kind: "failed" });
    expect(decide("/login", { loadFailed: true })).toEqual({ kind: "allow" });
    expect(decide("/s/abc", { loadFailed: true })).toEqual({ kind: "allow" });
    // The invite of a community is read by the admin of another server
    expect(decide("/community/abc", { loadFailed: true })).toEqual({ kind: "allow" });
    expect(decide("/", { loadFailed: true, user })).toEqual({ kind: "allow" });
  });

  it("opens a reset link for a signed-in user too", () => {
    expect(decide("/reset-password/tok-1", { user })).toEqual({ kind: "allow" });
    expect(decide("/forgot-password", { user })).toEqual({ kind: "redirect", to: "/" });
  });

  it("keeps the admin pages for admins", () => {
    expect(decide("/admin/users", { user: { id: "u1", role: "admin" } as never })).toEqual({ kind: "allow" });
    expect(decide("/admin/users", { user: { id: "u1", role: "user" } as never })).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/admin", { user: null, fullPath: "/admin" })).toEqual({ kind: "redirect", to: "/login?returnTo=%2Fadmin" });
  });

  it("lets visitors browse public content when the instance allows it", () => {
    expect(decide("/discover")).toEqual({ kind: "allow" });
    expect(decide("/settings")).toEqual({ kind: "allow" });
    expect(decide("/recipe/1")).toEqual({ kind: "allow" });
  });

  it("makes Discover the start page of visitors", () => {
    expect(decide("/")).toEqual({ kind: "redirect", to: "/discover" });
    expect(decide("/", { user: { id: "u1", role: "user" } as never })).toEqual({ kind: "allow" });
  });

  it("sends visitors to the login from pages that need an account, with a way back", () => {
    expect(decide("/shopping-list")).toEqual({ kind: "redirect", to: "/login?returnTo=%2Fshopping-list" });
    expect(decide("/communities/key/recipe/r1")).toEqual({ kind: "redirect", to: "/login?returnTo=%2Fcommunities%2Fkey%2Frecipe%2Fr1" });
    expect(decide("/what-can-i-cook/results")).toEqual({ kind: "redirect", to: "/login?returnTo=%2Fwhat-can-i-cook%2Fresults" });
  });

  it("leaves visitors only the auth pages when public content is off", () => {
    const closed = { instance: { needsSetup: false, publicContent: false } };
    expect(decide("/", closed)).toEqual({ kind: "redirect", to: "/login" });
    expect(decide("/recipe/1", closed)).toEqual({ kind: "redirect", to: "/login?returnTo=%2Frecipe%2F1" });
    expect(decide("/register", closed)).toEqual({ kind: "allow" });
  });

  it("opens a shared recipe for visitors even when public content is off", () => {
    expect(decide("/s/abc", { instance: { needsSetup: false, publicContent: false } })).toEqual({ kind: "allow" });
  });

  it("sends visitors from the consent page to the login and back, and shows connect errors to anyone", () => {
    const closed = { instance: { needsSetup: false, publicContent: false } };
    expect(decide("/connect", { ...closed, fullPath: "/connect?request=abc" })).toEqual({ kind: "redirect", to: "/login?returnTo=%2Fconnect%3Frequest%3Dabc" });
    expect(decide("/connect/error", closed)).toEqual({ kind: "allow" });
    expect(decide("/connect", { user })).toEqual({ kind: "allow" });
  });

  it("keeps a banned account at the login", () => {
    expect(decide("/", { isBanned: true })).toEqual({ kind: "redirect", to: "/login" });
    expect(decide("/login", { isBanned: true })).toEqual({ kind: "allow" });
  });

  it("guards a path with encoded letters like the page it opens, as the router decodes it", () => {
    const normalUser = { user: { id: "u1", role: "user" } as never };
    expect(decide("/%61dmin/users", normalUser)).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/%41dmin", normalUser)).toEqual({ kind: "redirect", to: "/" });
    expect(isUserOnlyPath("/meal%2Dplan")).toBe(true);
    expect(isUserOnlyPath("/%73ettings/account")).toBe(true);
    expect(isUserOnlyPath("/collections/abc/%65dit")).toBe(true);
    // An encoded slash stays part of its name, and what cannot be decoded is compared as it is
    expect(isAdminPath("/admin%2Fusers")).toBe(false);
    expect(isAdminPath("/admin/%E0%A4%A")).toBe(true);
    expect(isAdminPath("/%61dmin/%")).toBe(false);
  });

  it("guards a path typed with capital letters like the page it opens, as the router does not mind the case", () => {
    const closed = { instance: { needsSetup: false, publicContent: false } };
    const normalUser = { user: { id: "u1", role: "user" } as never };
    expect(decide("/Admin/users", normalUser)).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/ADMIN", normalUser)).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/Login", { user })).toEqual({ kind: "redirect", to: "/" });
    expect(decide("/Reset-Password/tok-1", { user })).toEqual({ kind: "allow" });
    expect(decide("/Meal-plan")).toEqual({ kind: "redirect", to: "/login?returnTo=%2FMeal-plan" });
    expect(decide("/Settings/account")).toEqual({ kind: "redirect", to: "/login?returnTo=%2FSettings%2Faccount" });
    expect(decide("/Shopping-list")).toEqual({ kind: "redirect", to: "/login?returnTo=%2FShopping-list" });
    expect(decide("/Collections/abc/Edit")).toEqual({ kind: "redirect", to: "/login?returnTo=%2FCollections%2Fabc%2FEdit" });
    expect(decide("/Settings")).toEqual({ kind: "allow" });
    expect(decide("/S/AbC", closed)).toEqual({ kind: "allow" });
    expect(decide("/Connect/Error", closed)).toEqual({ kind: "allow" });
    expect(decide("/Register", closed)).toEqual({ kind: "allow" });
    expect(decide("/Login", { isBanned: true })).toEqual({ kind: "allow" });
    expect(decide("/Setup", { instance: { needsSetup: true, publicContent: false } })).toEqual({ kind: "allow" });
  });

  it("waits for the instance before judging a visitor's page", () => {
    expect(decide("/", { instance: null })).toEqual({ kind: "wait" });
    expect(decide("/login", { instance: null })).toEqual({ kind: "allow" });
  });
});
