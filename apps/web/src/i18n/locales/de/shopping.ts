import type { Translation } from "../../translation";
import type en from "../en/shopping";

const shopping: Translation<typeof en> = {
  title: "Einkaufsliste",
  householdTitle: "Einkaufsliste {{name}}",
  clearChecked: "Abgehakte entfernen ({{count}})",
  logInHint: "Melde dich an, um deine Einkaufsliste zu sehen.",
  empty: {
    title: "Deine Einkaufsliste ist leer",
    description: "Füge Zutaten auf einer Rezeptseite hinzu oder gib oben einen Artikel ein.",
  },
  checked: "Im Wagen ({{count}})",
  saveFailed: "Deine Einkaufsliste konnte nicht gespeichert werden",
  undo: "Rückgängig",
  removed: "„{{title}}“ entfernt",
  clearedAll: "Einkaufsliste geleert",
  cleared_one: "{{count}} abgehakter Artikel entfernt",
  cleared_other: "{{count}} abgehakte Artikel entfernt",
  addItem: {
    label: "Artikel hinzufügen",
    placeholder: "Artikel hinzufügen…",
    submit: "Artikel hinzufügen",
  },
  mode: {
    label: "Ansicht",
    recipes: "Nach Rezept",
    merged: "Zusammengefasst",
  },
  manual: {
    title: "Weitere Artikel",
    delete: "{{name}} löschen",
    edit: "{{name}} bearbeiten",
    editLabel: "{{name}} ändern",
    save: "Artikel speichern",
  },
  menu: {
    label: "Listenoptionen",
    clear: "Liste leeren",
  },
  merged: {
    title: "Zusammengefasste Zutaten",
    from_one: "aus {{count}} Rezept: {{titles}}",
    from_other: "aus {{count}} Rezepten: {{titles}}",
  },
  group: {
    remove: "{{title}} von der Liste entfernen",
    servingsOf: "Portionen von {{title}}",
    factorOf: "Menge von {{title}}",
  },
  addButton: {
    logIn: "Anmelden, um auf die Einkaufsliste zu setzen",
    update: "Einkaufsliste aktualisieren",
    added: "Auf der Einkaufsliste",
    add: "Auf die Einkaufsliste",
  },
};

export default shopping;
