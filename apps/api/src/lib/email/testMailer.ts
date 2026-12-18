import type { Mailer, MailMessage } from "./mailer";
import { MailError } from "./mailer";

export interface RecordingMailer extends Mailer {
  sent: MailMessage[];
  /** Makes the next `sendMail` fail with this reason */
  failNext: (reason?: string) => void;
}

/** Keeps messages in memory instead of sending them; tests read `sent` */
export function createRecordingMailer(enabled: boolean): RecordingMailer {
  const sent: MailMessage[] = [];
  let failure: string | undefined;
  return {
    enabled,
    sent,
    failNext(reason = "ECONNREFUSED") {
      failure = reason;
    },
    async sendMail(message) {
      if (!enabled) {
        throw new MailError("not_configured");
      }
      if (failure) {
        const reason = failure;
        failure = undefined;
        throw new MailError(reason);
      }
      sent.push(message);
    },
  };
}
