import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  changeEmail,
  changePassword,
  confirmTwoFactor,
  linkProvider,
  listLinkedAccounts,
  listSessions,
  newBackupCodes,
  requestPasswordReset,
  resetPassword,
  revokeOtherSessions,
  revokeSession,
  signInWithEmail,
  signInWithProvider,
  signOutOfSession,
  signUpWithEmail,
  startTwoFactor,
  turnOffTwoFactor,
  unlinkProvider,
  verifyTwoFactor,
} from "./auth";
import { ApiRequestError, onSessionRejected } from "./client";

const mocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signInSocial: vi.fn(),
  signUpEmail: vi.fn(),
  signOut: vi.fn(),
  verifyTotp: vi.fn(),
  verifyBackupCode: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  changePassword: vi.fn(),
  changeEmail: vi.fn(),
  listAccounts: vi.fn(),
  enableTwoFactor: vi.fn(),
  disableTwoFactor: vi.fn(),
  generateBackupCodes: vi.fn(),
  linkSocial: vi.fn(),
  unlinkAccount: vi.fn(),
  listSessions: vi.fn(),
  getSession: vi.fn(),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
}));

vi.mock("better-auth/react", () => ({
  createAuthClient: () => ({
    signIn: { email: mocks.signInEmail, social: mocks.signInSocial },
    signUp: { email: mocks.signUpEmail },
    signOut: mocks.signOut,
    twoFactor: {
      verifyTotp: mocks.verifyTotp,
      verifyBackupCode: mocks.verifyBackupCode,
      enable: mocks.enableTwoFactor,
      disable: mocks.disableTwoFactor,
      generateBackupCodes: mocks.generateBackupCodes,
    },
    requestPasswordReset: mocks.requestPasswordReset,
    resetPassword: mocks.resetPassword,
    changePassword: mocks.changePassword,
    changeEmail: mocks.changeEmail,
    listAccounts: mocks.listAccounts,
    linkSocial: mocks.linkSocial,
    unlinkAccount: mocks.unlinkAccount,
    listSessions: mocks.listSessions,
    getSession: mocks.getSession,
    revokeSession: mocks.revokeSession,
    revokeOtherSessions: mocks.revokeOtherSessions,
  }),
}));
vi.mock("better-auth/client/plugins", () => ({ twoFactorClient: () => ({}) }));

const ok = (data: unknown = {}) => ({ data, error: null });
const fail = (status: number, message: string, code?: string) => ({ data: null, error: { status, message, code } });

