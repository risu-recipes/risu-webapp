import type en from "../en/sharing";
import type { Translation } from "@/i18n/translation";
import { branding } from "@risu/shared/branding";

const sharing: Translation<typeof en> = {
  sheet: {
    title: "Link teilen",
    text: "Wer den Link hat, kann dieses Rezept ohne Konto lesen. Du kannst den Link jederzeit widerrufen.",
    expires: "Der Link gilt für",
    neverExpires: "Bis ich ihn widerrufe",
    lifetime_one: "{{count}} Tag",
    lifetime_other: "{{count}} Tage",
    create: "Link erstellen",
    createFailed: "Der Link konnte nicht erstellt werden",
    limitReached: "Dieses Rezept hat schon {{count}} gültige Links. Widerrufe einen, um einen neuen zu erstellen.",
    createdTitle: "Dein neuer Link",
    createdHint: "Du kannst ihn später unten bei den Links oder unter Einstellungen › Geteilte Links wieder kopieren.",
    existing: "Links dieses Rezepts",
    none: "Noch keine Links.",
    loadFailed: "Die Links konnten nicht geladen werden.",
  },
  link: {
    copy: "Kopieren",
    copyLink: "Link kopieren",
    copyNamed: "Link zu {{title}} kopieren",
    copied: "Link kopiert",
    copyFailed: "Der Link konnte nicht kopiert werden",
    created: "Erstellt am {{date}}",
    never: "läuft nicht ab",
    expires: "läuft am {{date}} ab",
    expired: "am {{date}} abgelaufen",
    revoke: "Widerrufen",
    revokeNamed: "Link zu {{title}} widerrufen",
    revokeTitle: "Diesen Link widerrufen?",
    revokeTitleNamed: "Link zu {{title}} widerrufen?",
    revokeText: "Alle, denen du ihn geschickt hast, können das Rezept damit nicht mehr öffnen. Den Link kannst du nicht zurückholen, aber einen neuen erstellen.",
    revoked: "Link widerrufen",
    revokeFailed: "Der Link konnte nicht widerrufen werden",
  },
  list: {
    title: "Geteilte Links",
    text: "Wer einen Link hat, kann das Rezept ohne Konto öffnen.",
    empty: "Du hast noch kein Rezept per Link geteilt. Öffne ein Rezept, tippe auf das Menü und wähle Link teilen.",
  },
  gone: {
    title: "Dieser Link funktioniert nicht mehr",
    text: "Er wurde vielleicht widerrufen oder ist abgelaufen. Bitte die Person, die ihn geschickt hat, um einen neuen Link.",
    open: `${branding.name} öffnen`,
  },
  shared: {
    by: "Geteilt von {{name}}",
  },
};

export default sharing;
