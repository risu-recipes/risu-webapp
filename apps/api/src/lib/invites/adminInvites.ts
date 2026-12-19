import type { AdminInvite, CreatedInvite, inviteInputSchema } from "@risu/shared/admin";
import type { z } from "zod";
import type { AppContext } from "../../context";
import { HTTPException } from "hono/http-exception";
import { MailError } from "../email/mailer";
import { sendInviteMail } from "../email/mails";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { createInvite, defaultInviteDays, revokeInvite, toAdminInvite } from "./invites";

/**
 * Creates a sign-up invite and mails it when it is for an email address and SMTP is on. While registration is
 * closed an invite link would only lead to "Registration is closed", so it answers 409 instead.
 */
export async function createInviteAndMail(ctx: AppContext, createdBy: string, input: z.output<typeof inviteInputSchema>): Promise<CreatedInvite> {
  if (readSettings(ctx).registration === "closed") {
    throw new CodedHttpException(409, "registration_closed", "Registration is closed; invites only work while it is invite-only or open");
  }
  const invite = createInvite(ctx, { ...input, createdBy });
  const created: CreatedInvite = { ...invite, emailStatus: "not_sent" };
  // The invite stays and the link is returned either way: a mail that fails must not hide the link
  if (invite.email && ctx.mailer.enabled) {
    try {
      await sendInviteMail(ctx, { to: invite.email, link: invite.link, days: input.expiresInDays ?? defaultInviteDays });
      created.emailStatus = "sent";
    } catch (error) {
      created.emailStatus = "failed";
      if (!(error instanceof MailError)) {
        ctx.log.error("email", "Preparing the invite email failed", { inviteId: invite.id, error });
      }
    }
  }
  return created;
}

/** Revokes an open invite; 404 when there is none with this id, 409 when it is no longer open */
export function revokeOpenInvite(ctx: Pick<AppContext, "db">, id: string): AdminInvite {
  const { invite, revoked } = revokeInvite(ctx.db, id);
  if (!invite) {
    throw new CodedHttpException(404, "not_found", "Invite not found");
  }
  const result = toAdminInvite(invite);
  if (!revoked) {
    throw new HTTPException(409, { message: `This invite is already ${result.status}` });
  }
  return result;
}
