import type { ReportReason } from "@risu/shared/report";
import type { AppLocale } from "@risu/shared/user";
import { reportReasons } from "@risu/shared/report";

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

interface Copy {
  /** Whole sentences per language; "{name}" and the like are filled in by `fill` */
  subject: string;
  intro: string;
  action: string;
  outro: string;
}

type NotificationMailKind = "notifyPublicRequest" | "notifyHouseholdInvite" | "notifyInviteAccepted" | "notifyReportNew" | "notifyReportResolved" | "notifyReportTargetGone" | "notifyWebhookPaused" | "notifyCommunityJoined";
export type MailKind = "invite" | "resetPassword" | "verifyEmail" | "confirmEmailChange" | "test" | NotificationMailKind;

const copy: Record<AppLocale, Record<MailKind, Copy> & { linkFallback: string; reportReasons: Record<ReportReason, string> }> = {
  en: {
    invite: {
      subject: "You are invited to {name}",
      intro: "You have been invited to join {name}. The link works for {days} days.",
      action: "Create your account",
      outro: "If you did not expect this invitation, you can ignore this email.",
    },
    resetPassword: {
      subject: "Reset your password for {name}",
      intro: "Someone asked to reset the password of your {name} account. The link works for {minutes} minutes.",
      action: "Choose a new password",
      outro: "If this was not you, you can ignore this email. Your password stays as it is.",
    },
    verifyEmail: {
      subject: "Confirm your email address for {name}",
      intro: "Please confirm that this is your email address for {name}.",
      action: "Confirm email address",
      outro: "If you did not ask for this, you can ignore this email.",
    },
    confirmEmailChange: {
      subject: "Confirm your new email address for {name}",
      intro: "Your {name} account is about to change its email address to {newEmail}. Please confirm the change.",
      action: "Confirm the change",
      outro: "If this was not you, ignore this email and change your password.",
    },
    test: {
      subject: "Test email from {name}",
      intro: "This is a test email from {name}. Email is set up correctly.",
      action: "",
      outro: "",
    },
    notifyPublicRequest: {
      subject: "{who} asks you to make {title} public",
      intro: "{who} saved your recipe {title} and would like you to make it public again.",
      action: "Open notifications",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyHouseholdInvite: {
      subject: "{who} invited you to the household {household}",
      intro: "{who} invited you to join the household {household}. You can accept or decline in the app.",
      action: "Open notifications",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyInviteAccepted: {
      subject: "{who} accepted your invite",
      intro: "{who} accepted your invite.",
      action: "Open notifications",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyReportNew: {
      subject: "New report: {title}",
      intro: "Someone reported {title} ({reason}). Open the reports list to look at it.",
      action: "Open reports",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyReportResolved: {
      subject: "Your report about {title} was handled",
      intro: "The admins looked at your report about {title}. Thank you for helping to keep {name} friendly.",
      action: "Open notifications",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyReportTargetGone: {
      subject: "Your report about {title} is closed",
      intro: "{title} is not available anymore, so your report is closed.",
      action: "Open notifications",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyWebhookPaused: {
      subject: "Your webhook to {host} was paused",
      intro: "Your webhook to {host} failed too many times in a row, so it was switched off. Open your webhooks to check the address and switch it on again.",
      action: "Open webhooks",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    notifyCommunityJoined: {
      subject: "{name} joined the community {community}",
      intro: "{name} joined the community {community}. Your public recipes are now visible on its other servers too, and you find theirs in Discover.",
      action: "Open Discover",
      outro: "You get this email because you turned it on in your notification settings.",
    },
    linkFallback: "If the button does not work, copy this link into your browser:",
    reportReasons: { spam: "Spam", offensive: "Offensive", copyright: "Copyright", other: "Other" },
  },
  de: {
    invite: {
      subject: "Du bist zu {name} eingeladen",
      intro: "Du wurdest eingeladen, {name} beizutreten. Der Link funktioniert {days} Tage lang.",
      action: "Konto erstellen",
      outro: "Wenn du diese Einladung nicht erwartet hast, kannst du diese E-Mail ignorieren.",
    },
    resetPassword: {
      subject: "Setze dein Passwort für {name} zurück",
      intro: "Jemand hat darum gebeten, das Passwort deines Kontos bei {name} zurückzusetzen. Der Link funktioniert {minutes} Minuten lang.",
      action: "Neues Passwort wählen",
      outro: "Wenn du das nicht warst, kannst du diese E-Mail ignorieren. Dein Passwort bleibt unverändert.",
    },
    verifyEmail: {
      subject: "Bestätige deine E-Mail-Adresse für {name}",
      intro: "Bitte bestätige, dass dies deine E-Mail-Adresse für {name} ist.",
      action: "E-Mail-Adresse bestätigen",
      outro: "Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.",
    },
    confirmEmailChange: {
      subject: "Bestätige deine neue E-Mail-Adresse für {name}",
      intro: "Dein Konto bei {name} soll die E-Mail-Adresse {newEmail} bekommen. Bitte bestätige die Änderung.",
      action: "Änderung bestätigen",
      outro: "Wenn du das nicht warst, ignoriere diese E-Mail und ändere dein Passwort.",
    },
    test: {
      subject: "Test-E-Mail von {name}",
      intro: "Das ist eine Test-E-Mail von {name}. Der E-Mail-Versand ist richtig eingerichtet.",
      action: "",
      outro: "",
    },
    notifyPublicRequest: {
      subject: "{who} bittet dich, {title} öffentlich zu machen",
      intro: "{who} hat dein Rezept {title} gespeichert und möchte, dass du es wieder öffentlich machst.",
      action: "Benachrichtigungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyHouseholdInvite: {
      subject: "{who} hat dich in den Haushalt {household} eingeladen",
      intro: "{who} hat dich eingeladen, dem Haushalt {household} beizutreten. Du kannst in der App zusagen oder ablehnen.",
      action: "Benachrichtigungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyInviteAccepted: {
      subject: "{who} hat deine Einladung angenommen",
      intro: "{who} hat deine Einladung angenommen.",
      action: "Benachrichtigungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyReportNew: {
      subject: "Neue Meldung: {title}",
      intro: "Jemand hat {title} gemeldet ({reason}). Öffne die Meldungsliste, um es anzusehen.",
      action: "Meldungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyReportResolved: {
      subject: "Deine Meldung zu {title} wurde bearbeitet",
      intro: "Die Admins haben sich deine Meldung zu {title} angesehen. Danke, dass du hilfst, {name} freundlich zu halten.",
      action: "Benachrichtigungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyReportTargetGone: {
      subject: "Deine Meldung zu {title} ist abgeschlossen",
      intro: "{title} ist nicht mehr verfügbar, deine Meldung ist deshalb abgeschlossen.",
      action: "Benachrichtigungen öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyWebhookPaused: {
      subject: "Dein Webhook an {host} wurde pausiert",
      intro: "Dein Webhook an {host} ist zu oft hintereinander fehlgeschlagen und wurde deshalb ausgeschaltet. Öffne deine Webhooks, prüfe die Adresse und schalte ihn wieder ein.",
      action: "Webhooks öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    notifyCommunityJoined: {
      subject: "{name} ist der Community {community} beigetreten",
      intro: "{name} ist der Community {community} beigetreten. Deine öffentlichen Rezepte sind jetzt auch auf den anderen Servern sichtbar, und du findest ihre unter Entdecken.",
      action: "Entdecken öffnen",
      outro: "Du bekommst diese E-Mail, weil du sie in deinen Benachrichtigungseinstellungen eingeschaltet hast.",
    },
    linkFallback: "Wenn die Schaltfläche nicht funktioniert, kopiere diesen Link in deinen Browser:",
    reportReasons: { spam: "Spam", offensive: "Anstößig", copyright: "Urheberrecht", other: "Sonstiges" },
  },
};

/** A placeholder nobody has a value for stays as it is, so a typing mistake shows in the tests and is no gap in the mail */
function fill(template: string, values: Record<string, string | number>): string {
  return template.replaceAll(/\{(\w+)\}/g, (placeholder, key: string) => String(values[key] ?? placeholder));
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");
}

interface RenderInput {
  locale: AppLocale;
  instanceName: string;
  /** Filled into the sentences, e.g. `days` or `newEmail` */
  values?: Record<string, string | number>;
  link?: string;
}

function render(kind: MailKind, { locale, instanceName, values = {}, link }: RenderInput): RenderedMail {
  const strings = copy[locale];
  const parts = strings[kind];
  const filled = { name: instanceName, ...values };
  const intro = fill(parts.intro, filled);
  const textLines = [intro];
  const htmlParts = [`<p>${escapeHtml(intro)}</p>`];
  if (link) {
    textLines.push(`${parts.action}: ${link}`);
    htmlParts.push(
      `<p><a href="${escapeHtml(link)}">${escapeHtml(parts.action)}</a></p>`,
      `<p>${escapeHtml(strings.linkFallback)}<br>${escapeHtml(link)}</p>`
    );
  }
  if (parts.outro) {
    textLines.push(parts.outro);
    htmlParts.push(`<p>${escapeHtml(parts.outro)}</p>`);
  }
  return {
    subject: fill(parts.subject, filled),
    text: textLines.join("\n\n"),
    html: `<!doctype html><html lang="${locale}"><body style="font-family: sans-serif; line-height: 1.5">${htmlParts.join("")}</body></html>`,
  };
}

type Base = Pick<RenderInput, "locale" | "instanceName">;

/** Report reasons travel as codes and are only turned into words here, once the mail's language is known */
function withReasonLabel(locale: AppLocale, values: Record<string, string>): Record<string, string> {
  const reason = reportReasons.find((code) => code === values.reason);
  return reason ? { ...values, reason: copy[locale].reportReasons[reason] } : values;
}

export const mailTemplates = {
  invite: (base: Base & { link: string; days: number }) => render("invite", { ...base, values: { days: base.days }, link: base.link }),
  resetPassword: (base: Base & { link: string; minutes: number }) => render("resetPassword", { ...base, values: { minutes: base.minutes }, link: base.link }),
  verifyEmail: (base: Base & { link: string }) => render("verifyEmail", base),
  confirmEmailChange: (base: Base & { link: string; newEmail: string }) =>
    render("confirmEmailChange", { ...base, values: { newEmail: base.newEmail } }),
  test: (base: Base) => render("test", base),
  notification: (base: Base & { kind: NotificationMailKind; values: Record<string, string>; link: string }) =>
    render(base.kind, { locale: base.locale, instanceName: base.instanceName, values: withReasonLabel(base.locale, base.values), link: base.link }),
};
