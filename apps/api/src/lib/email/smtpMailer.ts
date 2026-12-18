import type { loadConfig } from "../config/loadConfig";
import type { Logger } from "../logging/logger";
import type { Mailer } from "./mailer";
import { createTransport } from "nodemailer";
import { MailError } from "./mailer";

const timeoutMs = 15_000;

/** What nodemailer says went wrong, as a short code: the connection settings and credentials never end up in it */
function reasonOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z0-9_]{2,40}$/.test(code) ? code : "UNKNOWN";
}

export function createSmtpMailer({ smtp, from }: ReturnType<typeof loadConfig>["email"], log: Logger): Mailer {
  const transport = createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.security === "tls",
    requireTLS: smtp.security === "starttls",
    ignoreTLS: smtp.security === "none",
    auth: smtp.username ? { user: smtp.username, pass: smtp.password } : undefined,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  });
  return {
    enabled: true,
    async sendMail(message) {
      try {
        await transport.sendMail({ from, ...message });
      } catch (error) {
        const reason = reasonOf(error);
        log.warn("email", "Sending an email failed", { reason });
        throw new MailError(reason);
      }
    },
  };
}
