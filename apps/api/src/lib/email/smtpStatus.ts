import type { SmtpStatus } from "@risu/shared/instance";
import type { ServiceCtx } from "../../context";

/** No username or password */
export function smtpStatus({ config, mailer }: ServiceCtx): SmtpStatus {
  return { enabled: mailer.enabled, host: config.email.smtp.host, from: config.email.from };
}
