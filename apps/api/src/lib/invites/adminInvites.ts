import type { AdminInvite, CreatedInvite, inviteInputSchema } from "@risu/shared/admin";
import type { z } from "zod";
import type { AppContext, DbCtx } from "../../context";
import { MailError } from "../email/mailer";
import { sendInviteMail } from "../email/mails";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";
import { createInvite, defaultInviteDays, revokeInvite, toAdminInvite } from "./invites";

/** 409 while registration is closed, as the link would be useless */
export async function createInviteAndMail(ctx: AppContext, createdBy: string, input: z.output<typeof inviteInputSchema>): Promise<CreatedInvite> {
  if (readSettings(ctx).registration === "closed") {
    throw new CodedHttpException(409, "registration_closed", "Registration is closed; invites only work while it is invite-only or open");
  }
  const invite = createInvite(ctx, { ...input, createdBy });
  const created: CreatedInvite = { ...invite, emailStatus: "not_sent" };
  // A failed mail must not hide the link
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

/** 404 unknown, 409 not open */
export function revokeOpenInvite(ctx: DbCtx, id: string): AdminInvite {
  const { invite, revoked } = revokeInvite(ctx.db, id);
  if (!invite) {
    throw new CodedHttpException(404, "not_found", "Invite not found");
  }
  const result = toAdminInvite(invite);
  if (!revoked) {
    throw new CodedHttpException(409, "conflict", `This invite is already ${result.status}`);
  }
  return result;
}
