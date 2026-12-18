import type { loadConfig } from "../config/loadConfig";
import type { Logger } from "../logging/logger";
import { createSmtpMailer } from "./smtpMailer";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  /** False when no SMTP host is configured: callers skip mail and show links instead */
  enabled: boolean;
  /** Throws a MailError when the message could not be handed to the server */
  sendMail: (message: MailMessage) => Promise<void>;
}

/** A failed delivery; carries only a short reason code, never anything from the connection settings */
export class MailError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`Email could not be sent (${reason})`);
    this.reason = reason;
  }
}

export const disabledMailer: Mailer = {
  enabled: false,
  sendMail: () => Promise.reject(new MailError("not_configured")),
};

export function createMailer(email: ReturnType<typeof loadConfig>["email"], log: Logger): Mailer {
  return email.smtp.host ? createSmtpMailer(email, log) : disabledMailer;
}
