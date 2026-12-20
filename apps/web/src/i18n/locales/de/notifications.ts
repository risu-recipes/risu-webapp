import type { Translation } from "../../translation";
import type en from "../en/notifications";

const notifications: Translation<typeof en> = {
  title: "Benachrichtigungen",
  unread_one: "{{count}} ungelesen",
  unread_other: "{{count}} ungelesen",
  markAllRead: "Alle als gelesen markieren",
  markRead: "Als gelesen markieren",
  markReadUnread: "Ungelesen. Als gelesen markieren",
  delete: "Benachrichtigung löschen",
  showMore: "Mehr anzeigen",
  emailHint: "E-Mail-Benachrichtigungen kannst du in den Benachrichtigungseinstellungen einschalten.",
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
    switchesDisabled: "Die Schalter sind aus, solange E-Mail nicht eingerichtet ist.",
    turnOffAllEmail: "Alle E-Mails ausschalten",
    saveFailed: "Diese Einstellung konnte nicht gespeichert werden",
    channel: {
      inApp: "In der App",
      email: "Per E-Mail",
    },
    kind: {
      public_request: "Bitten, ein Rezept öffentlich zu machen",
      household_invite: "Haushaltseinladungen",
      invite_accepted: "Einladung angenommen",
      report_new: "Neue Meldungen",
      report_resolved: "Ergebnis deiner Meldungen",
      webhook_paused: "Pausierte Webhooks",
    },
    kindText: {
      public_request: "Wenn jemand, der dein Rezept gespeichert hat, dich bittet, es wieder öffentlich zu machen",
      household_invite: "Wenn dich jemand in einen Haushalt einlädt",
      invite_accepted: "Wenn jemand beitritt, den du eingeladen hast",
      report_new: "Wenn jemand ein Rezept, eine Sammlung oder eine Person meldet",
      report_resolved: "Wenn ein Admin eine Meldung von dir bearbeitet hat",
      webhook_paused: "Wenn sich einer deiner Webhooks nach fehlgeschlagenen Zustellungen selbst ausgeschaltet hat",
    },
  },
};

export default notifications;
