import type { BanFields } from "../utils/auth/banDetails";
import { inviteHeader } from "@risu/shared/admin";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { loginPath } from "../utils/auth/accessRules";
import { banDetailsOf, BannedUserError } from "../utils/auth/banDetails";
import { ApiRequestError, reportSessionRejected, toRequestError } from "./client";

const authClient = createAuthClient({ plugins: [twoFactorClient()] });

interface AuthResult<T> {
  data: T | null;
  error: { status: number; message?: string; code?: string; retryAfter?: unknown } | null;
}

/** Better Auth answers with `{data, error}`; this makes it throw the same error as the rest of the API */
function unwrap<T>({ data, error }: AuthResult<T>): T {
  if (error) {
    // Like `request`: a refusal may mean the session ended elsewhere
    if (error.status === 401 || error.status === 403) reportSessionRejected();
    throw toRequestError(error.status, { message: error.message, code: error.code, retryAfter: error.retryAfter });
  }
  if (data === null) {
    throw new ApiRequestError(0, "network", "The server could not be reached");
  }
  return data;
}

export type SignInResult = { twoFactorRequired: boolean };

export async function signInWithEmail(email: string, password: string): Promise<SignInResult> {
  const result = await authClient.signIn.email({ email, password });
  if (result.error?.code === "BANNED_USER") {
    throw new BannedUserError(result.error.message ?? "This account is suspended", banDetailsOf(result.error as BanFields));
  }
  const data = unwrap(result) as { twoFactorRedirect?: boolean };
  return { twoFactorRequired: data.twoFactorRedirect === true };
}

/** The second step of a sign-in that answered `twoFactorRequired`; a backup code works in place of the app's code */
export async function verifyTwoFactor(code: string, kind: "totp" | "backup"): Promise<void> {
  const body = { code: code.trim() };
  unwrap(kind === "totp" ? await authClient.twoFactor.verifyTotp(body) : await authClient.twoFactor.verifyBackupCode(body));
}

export async function signUpWithEmail(input: { name: string; username: string; email: string; password: string }, inviteToken?: string): Promise<void> {
  const fetchOptions = inviteToken ? { headers: { [inviteHeader]: inviteToken } } : undefined;
  try {
    unwrap(await authClient.signUp.email(input, fetchOptions));
  } catch (error) {
    // A closed registration and a missing or wrong invite are both a plain 403 without a code
    if (error instanceof ApiRequestError && error.status === 403 && !error.code) {
      throw new ApiRequestError(403, "INVITE_REQUIRED", error.message);
    }
    throw error;
  }
}

/**
 * Starts a login at an OIDC provider; the browser leaves for the provider's page. A failure comes back
 * to the login page with `?error=`, keeping the way back and the invite for another try.
 */
export async function signInWithProvider(providerId: string, inviteToken?: string, returnTo = "/"): Promise<void> {
  const origin = window.location.origin;
  const fetchOptions = inviteToken ? { headers: { [inviteHeader]: inviteToken } } : undefined;
  const errorCallbackURL = `${origin}${loginPath(returnTo, inviteToken)}`;
  unwrap(await authClient.signIn.social({ provider: providerId, callbackURL: `${origin}${returnTo}`, errorCallbackURL }, fetchOptions));
}

export async function signOutOfSession(): Promise<void> {
  unwrap(await authClient.signOut());
}

/** The mailed link leads to `/reset-password/:token` (the server builds it) */
export async function requestPasswordReset(email: string): Promise<void> {
  unwrap(await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reset-password` }));
}

/** Sets a new password from a reset link; the token comes from the address */
export async function resetPassword(token: string, newPassword: string): Promise<void> {
  unwrap(await authClient.resetPassword({ token, newPassword }));
}

/** Mails the link that verifies the address again; it leads back to the account page. The server allows a few per address and hour */
export async function sendVerificationEmail(email: string): Promise<void> {
  unwrap(await authClient.sendVerificationEmail({ email, callbackURL: "/settings/account" }));
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  unwrap(await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true }));
}

/**
 * The server wants proof of identity: the current password for an account with one, else a session
 * that is not older than 10 minutes (it answers `REAUTH_REQUIRED` otherwise).
 */
export async function changeEmail(newEmail: string, currentPassword?: string): Promise<void> {
  // The client's types do not know the field the server added
  unwrap(await authClient.changeEmail({ newEmail, ...(currentPassword ? { currentPassword } : {}) } as { newEmail: string }));
}

export interface TwoFactorSetup {
  /** The `otpauth://` link for the QR code */
  totpURI: string;
  backupCodes: string[];
}

/** Starts setting up 2FA: hands out the secret and the backup codes; it is on once `confirmTwoFactor` accepts a code */
export async function startTwoFactor(password: string): Promise<TwoFactorSetup> {
  const data = unwrap(await authClient.twoFactor.enable({ password }));
  if (data.method !== "totp") throw new ApiRequestError(0, "network", "The server did not start an authenticator set-up");
  return { totpURI: data.totpURI, backupCodes: data.backupCodes };
}

export async function confirmTwoFactor(code: string): Promise<void> {
  unwrap(await authClient.twoFactor.verifyTotp({ code: code.trim() }));
}

export async function turnOffTwoFactor(password: string): Promise<void> {
  unwrap(await authClient.twoFactor.disable({ password }));
}

/** Replaces the backup codes; the old ones stop working */
export async function newBackupCodes(password: string): Promise<string[]> {
  return unwrap(await authClient.twoFactor.generateBackupCodes({ password })).backupCodes;
}

export interface LinkedAccount {
  id: string;
  /** `credential` is the password login, anything else a provider */
  providerId: string;
  accountId: string;
}

export async function listLinkedAccounts(): Promise<LinkedAccount[]> {
  return unwrap(await authClient.listAccounts()).map(({ id, providerId, accountId }) => ({ id, providerId, accountId }));
}

/** Leaves for the provider's page to link it to the signed-in account */
export async function linkProvider(providerId: string): Promise<void> {
  const callbackURL = `${window.location.origin}/settings/account/linked`;
  unwrap(await authClient.linkSocial({ provider: providerId, callbackURL, errorCallbackURL: callbackURL }));
}

/**
 * `id` is the id of the linked account (`LinkedAccount.id`), not the provider's. Like `changeEmail`, it needs the
 * current password for an account with one, else a session from the last 10 minutes (`REAUTH_REQUIRED`).
 */
export async function unlinkProvider(id: string, currentPassword?: string): Promise<void> {
  // The client's types do not know the field the server added
  unwrap(await authClient.unlinkAccount({ accountId: id, ...(currentPassword ? { currentPassword } : {}) } as { accountId: string }));
}

export interface SessionInfo {
  id: string;
  token: string;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
}

const toSessionInfo = ({ id, token, userAgent, createdAt, updatedAt }: {
  id: string;
  token: string;
  userAgent?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}): SessionInfo => ({
  id,
  token,
  userAgent: userAgent ?? null,
  createdAt: new Date(createdAt).toISOString(),
  updatedAt: new Date(updatedAt).toISOString(),
});

/** The signed-in sessions of the account and which one this browser uses */
export async function listSessions(): Promise<{ sessions: SessionInfo[]; currentId: string | null }> {
  const [sessions, current] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
  return { sessions: unwrap(sessions).map(toSessionInfo), currentId: current.data?.session.id ?? null };
}

export async function revokeSession(token: string): Promise<void> {
  unwrap(await authClient.revokeSession({ token }));
}

export async function revokeOtherSessions(): Promise<void> {
  unwrap(await authClient.revokeOtherSessions());
}
