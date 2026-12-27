import type { RegistrationMode } from "@risu/shared/instance";
import type { Db } from "../../../db/connection";
import type { OidcProvider } from "./oidc";
import { APIError } from "better-auth/api";
import { claimInvite, findOpenInvite } from "../../invites/invites";
import { mayOidcSignUp } from "./oidc";

/** Uses up an invite meant for this address. Refusal is a 403 the browser gets back as an error code */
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
  // Claimed in any mode, so the creator sees it used
  if (invite) {
    // A single UPDATE, so racing logins cannot reuse a token
    if (claimInvite(db, invite.id)) {
      return { inviteId: invite.id };
    }
    if (registration === "invite" && !provider.allow_sign_up) {
      throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up", code: "INVITE_REQUIRED" });
    }
  }
  return {};
}
