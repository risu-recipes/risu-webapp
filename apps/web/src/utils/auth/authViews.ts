import type { PublicInstance } from "@risu/shared/instance";

type LoginInstance = Pick<PublicInstance, "passwordLogin" | "needsSetup" | "emailEnabled" | "publicContent" | "registration" | "oidcProviders">;

export type RegisterHint = "link" | "inviteOnly" | "closed";

export interface LoginView {
  showPasswordForm: boolean;
  showProviders: boolean;
  /** "Forgot password?" link; without email the page tells people to ask the admin instead */
  showForgotLink: boolean;
  showAdminResetHint: boolean;
  showBrowseLink: boolean;
  /** How the page talks about creating an account */
  registerHint: RegisterHint;
}

/**
 * What the login page offers on this instance; `hasInvite` is an invite link in the address.
 * Closed registration wins over an invite, because the server refuses every sign-up then.
 */
export function loginView(instance: LoginInstance, hasInvite: boolean): LoginView {
  const registerHint: RegisterHint =
    instance.registration === "closed" ? "closed" : instance.registration === "open" || hasInvite ? "link" : "inviteOnly";
  return {
    showPasswordForm: instance.passwordLogin,
    showProviders: instance.oidcProviders.length > 0,
    showForgotLink: instance.passwordLogin && instance.emailEnabled,
    showAdminResetHint: instance.passwordLogin && !instance.emailEnabled,
    showBrowseLink: instance.publicContent,
    registerHint,
  };
}

export type InviteState = "none" | "loading" | "valid" | "invalid";

export type RegisterMode =
  /** An invite is being checked */
  | "loading" |
  /** Anyone may register */
  "open" |
  /** A valid invite in the address */
  "invite" |
  /** The invite in the address is used up, expired or revoked */
  "inviteInvalid" |
  /** Registration needs an invite and there is none */
  "inviteOnly" |
  "closed";

/**
 * Which registration page to show: closed registration first (the server takes no invite then),
 * then an invite in the address, then the instance's mode.
 */
export function registerMode(registration: PublicInstance["registration"], invite: InviteState): RegisterMode {
  if (registration === "closed") return "closed";
  if (invite === "loading") return "loading";
  if (invite === "valid") return "invite";
  if (invite === "invalid") return "inviteInvalid";
  return registration === "open" ? "open" : "inviteOnly";
}
