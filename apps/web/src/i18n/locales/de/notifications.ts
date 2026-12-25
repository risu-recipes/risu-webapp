import type en from "../en/notifications";
import type { Translation } from "@/i18n/translation";

const notifications: Translation<typeof en> = {
  title: "Benachrichtigungen",
  unread_one: "{{count}} ungelesen",
  unread_other: "{{count}} ungelesen",
  markAllRead: "Alle als gelesen markieren",
  markRead: "Als gelesen markieren",
  markReadUnread: "Ungelesen. Als gelesen markieren",
  delete: "Benachrichtigung löschen",
  showMore: "Mehr anzeigen",
  actionFailed: "Das hat nicht geklappt. Bitte versuche es noch einmal.",
  madePublic: "{{title}} ist wieder öffentlich",
  joined: "Du bist {{household}} beigetreten",
  inviteGone: "Diese Einladung gilt nicht mehr.",
  empty: {
    title: "Keine Benachrichtigungen",
    text: "Wenn etwas deine Aufmerksamkeit braucht, erscheint es hier.",
  },
  actions: {
    makePublic: "Öffentlich machen",
    dismiss: "Verwerfen",
    accept: "Annehmen",
    decline: "Ablehnen",
    openReports: "Meldungen öffnen",
    openWebhooks: "Webhooks öffnen",
    openDiscover: "In Entdecken zeigen",
  },
  text: {
    public_request: "<b>{{name}}</b> bittet dich, <recipe>{{title}}</recipe> wieder öffentlich zu machen",
    household_invite: "<b>{{name}}</b> hat dich in den Haushalt <b>{{household}}</b> eingeladen",
    invite_accepted: {
      instance: "<b>{{name}}</b> hat sich mit deiner Einladung registriert",
      household: "<b>{{name}}</b> ist deinem Haushalt <b>{{household}}</b> beigetreten",
    },
    report_new: "Neue Meldung zu <b>{{title}}</b>: {{reason}}",
    report_resolved: {
      dismissed: "Wir haben deine Meldung zu <b>{{title}}</b> geprüft und nichts gefunden, was zu tun wäre.",
      resolved: "Danke, deine Meldung zu <b>{{title}}</b> wurde bearbeitet.",
      made_private: "Danke, <b>{{title}}</b> wurde nach deiner Meldung auf privat gestellt.",
      owner_suspended: "Danke, wir haben auf deine Meldung zu <b>{{title}}</b> reagiert.",
      target_gone: "<b>{{title}}</b> wurde gelöscht, deine Meldung ist deshalb abgeschlossen.",
    },
    webhook_paused: "Dein Webhook an <b>{{host}}</b> wurde nach zu vielen fehlgeschlagenen Zustellungen in Folge pausiert. Prüfe die Adresse und schalte ihn dann wieder ein.",
    community_joined_one: "Dieser Server ist <b>{{community}}</b> beigetreten. Deine öffentlichen Rezepte sind jetzt auch auf {{count}} anderem Server sichtbar.",
    community_joined_other: "Dieser Server ist <b>{{community}}</b> beigetreten. Deine öffentlichen Rezepte sind jetzt auch auf {{count}} anderen Servern sichtbar.",
  },
  reasons: {
    spam: "Spam",
    offensive: "Anstößig",
    copyright: "Urheberrecht",
    other: "Sonstiges",
  },
  settings: {
    title: "Benachrichtigungseinstellungen",
    noEmailTitle: "E-Mail ist auf diesem Server nicht eingerichtet",
    noEmailText: "Bitte einen Admin, einen SMTP-Server hinzuzufügen. Bis dahin bekommst du Benachrichtigungen nur in der App.",
    /** Email is set up, but this account's address is not confirmed; <account> links to the account settings */
    unconfirmedTitle: "Bestätige zuerst deine E-Mail-Adresse",
    unconfirmedText: "E-Mails gehen nur an eine Adresse, die du bestätigt hast. Öffne den Link, den wir dir geschickt haben, oder schick ihn dir in den <account>Kontoeinstellungen</account> noch einmal.",
    emails: "E-Mails",
    events: "Ereignisse",
    saveFailed: "Diese Einstellung konnte nicht gespeichert werden",
    column: {
      inApp: "App",
      email: "E-Mail",
    },
    switchLabel: {
      inApp: "{{kind}} in der App",
      email: "{{kind}} per E-Mail",
    },
    kind: {
      public_request: "Bitten um Veröffentlichung",
      household_invite: "Haushaltseinladungen",
      invite_accepted: "Einladung angenommen",
      report_new: "Neue Meldungen",
      report_resolved: "Ergebnis deiner Meldungen",
      webhook_paused: "Pausierte Webhooks",
      community_joined: "Neue Communitys",
    },
    kindText: {
      public_request: "Für Rezepte, die andere gespeichert haben",
    },
  },
};

export default notifications;
