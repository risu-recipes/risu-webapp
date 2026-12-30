import type { PublicInstance } from "@risu/shared/instance";
import type { PublicUser } from "@risu/shared/user";
import { isAdmin } from "@risu/shared/user";

/** These stay reachable when everything else is closed */
const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/setup"];

const USER_ONLY_PATHS = ["/what-can-i-cook", "/meal-plan", "/shopping-list", "/add-recipe", "/edit", "/ai-chat", "/connect", "/household", "/notifications", "/communities", "/admin"];

/** Settings are open to visitors (theme, language); every page below them needs an account */
const SETTINGS_PAGE = /^\/settings\/./;

/** A public collection is open to visitors, changing one is not */
const COLLECTION_EDIT = /^\/collections\/[^/]+\/edit\/?$/;

/** Anyone else signed in is sent to the start page */
const ADMIN_PATHS = ["/admin"];

/** Decodes and lowercases the path as the router does, or "/%61dmin/users" would get past the guards */
function routedPath(pathname: string): string {
  try {
    return pathname.split("/").map((part) => decodeURIComponent(part).replace(/\//g, "%2F")).join("/").toLowerCase();
  } catch {
    // Not decodable: the router takes it as it is
    return pathname.toLowerCase();
  }
}

function isUnder(pathname: string, base: string): boolean {
  const path = routedPath(pathname);
  return path === base || path.startsWith(`${base}/`);
}

/** Opens for everyone with the link, whatever the instance allows visitors */
export function isSharedPath(pathname: string): boolean {
  return isUnder(pathname, "/s");
}

/** Opened by another server's admin; it only explains the link */
function isCommunityInvitePath(pathname: string): boolean {
  return isUnder(pathname, "/community");
}

/** Standalone pages an AI app sends people to, without the app's navigation */
export function isConnectPath(pathname: string): boolean {
  return isUnder(pathname, "/connect");
}

/** Anyone sent back from the authorization step can read it */
const CONNECT_ERROR_PATH = "/connect/error";

export function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.some((base) => isUnder(pathname, base)) || isUnder(pathname, "/reset-password");
}

export function isUserOnlyPath(pathname: string): boolean {
  const path = routedPath(pathname);
  return SETTINGS_PAGE.test(path) || COLLECTION_EDIT.test(path) || USER_ONLY_PATHS.some((base) => isUnder(pathname, base));
}

export function isAdminPath(pathname: string): boolean {
  return ADMIN_PATHS.some((base) => isUnder(pathname, base));
}

// Any origin works as the base: only whether the path keeps it matters
const probeOrigin = "https://app.invalid";

/** Anything that could leave the site gives null */
export function safeReturnPath(raw: string | null | undefined): string | null {
  // Browsers drop tabs and newlines from addresses, so "/\t/evil.example" would become "//evil.example"
  // eslint-disable-next-line no-control-regex
  if (!raw || !raw.startsWith("/") || raw.includes("\\") || /[\u0000-\u001F\u007F]/.test(raw)) return null;
  try {
    return new URL(raw, probeOrigin).origin === probeOrigin ? raw : null;
  } catch {
    return null;
  }
}

function withReturnTo(path: string, returnTo?: string | null): string {
  const target = safeReturnPath(returnTo);
  return target && target !== "/" ? `${path}?returnTo=${encodeURIComponent(target)}` : path;
}

export function loginPath(returnTo?: string | null, inviteToken?: string): string {
  const path = withReturnTo("/login", returnTo);
  return inviteToken ? `${path}${path.includes("?") ? "&" : "?"}invite=${encodeURIComponent(inviteToken)}` : path;
}

export function twoFactorPath(returnTo?: string | null): string {
  return withReturnTo("/login/2fa", returnTo);
}

export type AccessDecision = { kind: "wait" } | { kind: "allow" } | { kind: "redirect"; to: string } | { kind: "failed" };

interface AccessInput {
  pathname: string;
  fullPath: string;
  /** What the login page was told to return to, used when a signed-in user lands on an auth page */
  returnTo: string | null;
  isAuthLoading: boolean;
  user: PublicUser | null;
  isBanned: boolean;
  /** The session could not be read, so whether this is a visitor is unknown */
  loadFailed?: boolean;
  /** Null while unknown, so nothing is decided yet */
  instance: Pick<PublicInstance, "needsSetup" | "publicContent"> | null;
}

export function decideAccess({ pathname, fullPath, returnTo, isAuthLoading, user, isBanned, loadFailed, instance }: AccessInput): AccessDecision {
  const path = routedPath(pathname);
  if (isAuthLoading) return { kind: "wait" };
  if (instance?.needsSetup && path !== "/setup") return { kind: "redirect", to: "/setup" };

  if (user) {
    // Setup keeps its own redirect. A reset link works for its account, whoever is signed in here
    if (isAuthPath(pathname) && path !== "/setup" && !isUnder(pathname, "/reset-password")) return { kind: "redirect", to: safeReturnPath(returnTo) ?? "/" };
    if (isAdminPath(pathname) && !isAdmin(user)) return { kind: "redirect", to: "/" };
    return { kind: "allow" };
  }

  if (isBanned) {
    return path === "/login" ? { kind: "allow" } : { kind: "redirect", to: "/login" };
  }
  if (isAuthPath(pathname) || isSharedPath(pathname) || isCommunityInvitePath(pathname) || path === CONNECT_ERROR_PATH) return { kind: "allow" };
  // Visitor mode would look like being signed out, so the failure is shown instead
  if (loadFailed) return { kind: "failed" };
  if (!instance) return { kind: "wait" };
  if (!instance.publicContent || isUserOnlyPath(pathname)) return { kind: "redirect", to: loginPath(fullPath) };
  // Without an account there is no recipe list of one's own, so Discover is the start page
  if (path === "/") return { kind: "redirect", to: "/discover" };
  return { kind: "allow" };
}
