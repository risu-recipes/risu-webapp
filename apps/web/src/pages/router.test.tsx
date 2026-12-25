import type { RouteObject } from "react-router";
import type { RouteFrame } from "../components/layouts/appShell";
import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { decideAccess } from "../utils/auth/accessRules";
import { routes } from "./router";

const instance = { needsSetup: false, publicContent: true };

/** An address for every page of the app, with something in place of each parameter */
const addresses = (table: RouteObject[]): string[] =>
  table.flatMap(({ path, children = [] }) => [...(path?.startsWith("/") ? [path.replace(/:\w+/g, "x").replace("*", "x")] : []), ...addresses(children)]);

const visitorMayOpen = (pathname: string) => {
  const decision = decideAccess({ pathname, fullPath: pathname, returnTo: null, isAuthLoading: false, user: null, isBanned: false, instance });
  return !(decision.kind === "redirect" && decision.to.startsWith("/login"));
};

describe("the pages of the app", () => {
  // Fails for a new page until someone has decided: a page for visitors goes into this list, any other into the access rules
  it("open for visitors only where they were meant to", () => {
    expect(addresses(routes).filter(visitorMayOpen).sort()).toEqual([
      "/",
      "/collections",
      "/collections/x",
      "/community/x",
      "/connect/error",
      "/discover",
      "/forgot-password",
      "/login",
      "/login/2fa",
      "/recipe/x",
      "/recipe/x/cook",
      "/register",
      "/reset-password/x",
      "/s/x",
      "/s/x/cook",
      "/settings",
      "/setup",
      "/u/x",
    ]);
  });

  it("have the tab bar only where the main navigation leads", () => {
    const hasTabBar = (pathname: string) => matchRoutes(routes, pathname)?.some(({ route }) => (route.handle as RouteFrame | undefined)?.hasTabBar) ?? false;
    expect(addresses(routes).filter(hasTabBar)).toEqual(["/", "/discover", "/meal-plan", "/shopping-list", "/settings", "/notifications"]);
  });
});
