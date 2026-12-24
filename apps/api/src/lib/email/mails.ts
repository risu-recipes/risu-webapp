import type { AppContext } from "../../context";
import type { Logger } from "../logging/logger";
import { CodedHttpException } from "../http/errors";
import { appLocaleOf } from "../instance/appLocale";
import { readSettings } from "../instance/settings";
import { MailError } from "./mailer";
import { mailTemplates } from "./templates";

type MailEnv = Pick<AppContext, "db" | "mailer"> & { config: Pick<AppContext["config"], "defaults"> };

export const resetLinkMinutes = 60;

function look(env: MailEnv, userLocale?: string | null) {
  const { instanceName, defaultLanguage } = readSettings(env);
  return { instanceName, locale: appLocaleOf(userLocale, defaultLanguage) };
}

/** Each function sends one kind of mail and throws a MailError when delivery fails */
export function sendInviteMail(env: MailEnv, input: { to: string; link: string; days: number }) {
  const mail = mailTemplates.invite({ ...look(env), link: input.link, days: input.days });
  return env.mailer.sendMail({ to: input.to, ...mail });
}

export function sendResetPasswordMail(env: MailEnv, input: { to: string; userLocale?: string | null; link: string }) {
  const mail = mailTemplates.resetPassword({ ...look(env, input.userLocale), link: input.link, minutes: resetLinkMinutes });
  return env.mailer.sendMail({ to: input.to, ...mail });
}

export function sendVerifyEmailMail(env: MailEnv, input: { to: string; userLocale?: string | null; link: string }) {
  const mail = mailTemplates.verifyEmail({ ...look(env, input.userLocale), link: input.link });
  return env.mailer.sendMail({ to: input.to, ...mail });
}

/** Goes to the current address; the link applies the change to `newEmail` */
export function sendConfirmEmailChangeMail(env: MailEnv, input: { to: string; userLocale?: string | null; newEmail: string; link: string }) {
  const mail = mailTemplates.confirmEmailChange({ ...look(env, input.userLocale), link: input.link, newEmail: input.newEmail });
  return env.mailer.sendMail({ to: input.to, ...mail });
}

export function sendTestMail(env: MailEnv, input: { to: string; userLocale?: string | null }) {
  return env.mailer.sendMail({ to: input.to, ...mailTemplates.test(look(env, input.userLocale)) });
}

/** One mail for a notification the user turned email on for; what is in it comes from `mailParts` (`notifications/notify.ts`) */
export function sendNotificationMail(env: MailEnv, input: { to: string; userLocale?: string | null; mail: Omit<Parameters<typeof mailTemplates.notification>[0], "locale" | "instanceName"> }) {
  const mail = mailTemplates.notification({ ...look(env, input.userLocale), ...input.mail });
  return env.mailer.sendMail({ to: input.to, ...mail });
}

/** For mails someone waits on: 502 `email_failed`, with the reason the mailer gave; `what` is "The test email" and the like */
export function mailFailure(what: string, error: unknown): CodedHttpException {
  return new CodedHttpException(502, "email_failed", `${what} could not be sent (${error instanceof MailError ? error.reason : "UNKNOWN"})`);
}

/** For mails nobody waits on (Better Auth callbacks): a failure is logged, never thrown */
export async function sendQuietly(log: Logger, send: () => Promise<void>): Promise<void> {
  try {
    await send();
  } catch (error) {
    // The mailer already logged why a delivery failed
    if (!(error instanceof MailError)) {
      log.error("email", "Preparing an email failed", { error });
    }
  }
}