describe("auth client", () => {
  beforeEach(() => vi.clearAllMocks());

  describe("signInWithEmail", () => {
    it("signs in", async () => {
      mocks.signInEmail.mockResolvedValue(ok({ user: {} }));
      expect(await signInWithEmail("a@b.c", "pw")).toEqual({ twoFactorRequired: false });
      expect(mocks.signInEmail).toHaveBeenCalledWith({ email: "a@b.c", password: "pw" });
    });

    it("says when a second step is needed", async () => {
      mocks.signInEmail.mockResolvedValue(ok({ twoFactorRedirect: true }));
      expect(await signInWithEmail("a@b.c", "pw")).toEqual({ twoFactorRequired: true });
    });

    it("throws the error of the API with Better Auth's code", async () => {
      mocks.signInEmail.mockResolvedValue(fail(401, "Invalid email or password", "INVALID_EMAIL_OR_PASSWORD"));
      await expect(signInWithEmail("a@b.c", "x")).rejects.toMatchObject({
        name: "ApiRequestError",
        status: 401,
        code: "INVALID_EMAIL_OR_PASSWORD",
      });
    });

    it("carries the reason and end date of a ban", async () => {
      mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 403, message: "suspended", code: "BANNED_USER", banReason: "spam", banExpires: "2027-01-12T10:00:00.000Z" } });
      await expect(signInWithEmail("a@b.c", "pw")).rejects.toMatchObject({ status: 403, code: "BANNED_USER", ban: { reason: "spam", expiresAt: "2027-01-12T10:00:00.000Z" } });
    });
  });

  describe("verifyTwoFactor", () => {
    it("verifies the code of the app, trimmed", async () => {
      mocks.verifyTotp.mockResolvedValue(ok());
      await verifyTwoFactor(" 123456 ", "totp");
      expect(mocks.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    });

    it("verifies a backup code", async () => {
      mocks.verifyBackupCode.mockResolvedValue(ok());
      await verifyTwoFactor("abcd-efgh", "backup");
      expect(mocks.verifyBackupCode).toHaveBeenCalledWith({ code: "abcd-efgh" });
    });

    it("throws for a wrong code", async () => {
      mocks.verifyTotp.mockResolvedValue(fail(401, "Invalid code", "INVALID_CODE"));
      await expect(verifyTwoFactor("000000", "totp")).rejects.toMatchObject({ code: "INVALID_CODE" });
    });
  });

  describe("signUpWithEmail", () => {
    it("sends the username and the invite token as header", async () => {
      mocks.signUpEmail.mockResolvedValue(ok());
      await signUpWithEmail({ name: "Jan", username: "jan", email: "jan@example.com", password: "password1" }, "invite-1");
      expect(mocks.signUpEmail).toHaveBeenCalledWith(
        { email: "jan@example.com", password: "password1", name: "Jan", username: "jan" },
        { headers: { "x-invite-token": "invite-1" } }
      );
    });

    it("sends no header without a token", async () => {
      mocks.signUpEmail.mockResolvedValue(ok());
      await signUpWithEmail({ name: "Jan", username: "jan", email: "jan@example.com", password: "password1" });
      expect(mocks.signUpEmail.mock.calls[0][1]).toBeUndefined();
    });

    it("maps a plain 403 to INVITE_REQUIRED", async () => {
      mocks.signUpEmail.mockResolvedValue(fail(403, "Forbidden"));
      await expect(signUpWithEmail({ name: "A", username: "aaa", email: "a@b.c", password: "password1" })).rejects.toMatchObject({ status: 403, code: "INVITE_REQUIRED" });
    });

    it("keeps other errors", async () => {
      mocks.signUpEmail.mockResolvedValue(fail(422, "Exists", "USER_ALREADY_EXISTS"));
      await expect(signUpWithEmail({ name: "A", username: "aaa", email: "a@b.c", password: "password1" })).rejects.toMatchObject({ code: "USER_ALREADY_EXISTS" });
    });
  });

  it("returns to the page the visitor came from after a provider login", async () => {
    mocks.signInSocial.mockResolvedValue(ok({ url: "https://idp" }));
    await signInWithProvider("authentik", undefined, "/recipe/1");
    expect(mocks.signInSocial.mock.calls[0][0]).toMatchObject({ callbackURL: `${window.location.origin}/recipe/1` });
  });

  it("comes back to the login with the way back and the invite when the provider login fails", async () => {
    mocks.signInSocial.mockResolvedValue(ok({ url: "https://idp" }));
    await signInWithProvider("authentik", "invite-1", "/recipe/1");
    expect(mocks.signInSocial.mock.calls[0][0]).toMatchObject({
      errorCallbackURL: `${window.location.origin}/login?returnTo=%2Frecipe%2F1&invite=invite-1`,
    });
  });

  it("sets a new password from a reset link", async () => {
    mocks.resetPassword.mockResolvedValue(ok());
    await resetPassword("tok", "new-password");
    expect(mocks.resetPassword).toHaveBeenCalledWith({ token: "tok", newPassword: "new-password" });
  });

  it("fails a reset with an expired token", async () => {
    mocks.resetPassword.mockResolvedValue(fail(400, "Invalid token", "INVALID_TOKEN"));
    await expect(resetPassword("old", "new-password")).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  });

  it("starts a provider login that returns to the app", async () => {
    mocks.signInSocial.mockResolvedValue(ok({ url: "https://idp" }));
    await signInWithProvider("authentik", "invite-1");
    expect(mocks.signInSocial).toHaveBeenCalledWith(
      { provider: "authentik", callbackURL: `${window.location.origin}/`, errorCallbackURL: `${window.location.origin}/login?invite=invite-1` },
      { headers: { "x-invite-token": "invite-1" } }
    );
  });

  it("signs out, and asks for a reset mail and a change of password and email", async () => {
    mocks.signOut.mockResolvedValue(ok());
    mocks.requestPasswordReset.mockResolvedValue(ok());
    mocks.changePassword.mockResolvedValue(ok());
    mocks.changeEmail.mockResolvedValue(ok());
    await signOutOfSession();
    await requestPasswordReset("a@b.c");
    await changePassword("old", "new");
    await changeEmail("n@b.c");
    expect(mocks.requestPasswordReset).toHaveBeenCalledWith({ email: "a@b.c", redirectTo: `${window.location.origin}/reset-password` });
    expect(mocks.changePassword).toHaveBeenCalledWith({ currentPassword: "old", newPassword: "new", revokeOtherSessions: true });
    expect(mocks.changeEmail).toHaveBeenCalledWith({ newEmail: "n@b.c" });
    await changeEmail("n@b.c", "secret");
    expect(mocks.changeEmail).toHaveBeenLastCalledWith({ newEmail: "n@b.c", currentPassword: "secret" });
  });

  it("throws when the password is wrong", async () => {
    mocks.changePassword.mockResolvedValue(fail(400, "Invalid password", "INVALID_PASSWORD"));
    await expect(changePassword("x", "new")).rejects.toMatchObject({ code: "INVALID_PASSWORD" });
  });

  it("throws the code when the identity check of an email change fails", async () => {
    mocks.changeEmail.mockResolvedValue(fail(403, "Wrong", "WRONG_PASSWORD"));
    await expect(changeEmail("n@b.c", "x")).rejects.toMatchObject({ status: 403, code: "WRONG_PASSWORD" });
    mocks.changeEmail.mockResolvedValue(fail(403, "Old", "REAUTH_REQUIRED"));
    await expect(changeEmail("n@b.c")).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  });

  describe("two-factor", () => {
    it("starts with the password and returns the link and the codes", async () => {
      mocks.enableTwoFactor.mockResolvedValue(ok({ method: "totp", totpURI: "otpauth://totp/x?secret=ABC", backupCodes: ["a-b"] }));
      expect(await startTwoFactor("pw")).toEqual({ totpURI: "otpauth://totp/x?secret=ABC", backupCodes: ["a-b"] });
      expect(mocks.enableTwoFactor).toHaveBeenCalledWith({ password: "pw" });
    });

    it("confirms with a trimmed code", async () => {
      mocks.verifyTotp.mockResolvedValue(ok());
      await confirmTwoFactor(" 123456 ");
      expect(mocks.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    });

    it("turns off and renews the codes with the password", async () => {
      mocks.disableTwoFactor.mockResolvedValue(ok());
      mocks.generateBackupCodes.mockResolvedValue(ok({ backupCodes: ["c-d"] }));
      await turnOffTwoFactor("pw");
      expect(mocks.disableTwoFactor).toHaveBeenCalledWith({ password: "pw" });
      expect(await newBackupCodes("pw")).toEqual(["c-d"]);
    });

    it("throws a request error for a wrong password", async () => {
      mocks.enableTwoFactor.mockResolvedValue(fail(400, "Invalid password", "INVALID_PASSWORD"));
      await expect(startTwoFactor("nope")).rejects.toMatchObject({ code: "INVALID_PASSWORD" });
    });
  });

  describe("linked accounts and sessions", () => {
    it("lists the accounts without their secrets", async () => {
      mocks.listAccounts.mockResolvedValue(ok([{ id: "1", providerId: "authentik", accountId: "x", scopes: ["a"] }]));
      expect(await listLinkedAccounts()).toEqual([{ id: "1", providerId: "authentik", accountId: "x" }]);
    });

    it("links a provider and returns to the account page", async () => {
      mocks.linkSocial.mockResolvedValue(ok({ url: "https://idp" }));
      await linkProvider("authentik");
      const callbackURL = `${window.location.origin}/settings/account/linked`;
      expect(mocks.linkSocial).toHaveBeenCalledWith({ provider: "authentik", callbackURL, errorCallbackURL: callbackURL });
    });

    it("unlinks by the id of the linked account", async () => {
      mocks.unlinkAccount.mockResolvedValue(ok({ status: true }));
      await unlinkProvider("2");
      expect(mocks.unlinkAccount).toHaveBeenCalledWith({ accountId: "2" });
    });

    it("lists the sessions with the id of the current one", async () => {
      const date = new Date("2026-12-01T10:00:00Z");
      mocks.listSessions.mockResolvedValue(ok([{ id: "s1", token: "t1", userAgent: "UA", createdAt: date, updatedAt: date, ipAddress: "1.2.3.4" }]));
      mocks.getSession.mockResolvedValue(ok({ session: { id: "s1" } }));
      expect(await listSessions()).toEqual({
        sessions: [{ id: "s1", token: "t1", userAgent: "UA", createdAt: date.toISOString(), updatedAt: date.toISOString() }],
        currentId: "s1",
      });
    });

    it("has the session read again when Better Auth refuses it, as for any other request", async () => {
      const rejected = vi.fn();
      const stop = onSessionRejected(rejected);
      mocks.listSessions.mockResolvedValue({ data: null, error: { status: 401, message: "Unauthorized" } });
      mocks.getSession.mockResolvedValue(ok(null));
      await expect(listSessions()).rejects.toMatchObject({ status: 401 });
      expect(rejected).toHaveBeenCalledTimes(1);
      stop();
    });

    it("keeps the session when a demo refuses a password change", async () => {
      const rejected = vi.fn();
      const stop = onSessionRejected(rejected);
      mocks.changePassword.mockResolvedValue(fail(409, "This is a demo, you can't do that.", "demo_read_only"));
      const refused = changePassword("old-password", "new-password");
      await expect(refused).rejects.toBeInstanceOf(ApiRequestError);
      await expect(refused).rejects.toMatchObject({ status: 409, code: "demo_read_only" });
      expect(rejected).not.toHaveBeenCalled();
      stop();
    });

    it("ends one session or all the others", async () => {
      mocks.revokeSession.mockResolvedValue(ok());
      mocks.revokeOtherSessions.mockResolvedValue(ok());
      await revokeSession("t1");
      await revokeOtherSessions();
      expect(mocks.revokeSession).toHaveBeenCalledWith({ token: "t1" });
      expect(mocks.revokeOtherSessions).toHaveBeenCalled();
    });
  });
});
