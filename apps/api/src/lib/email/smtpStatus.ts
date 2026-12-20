import type { SmtpStatus } from "@risu/shared/instance";
import type { ServiceCtx } from "../../context";

/** What the admin may see of the SMTP setup; the username and password stay out */
export function smtpStatus({ config, mailer }: ServiceCtx): SmtpStatus {
  return { enabled: mailer.enabled, host: config.email.smtp.host, from: config.email.from };
}
