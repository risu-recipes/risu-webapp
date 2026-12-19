import type { Context } from "hono";
import type { AppContext } from "../context";
import { instanceSettingsPatchSchema } from "@risu/shared/instance";
import { adminOverview, adminSettings } from "../lib/admin/overview";
import { currentUser } from "../lib/auth/permissions";
import { MailError } from "../lib/email/mailer";
import { sendTestMail } from "../lib/email/mails";
import { CodedHttpException } from "../lib/http/errors";
import { parseJsonBody } from "../lib/http/parseBody";
import { updateSettings } from "../lib/instance/settings";

export function getSettings(ctx: AppContext) {
  return (c: Context) => c.json(adminSettings(ctx));
}

export function patchSettings(ctx: AppContext) {
  return async (c: Context) => {
    const patch = instanceSettingsPatchSchema.parse(await parseJsonBody(c));
    updateSettings(ctx, patch, currentUser(c).id);
    return c.json(adminSettings(ctx));
  };
}

/** Sends a mail to the admin who asks, so a wrong SMTP setup shows up at once */
export function postTestEmail(ctx: AppContext) {
  return async (c: Context) => {
    if (!ctx.mailer.enabled) {
      throw new CodedHttpException(409, "email_not_configured", "Email is not set up (email.smtp.host)");
    }
    const user = currentUser(c);
    try {
      await sendTestMail(ctx, { to: user.email, userLocale: user.locale });
    } catch (error) {
      const reason = error instanceof MailError ? error.reason : "UNKNOWN";
      throw new CodedHttpException(502, "email_failed", `The test email could not be sent (${reason})`);
    }
    return c.json({ sentTo: user.email });
  };
}

export function getOverview(ctx: AppContext) {
  return (c: Context) => c.json(adminOverview(ctx));
}
