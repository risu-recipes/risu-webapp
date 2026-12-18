import type { RegistrationMode } from "@risu/shared/instance";
import type { Db } from "../../db/connection";
import type { OidcProvider } from "./oidc";
import { APIError } from "better-auth/api";
import { claimInvite, findOpenInvite } from "../invites/invites";
import { mayOidcSignUp } from "./oidc";

/**
 * Decides whether an unknown person logging in through `provider` gets an account, and uses up the invite
 * they brought if the instance asks for one. Throws a 403 (Better Auth sends the browser back with the error code).
 */
export function admitOidcSignUp(
  db: Db,
  input: { provider: OidcProvider; registration: RegistrationMode; email: string; inviteToken: string | undefined }
): { inviteId?: string } {
  const { provider, registration, email, inviteToken } = input;
  const found = inviteToken ? findOpenInvite(db, inviteToken) : null;
  const invite = found && (!found.email || found.email === email.toLowerCase()) ? found : null;
  if (!mayOidcSignUp({ provider, registration, hasValidInvite: Boolean(invite) })) {
    const message = registration === "closed" ? "Registration is closed" : "You need a valid invite to sign up";
    throw new APIError("FORBIDDEN", { message, code: registration === "closed" ? "REGISTRATION_CLOSED" : "INVITE_REQUIRED" });
  }
  if (invite && registration === "invite") {
    // Claiming is a single UPDATE, so a token can only be used once even when logins race
    if (claimInvite(db, invite.id)) {
      return { inviteId: invite.id };
    }
    if (!provider.allow_sign_up) {
      throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up", code: "INVITE_REQUIRED" });
    }
  }
  return {};
}
