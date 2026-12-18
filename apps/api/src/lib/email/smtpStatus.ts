import type { SmtpStatus } from "@risu/shared/instance";
import type { AppContext } from "../../context";

/** What the admin may see of the SMTP setup; the username and password stay out */
export function smtpStatus({ config, mailer }: Pick<AppContext, "config" | "mailer">): SmtpStatus {
  return { enabled: mailer.enabled, host: config.email.smtp.host, from: config.email.from };
}
