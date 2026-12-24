import type { Mailer, MailMessage } from "../lib/email/mailer";
import { MailError } from "../lib/email/mailer";

export interface RecordingMailer extends Mailer {
  sent: MailMessage[];
  /** Makes the next `sendMail` fail with this reason */
  failNext: (reason?: string) => void;
  /** Resolves when every mail the app started sending has been handled (the app does not wait for its mails) */
  settled: () => Promise<void>;
}

/** Keeps messages in memory instead of sending them; tests read `sent` */
export function createRecordingMailer(enabled: boolean): RecordingMailer {
  const sent: MailMessage[] = [];
  let failure: string | undefined;
  const sending = new Set<Promise<void>>();
  const mailer: RecordingMailer = {
    enabled,
    sent,
    failNext(reason = "ECONNREFUSED") {
      failure = reason;
    },
    async settled() {
      // Mails are prepared in promise steps before they reach `sendMail`: let those run first, then wait for the sends
      for (let turn = 0; turn < 3; turn++) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        await Promise.allSettled([...sending]);
      }
    },
    sendMail(message) {
      const promise = deliver(message);
      sending.add(promise);
      void promise.then(() => sending.delete(promise), () => sending.delete(promise));
      return promise;
    },
  };
  async function deliver(message: MailMessage) {
    if (!enabled) {
      throw new MailError("not_configured");
    }
    if (failure) {
      const reason = failure;
      failure = undefined;
      throw new MailError(reason);
    }
    sent.push(message);
  }
  return mailer;
}
